const db = require("../db");
const { checkAndHandleAnomaly } = require('../utils/anomalyDetector');
const { cekDanKirimNotif, getNotificationSettings } = require("../utils/notifikasi");
const { classifyReading, staleSeconds } = require("../utils/dataQuality");
const { costForIntervals, costCoverage, hasAmbiguousDailyInterval, validateTariffHistory } = require("../utils/tariff");
const { safeMeterDelta, validateEnergyDelta } = require('../utils/energyMath');

function formatCalendarDate(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getDaysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function invalidReading(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function roundEnergy(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1_000_000) / 1_000_000;
}

exports.getPzemResetStatus = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT id, reset_request, updated_at
      FROM pzem_commands
      WHERE id = 1
      LIMIT 1
    `);

    if (rows.length === 0) {
      return res.json({
        data: {
          id: 1,
          reset_request: 0,
          updated_at: null,
        },
      });
    }

    return res.json({
      data: {
        id: rows[0].id,
        reset_request: Number(rows[0].reset_request) || 0,
        updated_at: rows[0].updated_at,
      },
    });
  } catch (error) {
    console.error("Gagal ambil status reset PZEM:", error);
    const clientError = /wajib|tidak valid|unik|positif/.test(error.message);
    return res.status(clientError ? 400 : 500).json({
      message: "Gagal ambil status reset PZEM",
      error: error.message,
    });
  }
};

exports.updatePzemResetStatus = async (req, res) => {
  try {
    const nextValue = Number(req.body?.reset_request) === 1 ? 1 : 0;
    const requestId = Number(req.body?.request_id);
    if (nextValue === 0 && (!Number.isInteger(requestId) || requestId <= 0)) {
      return res.status(400).json({ message: 'request_id wajib diisi untuk acknowledgment' });
    }

    await db.query(
      `
      INSERT INTO pzem_commands (id, reset_request, updated_at)
      VALUES (1, ?, NOW())
      ON DUPLICATE KEY UPDATE
        reset_request = VALUES(reset_request),
        updated_at = NOW()
      `,
      [nextValue],
    );

    if (nextValue === 0) {
      await db.query("UPDATE pzem_reset_events SET applied_at = NOW(), status = 'applied' WHERE request_id = ? AND status = 'requested'", [requestId]);
    }
    return res.json({
      message: "Status reset PZEM berhasil diupdate",
      data: { id: 1, reset_request: nextValue },
    });
  } catch (error) {
    console.error("Gagal update status reset PZEM:", error);
    return res.status(500).json({
      message: "Gagal update status reset PZEM",
      error: error.message,
    });
  }
};

exports.requestPzemReset = async (req, res) => {
  try {
    await db.query(
      `
      INSERT INTO pzem_commands (id, reset_request, updated_at)
      VALUES (1, 1, NOW())
      ON DUPLICATE KEY UPDATE
        reset_request = 1,
        updated_at = NOW()
      `,
    );

    return res.json({
      message:
        "Permintaan reset PZEM berhasil. Histori power_readings tetap dipertahankan.",
    });
  } catch (error) {
    console.error("Gagal request reset PZEM:", error);
    return res.status(500).json({
      message: "Gagal request reset PZEM",
      error: error.message,
    });
  }
};

exports.createPowerReadings = async (req, res) => {
  try {
    const deviceId = String(req.body?.device_id || "").trim();
    const { readings } = req.body || {};
    const requestMeasuredAt = req.body?.measured_at;
    const normalizedRequestMeasuredAt = requestMeasuredAt == null ? new Date() : new Date(requestMeasuredAt);
    if (Number.isNaN(normalizedRequestMeasuredAt.getTime())) throw invalidReading('measured_at tidak valid');

    if (!deviceId) throw invalidReading("device_id wajib diisi");
    if (deviceId.length > 100) throw invalidReading("device_id maksimal 100 karakter");

    if (!Array.isArray(readings) || readings.length === 0) {
      throw invalidReading("readings wajib berupa array dan tidak boleh kosong");
    }

    const seenLoadIds = new Set();
    const normalizedReadings = readings.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw invalidReading("Setiap reading harus berupa object");
      }
      const loadId = Number(item.load_id);
      const numericFields = ['voltage', 'current', 'power', 'energy', 'frequency', 'power_factor'];
      if (!Number.isInteger(loadId) || loadId <= 0 || seenLoadIds.has(loadId)) {
        throw invalidReading('load_id wajib unik dan positif');
      }
      seenLoadIds.add(loadId);
      for (const field of numericFields) {
        if (item[field] !== null && item[field] !== undefined && (!Number.isFinite(Number(item[field])) || Number(item[field]) < 0)) {
          throw invalidReading(`${field} tidak valid`);
        }
      }

      const measuredAt = item.measured_at == null ? normalizedRequestMeasuredAt : new Date(item.measured_at);
      if (Number.isNaN(measuredAt.getTime())) throw invalidReading('measured_at tidak valid');
      return {
        loadId,
        voltage: item.voltage == null ? null : Number(item.voltage),
        current: item.current == null ? null : Number(item.current),
        power: item.power == null ? null : Number(item.power),
        rawEnergy: item.energy == null ? null : Number(item.energy),
        frequency: item.frequency == null ? null : Number(item.frequency),
        powerFactor: item.power_factor == null ? null : Number(item.power_factor),
        measuredAt,
      };
    });

    const result = await db.withTransaction(async (conn) => {
      const loadIds = normalizedReadings.map((item) => item.loadId).sort((a, b) => a - b);
      const [loadRows] = await conn.query(
        "SELECT id FROM loads WHERE id IN (?) ORDER BY id FOR UPDATE",
        [loadIds],
      );
      if (loadRows.length !== loadIds.length) {
        throw invalidReading("Satu atau lebih load_id tidak ditemukan");
      }

      const [dateRows] = await conn.query(
        "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today",
      );
      const today = dateRows[0].today;
      const rows = [];

      for (const item of normalizedReadings) {
        const [previousReadingRows] = await conn.query(
          'SELECT measured_at, created_at FROM power_readings WHERE load_id = ? ORDER BY id DESC LIMIT 1',
          [item.loadId],
        );
        const previousMeasuredAt = previousReadingRows[0]?.measured_at || previousReadingRows[0]?.created_at;
        const [counterRows] = await conn.query(
          `SELECT device_id, last_energy, baseline_valid, total_energy, daily_energy, unallocated_energy,
                  DATE_FORMAT(energy_date, '%Y-%m-%d') AS energy_date
           FROM energy_counters
           WHERE load_id = ?
           FOR UPDATE`,
          [item.loadId],
        );

        let counter = counterRows[0];
        let hasKnownBaseline = Boolean(counter && (counter.baseline_valid === null || Number(counter.baseline_valid) === 1));
        if (!counter) {
          const [latestRows] = await conn.query(
            `SELECT energy, total_energy,
                    DATE_FORMAT(created_at, '%Y-%m-%d') AS reading_date
             FROM power_readings
             WHERE load_id = ? AND energy IS NOT NULL
             ORDER BY id DESC
             LIMIT 1`,
            [item.loadId],
          );
          const latest = latestRows[0];
          hasKnownBaseline = Boolean(latest);
          let legacyDailyEnergy = 0;

          if (latest && latest.reading_date === today) {
            if (latest.total_energy != null) {
              legacyDailyEnergy = Number(latest.energy) || 0;
            } else {
              const [priorDayRows] = await conn.query(
                `SELECT energy FROM power_readings
                 WHERE load_id = ? AND created_at < CURDATE() AND energy IS NOT NULL
                 ORDER BY id DESC LIMIT 1`,
                [item.loadId],
              );
              legacyDailyEnergy = Math.max(
                0,
                (Number(latest.energy) || 0) - (Number(priorDayRows[0]?.energy) || 0),
              );
            }
          }

          const legacyEnergy = Number(latest?.energy) || 0;
          counter = {
            device_id: null,
            last_energy: legacyEnergy,
            baseline_valid: Boolean(latest && latest.energy != null),
            total_energy: latest?.total_energy == null
              ? legacyEnergy
              : Number(latest.total_energy),
            daily_energy: legacyDailyEnergy,
            unallocated_energy: 0,
            energy_date: latest?.reading_date || today,
          };
        }

        const deviceChanged = Boolean(
          counter.device_id && counter.device_id !== deviceId,
        );
        let lastEnergy = deviceChanged ? 0 : Number(counter.last_energy) || 0;
        let totalEnergy = Number(counter.total_energy) || 0;
        let dailyEnergy = counter.energy_date === today
          ? Number(counter.daily_energy) || 0
          : 0;
        let unallocatedEnergy = Number(counter.unallocated_energy) || 0;

        if (item.rawEnergy !== null) {
          // A decreasing PZEM counter indicates a reset. Count its new
          // post-reset value once, then use it as the next baseline.
          const baselineOnly = !hasKnownBaseline || deviceChanged;
          const meterDelta = safeMeterDelta(lastEnergy, item.rawEnergy, { baseline: baselineOnly, deviceChanged });
          let delta = meterDelta.valid ? meterDelta.deltaKwh : 0;
          if (meterDelta.valid) {
            const durationSeconds = previousMeasuredAt
              ? (item.measuredAt.getTime() - new Date(previousMeasuredAt).getTime()) / 1000
              : 0;
            const spikeCheck = validateEnergyDelta(delta, durationSeconds);
            if (!spikeCheck.valid) {
              delta = 0;
              console.warn(`[SpikeGuard] load_id=${item.loadId} delta=${meterDelta.deltaKwh} duration=${durationSeconds}s reason=${spikeCheck.reason}`);
            }
          }
          totalEnergy = roundEnergy(totalEnergy + delta);
          if (!baselineOnly && counter.energy_date === today) dailyEnergy = roundEnergy(dailyEnergy + delta);
          else if (!baselineOnly) unallocatedEnergy = roundEnergy(unallocatedEnergy + delta);
          lastEnergy = item.rawEnergy;
        }

        await conn.query(
          `INSERT INTO energy_counters
             (load_id, device_id, last_energy, baseline_valid, total_energy, daily_energy, unallocated_energy, energy_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             device_id = VALUES(device_id),
             last_energy = VALUES(last_energy),
             baseline_valid = VALUES(baseline_valid),
             total_energy = VALUES(total_energy),
             daily_energy = VALUES(daily_energy),
             unallocated_energy = VALUES(unallocated_energy),
             energy_date = VALUES(energy_date),
             updated_at = CURRENT_TIMESTAMP`,
          [item.loadId, deviceId, lastEnergy, item.rawEnergy !== null ? 1 : 0, totalEnergy, dailyEnergy, unallocatedEnergy, today],
        );

        rows.push([
          item.loadId,
          item.voltage,
          item.current,
          item.power,
          dailyEnergy,
          totalEnergy,
          item.frequency,
          item.powerFactor,
          item.measuredAt,
        ]);
      }

      const [insertResult] = await conn.query(
        `INSERT INTO power_readings
           (load_id, voltage, current, power, energy, total_energy, frequency, power_factor, measured_at)
         VALUES ?`,
        [rows],
      );
      return insertResult;
    });

    // Proteksi anomali tidak boleh memperlambat response ESP32.
    normalizedReadings.forEach((item) => {
      checkAndHandleAnomaly(Number(item.loadId), item.power).catch((error) => {
        console.error(`[AnomalyGuard] Gagal memeriksa load_id ${item.loadId}:`, error.message);
      });
    });

    // Cek total energi hari ini dan kirim notif WA jika status berubah
    try {
      const [energyRows] = await db.query(`
        SELECT ROUND(COALESCE(SUM(latest_energy), 0), 4) AS total_energy_kwh
        FROM (
          SELECT COALESCE(pr.energy, 0) AS latest_energy
          FROM loads l
          LEFT JOIN power_readings pr
            ON pr.id = (
              SELECT MAX(p2.id) FROM power_readings p2
              WHERE p2.load_id = l.id AND DATE(p2.created_at) = CURDATE()
            )
        ) t
      `);
      cekDanKirimNotif(energyRows[0].total_energy_kwh);
    } catch (notifError) {
      // Gagal notif tidak mengganggu response utama
      console.error("[EcoWatt] Gagal cek notifikasi:", notifError.message);
    }

    return res.status(201).json({
      message: "Data power readings berhasil disimpan",
      device_id: deviceId,
      inserted: result.affectedRows,
    });
  } catch (error) {
    console.error("Gagal simpan power readings:", error);
    return res.status(error.statusCode || 500).json({
      message: "Gagal simpan power readings",
      error: error.message,
    });
  }
};

// GET /api/power-readings/latest
exports.getLatestReadings = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
          l.name,
          l.id AS load_id,
          l.relay_status,
          l.last_on_at,
          l.last_off_at,
          l.last_on_duration_sec,
          l.anomaly_protection,
          l.baseline_watt,
          l.anomaly_threshold_pct,
          l.last_on_at AS effective_last_on_at,
          pr.id AS reading_id,
          pr.load_id AS reading_load_id,
          COALESCE(pr.voltage, 0) AS voltage,
          COALESCE(pr.current, 0) AS current,
          COALESCE(pr.power, 0) AS power,
          COALESCE(pr.energy, 0) AS energy,
          COALESCE(pr.total_energy, pr.energy, 0) AS lifetime_energy,
          COALESCE(pr.frequency, 0) AS frequency,
          COALESCE(pr.power_factor, 0) AS power_factor,
          pr.created_at AS reading_created_at,
          CASE
            WHEN pr.id IS NULL THEN 0
            ELSE 1
          END AS has_live_reading,
          -- total energi saat relay dinyalakan (baseline sesi)
          COALESCE((
            SELECT COALESCE(p3.total_energy, p3.energy) FROM power_readings p3
            WHERE p3.load_id = l.id
              AND l.last_on_at IS NOT NULL
              AND p3.created_at <= l.last_on_at
            ORDER BY p3.id DESC LIMIT 1
          ), 0) AS session_base_energy
      FROM loads l
      LEFT JOIN power_readings pr
  ON pr.id = (
    SELECT MAX(p2.id)
    FROM power_readings p2
    WHERE p2.load_id = l.id
  )
      ORDER BY l.id ASC
    `);

    const data = rows.map((r) => {
      const latest = Number(r.lifetime_energy) || 0;
      const base = Number(r.session_base_energy) || 0;
      // Counter server tetap naik walau meter PZEM mengalami reset.
      const sessionKwh = r.reading_id ? (latest >= base ? latest - base : latest) : 0;
      return {
        ...r,
        anomaly_ready: r.baseline_watt !== null && r.baseline_watt !== undefined,
        data_status: classifyReading(r),
        stale_after_seconds: staleSeconds(),
        session_energy_kwh: Number(sessionKwh.toFixed(6)),
      };
    });

    return res.json({ data });
  } catch (error) {
    console.error("Gagal ambil latest readings:", error);
    return res.status(500).json({
      message: "Gagal ambil latest readings",
      error: error.message,
    });
  }
};

