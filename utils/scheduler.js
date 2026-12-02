const db = require("../db");
const relayController = require("../controllers/relayController");
const { updateAllBaselines } = require('./anomalyDetector');

const WIB_TIME_ZONE = "Asia/Jakarta";
const wibClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: WIB_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

let schedulerInterval = null;
let schedulerStartPromise = null;
let checkInProgress = false;
const executionsInProgress = new Set();

function getWibTime(date = new Date()) {
  return wibClock.format(date);
}

function getWibDate(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function getWibTimestamp(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time || "")) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return Date.UTC(year, month - 1, day, hour - 7, minute);
}

async function checkMissedSchedules(now = new Date()) {
  if (checkInProgress) return;
  checkInProgress = true;
  const today = getWibDate(now);
  const yesterday = shiftDate(today, -1);
  const windowStart = now.getTime() - 5 * 60 * 1000;

  try {
    const [rows] = await db.query(
      `
        SELECT s.load_id, s.action, s.repeat_daily, s.time,
               DATE_FORMAT(s.run_date, '%Y-%m-%d') AS run_date
        FROM relay_schedules s
        INNER JOIN loads l ON l.id = s.load_id
        WHERE s.enabled = 1
          AND ((s.action = 'off' AND l.relay_status = 1) OR (s.action = 'on' AND l.relay_status = 0))
          AND (s.repeat_daily = 1 OR s.run_date IN (?, ?))
        ORDER BY s.load_id ASC
      `,
      [yesterday, today],
    );

    for (const row of rows) {
      const scheduleDates = Number(row.repeat_daily) ? [yesterday, today] : [row.run_date];
      const missed = scheduleDates.some((date) => {
        const scheduledAt = getWibTimestamp(date, row.time);
        return scheduledAt !== null && scheduledAt >= windowStart && scheduledAt <= now.getTime();
      });
      if (!missed) continue;

      const loadId = Number(row.load_id);
      if (executionsInProgress.has(loadId)) continue;
      executionsInProgress.add(loadId);
      try {
        const nextStatus = row.action === "on" ? 1 : 0;
        await relayController.setRelayStatusById(loadId, nextStatus);
        if (!Number(row.repeat_daily)) {
          await db.query("UPDATE relay_schedules SET enabled = 0 WHERE load_id = ?", [loadId]);
        }
        console.log(`[Scheduler] Menjalankan jadwal terlewat saat startup untuk load_id ${loadId} (${row.time} WIB)`);
      } catch (error) {
        console.error(`[Scheduler] Gagal menjalankan jadwal terlewat load_id ${loadId}:`, error);
      } finally {
        executionsInProgress.delete(loadId);
      }
    }
  } catch (error) {
    console.error("[Scheduler] Gagal memeriksa jadwal terlewat saat startup:", error);
  } finally {
    checkInProgress = false;
  }
}

async function runSchedulerTick() {
  if (checkInProgress) return;
  checkInProgress = true;
  const currentTime = getWibTime();

  try {
    const [rows] = await db.query(
      `
        SELECT s.load_id, s.action, s.repeat_daily
        FROM relay_schedules s
        INNER JOIN loads l ON l.id = s.load_id
        WHERE s.enabled = 1
          AND s.time = ?
          AND ((s.action = 'off' AND l.relay_status = 1) OR (s.action = 'on' AND l.relay_status = 0))
          AND (s.repeat_daily = 1 OR s.run_date = CURDATE())
        ORDER BY s.load_id ASC
      `,
      [currentTime],
    );

    for (const row of rows) {
      const loadId = Number(row.load_id);
      if (executionsInProgress.has(loadId)) continue;
      executionsInProgress.add(loadId);
      try {
        const nextStatus = row.action === 'on' ? 1 : 0;
        await relayController.setRelayStatusById(loadId, nextStatus);
        if (!Number(row.repeat_daily)) await db.query("UPDATE relay_schedules SET enabled = 0 WHERE load_id = ?", [loadId]);
        console.log(`[Scheduler] ${nextStatus ? 'Nyalakan' : 'Matikan'} load_id ${loadId} jam ${currentTime}`);
      } catch (error) {
        console.error(`[Scheduler] Gagal matikan load_id ${loadId}:`, error);
      } finally {
        executionsInProgress.delete(loadId);
      }
    }
  } catch (error) {
    console.error("[Scheduler] Gagal memeriksa jadwal relay:", error);
  } finally {
    checkInProgress = false;
  }
}

function startScheduler() {
  if (schedulerInterval || schedulerStartPromise) return schedulerStartPromise;
  schedulerStartPromise = (async () => {
    updateAllBaselines().catch((error) => console.error('[AnomalyGuard] Gagal membuat baseline awal:', error.message));
    setInterval(() => {
      updateAllBaselines().catch((error) => console.error('[AnomalyGuard] Gagal memperbarui baseline:', error.message));
    }, 6 * 60 * 60 * 1000);

    await checkMissedSchedules();
    await runSchedulerTick();
    // Periksa beberapa kali dalam satu menit agar jadwal yang disimpan
    // sesaat setelah pergantian menit tetap dapat dijalankan.
    schedulerInterval = setInterval(runSchedulerTick, 10 * 1000);
    console.log(`[Scheduler] Aktif, timezone ${WIB_TIME_ZONE}, cek setiap 10 detik`);
  })().finally(() => {
    schedulerStartPromise = null;
  });
  return schedulerStartPromise;
}

module.exports = { getWibTime, runSchedulerTick, checkMissedSchedules, startScheduler };
