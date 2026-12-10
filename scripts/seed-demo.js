const mysql = require("mysql2/promise");
const { db } = require("../config/env");

const DEMO_DATE = process.argv[2] || "2026-12-04";
if (!/^\d{4}-\d{2}-\d{2}$/.test(DEMO_DATE)) throw new Error("Tanggal harus berformat YYYY-MM-DD");
const DEVICE_ID = `demo-${DEMO_DATE}`;

async function main() {
  const connection = await mysql.createConnection({
    host: db.host,
    user: db.user,
    password: db.password,
    database: db.name,
  });

  try {
    await connection.beginTransaction();
    await connection.query("DELETE FROM power_readings WHERE DATE(created_at) = ?", [DEMO_DATE]);

    const [loads] = await connection.query("SELECT id FROM loads ORDER BY id ASC");
    if (!loads.length) throw new Error("Tabel loads belum memiliki data");

    const readings = [];
    for (const load of loads) {
      const loadId = Number(load.id);
      const basePower = 9 + ((loadId * 7) % 21) / 10;
      let dailyEnergy = 0;
      for (let minute = 0; minute <= 11 * 60; minute += 1) {
        const hour = Math.floor(minute / 60);
        const minuteOfHour = minute % 60;
        const variation = Math.sin((minute + loadId * 13) / 17) * 0.35 + Math.sin((minute + loadId) / 43) * 0.15;
        const power = Math.max(9, Math.min(11, basePower + variation));
        const measuredAt = `${DEMO_DATE} ${String(hour).padStart(2, "0")}:${String(minuteOfHour).padStart(2, "0")}:00`;
        dailyEnergy += power / 1000 / 60;
        const totalEnergy = Number(dailyEnergy.toFixed(6));
        readings.push([
          loadId,
          Number((220 + Math.sin((minute + loadId) / 30) * 1.2).toFixed(2)),
          Number((power / 220).toFixed(4)),
          Number(power.toFixed(2)),
          totalEnergy,
          totalEnergy,
          Number((50 + Math.sin((minute + loadId) / 50) * 0.08).toFixed(2)),
          Number((0.95 + Math.sin((minute + loadId) / 37) * 0.01).toFixed(3)),
          measuredAt,
          measuredAt,
        ]);
      }
      await connection.query(
        `INSERT INTO energy_counters
          (load_id, device_id, last_energy, baseline_valid, total_energy, daily_energy, unallocated_energy, energy_date)
         VALUES (?, ?, ?, 1, ?, ?, 0, ?)
         ON DUPLICATE KEY UPDATE
           device_id = VALUES(device_id), last_energy = VALUES(last_energy), baseline_valid = 1,
           total_energy = VALUES(total_energy), daily_energy = VALUES(daily_energy),
           unallocated_energy = 0, energy_date = VALUES(energy_date)`,
        [loadId, DEVICE_ID, Number(dailyEnergy.toFixed(6)), Number(dailyEnergy.toFixed(6)), Number(dailyEnergy.toFixed(6)), DEMO_DATE],
      );
    }

    await connection.query(
      `INSERT INTO power_readings
        (load_id, voltage, current, power, energy, total_energy, frequency, power_factor, measured_at, created_at)
       VALUES ?`,
      [readings],
    );
    await connection.commit();
    console.log(`Seed demo selesai: ${readings.length} pembacaan untuk ${DEMO_DATE}.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Seed demo gagal:", error.code || "ERROR", error.message || error);
  process.exitCode = 1;
});