// GET /api/power-readings/energy-today
// GET /api/power-readings/energy-today
// GET /api/power-readings/energy-today
// GET /api/power-readings/energy-today
exports.getEnergyToday = async (req, res) => {
  try {
    const resolution = req.query.resolution === "minute" ? "minute" : "hour";

    if (resolution === "minute") {
      const [rows] = await db.query(`
        WITH ranked AS (
          SELECT pr.load_id, l.name, CONCAT(LPAD(HOUR(pr.created_at), 2, '0'), ':', IF(MINUTE(pr.created_at) < 30, '00', '30')) AS time, pr.total_energy,
            ROW_NUMBER() OVER (PARTITION BY pr.load_id, HOUR(pr.created_at), FLOOR(MINUTE(pr.created_at) / 30) ORDER BY pr.created_at DESC, pr.id DESC) AS rn
          FROM power_readings pr JOIN loads l ON l.id = pr.load_id
          WHERE DATE(pr.created_at) = CURDATE()
        ), latest_per_minute AS (
          SELECT load_id, name, time, total_energy FROM ranked WHERE rn = 1
        )
        SELECT load_id, name, time,
          ROUND(GREATEST(total_energy - LAG(total_energy) OVER (PARTITION BY load_id ORDER BY time), 0), 6) AS energy_kwh
        FROM latest_per_minute ORDER BY load_id, time
      `);
      return res.json({ data: rows });
    }
    const [rows] = await db.query(`
      WITH RECURSIVE hours AS (
        SELECT 0 AS h
        UNION ALL
        SELECT h + 1 FROM hours WHERE h < 23
      ),
      load_hour_cumulative AS (
        SELECT
          l.id AS load_id,
          l.name,
          h.h AS hour,
          (
            SELECT pr.total_energy
            FROM power_readings pr
            WHERE pr.load_id = l.id
              AND DATE(pr.created_at) = CURDATE()
              AND HOUR(pr.created_at) <= h.h
            ORDER BY pr.created_at DESC, pr.id DESC
            LIMIT 1
          ) AS cumulative_kwh
        FROM loads l
        CROSS JOIN hours h
      ),
      filled AS (
        SELECT
          lhc.load_id,
          lhc.name,
          lhc.hour,
          COALESCE(
            lhc.cumulative_kwh,
            (
              SELECT lhc2.cumulative_kwh
              FROM load_hour_cumulative lhc2
              WHERE lhc2.load_id = lhc.load_id
                AND lhc2.hour < lhc.hour
                AND lhc2.cumulative_kwh IS NOT NULL
              ORDER BY lhc2.hour DESC
              LIMIT 1
            ),
            NULL
          ) AS cumulative_filled
        FROM load_hour_cumulative lhc
      ),
      deltas AS (
        SELECT
          f.load_id,
          f.name,
          f.hour,
          ROUND(
            COALESCE(
              f.cumulative_filled - (
                SELECT f2.cumulative_filled
                FROM filled f2
                WHERE f2.load_id = f.load_id
                  AND f2.hour < f.hour
                ORDER BY f2.hour DESC
                LIMIT 1
              ),
              NULL
            ), 3
          ) AS energy_kwh
        FROM filled f
      )
      SELECT load_id, name, hour, energy_kwh FROM deltas
      ORDER BY load_id, hour
    `);

    return res.json({
      data: rows,
    });
  } catch (error) {
    console.error("Gagal ambil energy today:", error);
    return res.status(500).json({
      message: "Gagal ambil energy today",
      error: error.message,
    });
  }
};

