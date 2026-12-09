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
      const basePower = 80 + loadId * 25;
      const baseTotal = 0;
      for (let hour = 0; hour < 24; hour += 1) {
        const measuredAt = `${DEMO_DATE} ${String(hour).padStart(2, "0")}:00:00`;
        const dailyEnergy = Number((hour * (basePower / 1000)).toFixed(6));
        const totalEnergy = Number((baseTotal + dailyEnergy).toFixed(6));
        readings.push([
          loadId,
          220 + (loadId % 3),
          Number((basePower / 220).toFixed(4)),
          basePower + (hour % 4) * 5,
          dailyEnergy,
          totalEnergy,
          50,
          0.95,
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
        [loadId, DEVICE_ID, readings[readings.length - 1][5], readings[readings.length - 1][5], readings[readings.length - 1][4], DEMO_DATE],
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