// GET /api/power-readings/total-today
exports.getTotalToday = async (req, res) => {
  try {
    // Total power realtime (hanya relay ON)
    const [powerRows] = await db.query(`
  SELECT
    COALESCE(SUM(CASE
      WHEN l.relay_status = 1
        AND pr.created_at IS NOT NULL
        AND TIMESTAMPDIFF(SECOND, pr.created_at, NOW()) <= ?
      THEN COALESCE(pr.power, 0)
      ELSE 0
    END), 0) AS total_power_w
  FROM loads l
  LEFT JOIN power_readings pr
    ON pr.id = (
      SELECT MAX(p2.id)
      FROM power_readings p2
      WHERE p2.load_id = l.id
    )
`, [staleSeconds()]);

    const [energyRows] = await db.query(`
  SELECT ROUND(COALESCE(SUM(energy_kwh), 0), 4) AS total_energy_kwh
  FROM (
    WITH RECURSIVE hours AS (
      SELECT 0 AS h UNION ALL SELECT h+1 FROM hours WHERE h < 23
    ),
    lhc AS (
      SELECT l.id AS load_id, h.h AS hour,
        (SELECT pr.total_energy FROM power_readings pr
         WHERE pr.load_id = l.id AND DATE(pr.created_at) = CURDATE()
           AND HOUR(pr.created_at) <= h.h
         ORDER BY pr.created_at DESC, pr.id DESC LIMIT 1) AS cum
      FROM loads l CROSS JOIN hours h
    ),
    filled AS (
      SELECT load_id, hour,
        COALESCE(cum, (
          SELECT lhc2.cum FROM lhc lhc2
          WHERE lhc2.load_id = lhc.load_id AND lhc2.hour < lhc.hour
            AND lhc2.cum IS NOT NULL
          ORDER BY lhc2.hour DESC LIMIT 1
        ), 0) AS cum_filled
      FROM lhc
    )
    SELECT ROUND(GREATEST(COALESCE(
      cum_filled - (
        SELECT f2.cum_filled FROM filled f2
        WHERE f2.load_id = filled.load_id AND f2.hour < filled.hour
        ORDER BY f2.hour DESC LIMIT 1
      ), cum_filled, 0), 0), 4) AS energy_kwh
    FROM filled
  ) t
`);

    const [readingRows] = await db.query(`
      SELECT COUNT(*) AS reading_count
      FROM power_readings
      WHERE created_at >= CURDATE()
        AND created_at < CURDATE() + INTERVAL 1 DAY
    `);

    return res.json({
      data: {
        total_power_w: Number(powerRows[0].total_power_w || 0),
        total_energy_kwh: Number(energyRows[0].total_energy_kwh || 0),
        has_energy_data: Number(readingRows[0]?.reading_count || 0) > 0,
      },
    });
  } catch (error) {
    console.error("Gagal ambil total today:", error);
    return res.status(500).json({ message: "Gagal ambil total hari ini", error: error.message });
  }
};

// GET /api/power-readings/trend/power?limit=100
// GET /api/power-readings/trend/power?limit=100
// GET /api/power-readings/trend/power
// GET /api/power-readings/trend/power
// GET /api/power-readings/trend/power
exports.getPowerTrend = async (req, res) => {
  try {
    if (req.query.resolution === "live") {
      const [rows] = await db.query(`
        WITH ranked_readings AS (
          SELECT
            pr.load_id,
            pr.power,
            FLOOR(UNIX_TIMESTAMP(pr.created_at) / 60) AS minute_epoch,
            UNIX_TIMESTAMP(pr.created_at) * 1000 AS observed_at_ms,
            ROW_NUMBER() OVER (
              PARTITION BY pr.load_id, FLOOR(UNIX_TIMESTAMP(pr.created_at) / 60)
              ORDER BY pr.created_at DESC, pr.id DESC
            ) AS sample_rank
          FROM power_readings pr
          WHERE pr.created_at >= NOW() - INTERVAL 24 HOUR
            AND pr.created_at <= NOW()
            AND pr.power IS NOT NULL
        )
        SELECT
          FLOOR(minute_epoch * 60) AS timestamp_seconds,
          FLOOR(minute_epoch * 60) * 1000 AS timestamp_ms,
          MAX(observed_at_ms) AS observed_at_ms,
          ROUND(SUM(power), 1) AS value,
          COUNT(*) AS sample_count
        FROM ranked_readings
        WHERE sample_rank = 1
        GROUP BY minute_epoch
        ORDER BY minute_epoch ASC
      `);

      return res.json({
        data: rows,
        range: {
          hours: 24,
          first_reading_ms: rows[0]?.timestamp_ms == null ? null : Number(rows[0].timestamp_ms),
          last_reading_ms: rows[rows.length - 1]?.timestamp_ms == null ? null : Number(rows[rows.length - 1].timestamp_ms),
          reading_count: rows.length,
        },
      });
    }

    const resolution = req.query.resolution === "minute" ? "minute" : "hour";
    const slots = resolution === "minute" ? 48 : 24;
    const [rows] = await db.query(`
      WITH RECURSIVE hours AS (
        SELECT 0 AS h
        UNION ALL
        SELECT h + 1 FROM hours WHERE h < ${slots}
      )
      SELECT
        CONCAT(LPAD(FLOOR(h.h / ${resolution === "minute" ? 2 : 1}), 2, '0'), ':', IF(${resolution === "minute"} = 1 AND MOD(h.h, 2) = 1, '30', '00')) AS time,
        ROUND(COALESCE(AVG(pr.power), 0), 1) AS value,
        COUNT(pr.id) AS sample_count
      FROM hours h
      LEFT JOIN power_readings pr
        ON HOUR(pr.created_at) = FLOOR(h.h / ${resolution === "minute" ? 2 : 1})
        AND (${resolution === "hour" ? "1" : "FLOOR(MINUTE(pr.created_at) / 30) = MOD(h.h, 2)"})
        AND DATE(pr.created_at) = CURDATE()
      GROUP BY h.h
      ORDER BY h.h ASC
    `);

    return res.json({ data: rows });
  } catch (error) {
    console.error("Gagal ambil power trend:", error);
    return res.status(500).json({
      message: "Gagal ambil power trend",
      error: error.message,
    });
  }
};

// GET /api/power-readings/trend/energy?hours=24
// GET /api/power-readings/trend/energy
// GET /api/power-readings/trend/energy
// GET /api/power-readings/trend/energy
exports.getEnergyTrend = async (req, res) => {
  try {
    // Ambil delta energy per jam per load (metode sama dengan energy-today),
    // lalu di Node.js akumulasikan ke running total per jam → grafik kumulatif
    // yang konsisten dengan angka di lamp comparison dan total-today.
    const [rawRows] = await db.query(`
      WITH RECURSIVE hours AS (
        SELECT 0 AS h
        UNION ALL
        SELECT h + 1 FROM hours WHERE h < 23
      ),
      load_hour_cumulative AS (
        SELECT
          l.id AS load_id,
          h.h AS hour,
          (
            SELECT pr.total_energy
            FROM power_readings pr
            WHERE pr.load_id = l.id
              AND DATE(pr.created_at) = CURDATE()
              AND HOUR(pr.created_at) <= h.h
            ORDER BY pr.created_at DESC, pr.id DESC
            LIMIT 1
          ) AS cumulative_kwh
        FROM loads l
        CROSS JOIN hours h
      ),
      filled AS (
        SELECT
          lhc.load_id,
          lhc.hour,
          COALESCE(
            lhc.cumulative_kwh,
            (
              SELECT lhc2.cumulative_kwh
              FROM load_hour_cumulative lhc2
              WHERE lhc2.load_id = lhc.load_id
                AND lhc2.hour < lhc.hour
                AND lhc2.cumulative_kwh IS NOT NULL
              ORDER BY lhc2.hour DESC
              LIMIT 1
            ),
            NULL
          ) AS cumulative_filled
        FROM load_hour_cumulative lhc
      ),
      deltas AS (
        SELECT
          f.load_id,
          f.hour,
          ROUND(GREATEST(
            COALESCE(
              f.cumulative_filled - (
                SELECT f2.cumulative_filled
                FROM filled f2
                WHERE f2.load_id = f.load_id AND f2.hour < f.hour
                ORDER BY f2.hour DESC LIMIT 1
              ),
              NULL
            ), 0
          ), 4) AS delta_kwh
        FROM filled f
      )
      SELECT hour, ROUND(SUM(delta_kwh), 4) AS total_kwh
      FROM deltas
      GROUP BY hour
      ORDER BY hour ASC
    `);

    // Buat running sum agar grafik menunjukkan akumulasi kumulatif
    const pad = (n) => String(n).padStart(2, "0");
    const hourMap = new Map(
      rawRows.map((r) => [Number(r.hour), Number(r.total_kwh) || 0]),
    );
    let running = 0;
    const rows = Array.from({ length: 25 }, (_, h) => {
      running += hourMap.get(h) || 0;
      return {
        time: `${pad(Math.min(h, 23))}:${h === 24 ? "59" : "00"}`,
        value: Number(running.toFixed(4)),
      };
    });

    return res.json({
      data: rows.map((row) => ({
        time: row.time,
        value: Number(row.value) || 0,
      })),
    });
  } catch (error) {
    console.error("Gagal ambil energy trend:", error);
    return res.status(500).json({
      message: "Gagal ambil energy trend",
      error: error.message,
    });
  }
};
// GET /api/power-readings/energy-monthly?month=1&year=2026
exports.getEnergyMonthly = async (req, res) => {
  try {
    const month = Number(req.query.month) || new Date().getMonth() + 1;
    const year = Number(req.query.year) || new Date().getFullYear();

    if (month < 1 || month > 12) {
      return res.status(400).json({
        message: "month harus antara 1 sampai 12",
      });
    }

    const [rows] = await db.query(
      `
WITH RECURSIVE dates AS (
    SELECT STR_TO_DATE(CONCAT(?, '-', LPAD(?,2,'0'), '-01'), '%Y-%m-%d') AS day
    UNION ALL
    SELECT DATE_ADD(day, INTERVAL 1 DAY)
    FROM dates
    WHERE day < LAST_DAY(STR_TO_DATE(CONCAT(?, '-', LPAD(?,2,'0'), '-01'), '%Y-%m-%d'))
),
latest_per_day AS (
    SELECT
        d.day,
        l.id AS load_id,
        l.name,
        (
            SELECT pr.energy
            FROM power_readings pr
            WHERE pr.load_id = l.id
              AND DATE(pr.created_at) = d.day
            ORDER BY pr.created_at DESC, pr.id DESC
            LIMIT 1
        ) AS energy_kwh
    FROM dates d
    CROSS JOIN loads l
)
SELECT
    DATE_FORMAT(day, '%Y-%m-%d') AS day,
    load_id,
    name,
    energy_kwh,
    energy_kwh IS NOT NULL AS has_data
FROM latest_per_day
ORDER BY day ASC, load_id ASC;
`,
      [year, month, year, month],
    );

    const startDate = formatCalendarDate(year, month, 1);
    const endDate = formatCalendarDate(
      year,
      month,
      getDaysInMonth(year, month),
    );
    const [tariffRows] = await db.query(
      `SELECT tariff_plan AS tariffPlan, tariff_per_kwh AS tariffPerKwh,
              effective_from AS effectiveFrom, effective_until AS effectiveUntil
       FROM tariff_history ORDER BY effective_from ASC`,
    );
    const [distributionRows] = await db.query('SELECT COALESCE(SUM(unallocated_energy), 0) AS unallocated_energy_kwh FROM energy_counters');
    const tariffPerKwh = getNotificationSettings()?.tariffPerKwh;
    const hasExplicitFallbackTariff = tariffPerKwh !== null && tariffPerKwh !== undefined && typeof tariffPerKwh !== 'boolean' && !(typeof tariffPerKwh === 'string' && tariffPerKwh.trim() === '') && Number.isFinite(Number(tariffPerKwh));
    const tariffHistory = tariffRows.length ? tariffRows : (hasExplicitFallbackTariff
      ? [{ tariffPerKwh: Number(tariffPerKwh), effectiveFrom: '1970-01-01T00:00:00', effectiveUntil: null }]
      : []);
    const tariffValidation = validateTariffHistory(tariffHistory);
    const costsByLoad = new Map();

    for (const row of rows) {
      const loadId = Number(row.load_id);
      const load = costsByLoad.get(loadId) || {
        load_id: loadId,
        name: row.name,
        kwh: 0,
        intervals: [],
      };
      const hasEnergy = row.energy_kwh !== null && row.energy_kwh !== undefined;
      const kwh = hasEnergy ? Number(row.energy_kwh) : null;
      if (hasEnergy && Number.isFinite(kwh) && kwh >= 0) {
        load.kwh += kwh;
        load.intervals.push({ timestamp: row.day, energyKwh: kwh });
      }
      costsByLoad.set(loadId, load);
    }

    const loadsWithCost = [...costsByLoad.values()];
    const costPerLoad = loadsWithCost.map((load) => ({
      load_id: load.load_id,
      name: load.name,
      kwh: Number(load.kwh.toFixed(4)),
      cost: tariffHistory.length && tariffValidation.valid
        ? (hasAmbiguousDailyInterval(load.intervals, tariffHistory) || !costCoverage(load.intervals, tariffHistory).complete ? null : Number(costForIntervals(load.intervals, tariffHistory).toFixed(2)))
        : null,
      cost_status: !load.intervals.length ? 'unavailable' : !tariffValidation.valid ? 'missing_tariff' : hasAmbiguousDailyInterval(load.intervals, tariffHistory) ? 'indeterminate_midday_tariff_change' : !costCoverage(load.intervals, tariffHistory).complete ? 'partial' : 'calculated',
    }));
    const allIntervals = loadsWithCost.flatMap((load) => load.intervals);
    const totalKwh = loadsWithCost.reduce((sum, load) => sum + load.kwh, 0);
    const totalCost = tariffHistory.length && tariffValidation.valid && !hasAmbiguousDailyInterval(allIntervals, tariffHistory) && costCoverage(allIntervals, tariffHistory).complete
      ? Number(costForIntervals(allIntervals, tariffHistory).toFixed(2))
      : null;

    return res.json({
      meta: {
        month,
        year,
        start_date: startDate,
        end_date: endDate,
      },
      data: rows.map((row) => ({
        ...row,
        data_status: Number(row.has_data) === 1 ? 'valid' : 'unavailable',
      })),
      total_kwh: Number(totalKwh.toFixed(4)),
      total_cost: totalCost,
      unallocated_energy_kwh: Number(distributionRows[0]?.unallocated_energy_kwh || 0),
      distribution_status: Number(distributionRows[0]?.unallocated_energy_kwh || 0) > 0 ? 'partially_undetermined' : 'known_from_readings',
      cost_status: !allIntervals.length ? 'unavailable' : !tariffValidation.valid ? 'missing_tariff' : hasAmbiguousDailyInterval(allIntervals, tariffHistory)
        ? 'indeterminate_midday_tariff_change'
        : !costCoverage(allIntervals, tariffHistory).complete ? 'partial' : 'calculated',
      cost_per_load: costPerLoad,
    });
  } catch (error) {
    console.error("Gagal ambil energy monthly:", error);
    return res.status(500).json({
      message: "Gagal ambil energy monthly",
      error: error.message,
    });
  }
};

// GET /api/power-readings/trend/voltage
// Rata-rata tegangan per jam (hari ini), per-load
exports.getVoltageTrend = async (req, res) => {
  try {
    const resolution = req.query.resolution === "minute" ? "minute" : "hour";
    if (resolution === "minute") {
      const [rows] = await db.query(`
        SELECT l.id AS load_id, l.name, CONCAT(LPAD(HOUR(pr.created_at), 2, '0'), ':', IF(MINUTE(pr.created_at) < 30, '00', '30')) AS time,
          COALESCE(ROUND(AVG(pr.voltage), 1), 0) AS voltage_v
        FROM power_readings pr JOIN loads l ON l.id = pr.load_id
        WHERE DATE(pr.created_at) = CURDATE() AND pr.voltage IS NOT NULL
        GROUP BY l.id, l.name, HOUR(pr.created_at), FLOOR(MINUTE(pr.created_at) / 30)
        ORDER BY l.id, time
      `);
      return res.json({ data: rows });
    }
    const [rows] = await db.query(`
      WITH RECURSIVE hours AS (
        SELECT 0 AS hour
        UNION ALL
        SELECT hour + 1 FROM hours WHERE hour < 23
      ),
      hourly_voltage AS (
        SELECT
          load_id,
          HOUR(created_at) AS hour,
          COALESCE(ROUND(AVG(voltage), 1), 0) AS voltage_v
        FROM power_readings
        WHERE DATE(created_at) = CURDATE()
          AND voltage IS NOT NULL
        GROUP BY load_id, HOUR(created_at)
      )
      SELECT
        l.id AS load_id,
        l.name,
        h.hour,
        COALESCE(hv.voltage_v, 0) AS voltage_v
      FROM loads l
      CROSS JOIN hours h
      LEFT JOIN hourly_voltage hv
        ON hv.load_id = l.id AND hv.hour = h.hour
      ORDER BY l.id ASC, h.hour ASC
    `);

    return res.json({
      data: rows.map((row) => ({
        load_id: row.load_id,
        name: row.name,
        hour: row.hour,
        voltage_v: Number(row.voltage_v) || 0,
      })),
    });
  } catch (error) {
    console.error("Gagal ambil voltage trend:", error);
    return res.status(500).json({
      message: "Gagal ambil voltage trend",
      error: error.message,
    });
  }
};

// GET /api/power-readings/voltage-monthly?month=1&year=2026
// Rata-rata tegangan per hari selama sebulan, per-load
exports.getVoltageMonthly = async (req, res) => {
  try {
    const month = Number(req.query.month) || new Date().getMonth() + 1;
    const year = Number(req.query.year) || new Date().getFullYear();

    if (month < 1 || month > 12) {
      return res.status(400).json({
        message: "month harus antara 1 sampai 12",
      });
    }

    const [rows] = await db.query(
      `
      WITH RECURSIVE dates AS (
        SELECT STR_TO_DATE(CONCAT(?, '-', LPAD(?, 2, '0'), '-01'), '%Y-%m-%d') AS day
        UNION ALL
        SELECT DATE_ADD(day, INTERVAL 1 DAY)
        FROM dates
        WHERE day < LAST_DAY(STR_TO_DATE(CONCAT(?, '-', LPAD(?, 2, '0'), '-01'), '%Y-%m-%d'))
      ),
      daily_voltage AS (
        SELECT load_id, DATE(created_at) AS day, COALESCE(ROUND(AVG(voltage), 1), 0) AS voltage_v
        FROM power_readings
        WHERE YEAR(created_at) = ? AND MONTH(created_at) = ? AND voltage IS NOT NULL
        GROUP BY load_id, DATE(created_at)
      )
      SELECT l.id AS load_id, l.name, d.day, COALESCE(dv.voltage_v, 0) AS voltage_v
      FROM dates d
      CROSS JOIN loads l
      LEFT JOIN daily_voltage dv ON dv.load_id = l.id AND dv.day = d.day
      ORDER BY l.id ASC, d.day ASC
      `,
      [year, month, year, month, year, month],
    );

    const startDate = formatCalendarDate(year, month, 1);
    const endDate = formatCalendarDate(
      year,
      month,
      getDaysInMonth(year, month),
    );

    return res.json({
      meta: {
        month,
        year,
        start_date: startDate,
        end_date: endDate,
      },
      data: rows.map((row) => ({
        load_id: row.load_id,
        name: row.name,
        day: row.day,
        voltage_v: Number(row.voltage_v) || 0,
      })),
    });
  } catch (error) {
    console.error("Gagal ambil voltage monthly:", error);
    return res.status(500).json({
      message: "Gagal ambil voltage monthly",
      error: error.message,
    });
  }
};
