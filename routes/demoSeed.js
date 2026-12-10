const express = require('express');
const db = require('../db');
const { getNotificationSettings, cekDanKirimNotif } = require('../utils/notifikasi');
const { checkAndHandleAnomaly } = require('../utils/anomalyDetector');

const router = express.Router();
const DEVICE_ID = 'sems-demo-route';
const loads = [
  { id: 1, base: 9.4 }, { id: 2, base: 9.8 }, { id: 3, base: 10.1 },
  { id: 4, base: 10.5 }, { id: 5, base: 10.8 },
];

function dateValue(value) {
  const date = value || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date harus YYYY-MM-DD');
  return date;
}

router.post('/api/demo-seed', async (req, res) => {
  const action = String(req.body?.action || 'seed').toLowerCase();
  try {
    if (action === 'seed') {
      const demoDate = dateValue(req.body?.date);
      const rows = [];
      await db.withTransaction(async (conn) => {
        await conn.query('DELETE FROM power_readings WHERE DATE(created_at) = ?', [demoDate]);
        for (const load of loads) {
          let energy = 0;
          for (let minute = 0; minute <= 11 * 60; minute += 1) {
            const hour = Math.floor(minute / 60);
            const minuteOfHour = minute % 60;
            const power = Math.max(9, Math.min(11, load.base + Math.sin((minute + load.id * 13) / 17) * 0.35 + Math.sin((minute + load.id) / 43) * 0.15));
            energy += power / 60000;
            const measured = `${demoDate} ${String(hour).padStart(2, '0')}:${String(minuteOfHour).padStart(2, '0')}:00`;
            rows.push([load.id, 220, Number((power / 220).toFixed(4)), Number(power.toFixed(2)), Number(energy.toFixed(6)), Number(energy.toFixed(6)), 50, 0.95, measured, measured]);
          }
          await conn.query(`INSERT INTO energy_counters (load_id, device_id, last_energy, baseline_valid, total_energy, daily_energy, unallocated_energy, energy_date)
            VALUES (?, ?, ?, 1, ?, ?, 0, ?) ON DUPLICATE KEY UPDATE device_id=VALUES(device_id), last_energy=VALUES(last_energy), baseline_valid=1, total_energy=VALUES(total_energy), daily_energy=VALUES(daily_energy), unallocated_energy=0, energy_date=VALUES(energy_date)`, [load.id, DEVICE_ID, energy, energy, energy, demoDate]);
          await conn.query('UPDATE loads SET relay_status=1, anomaly_protection=1, baseline_watt=?, anomaly_threshold_pct=30, anomaly_baseline_updated_at=NOW() WHERE id=?', [load.base.toFixed(2), load.id]);
        }
        await conn.query(`INSERT INTO power_readings (load_id, voltage, current, power, energy, total_energy, frequency, power_factor, measured_at, created_at) VALUES ?`, [rows]);
      });
      return res.json({ message: 'Demo berhasil dibuat', date: demoDate, readings: rows.length, guard: 'aktif', baseline_watt: '9–11 W' });
    }

    if (action === 'threshold') {
      const level = String(req.body?.level || 'warn').toLowerCase();
      if (!['warn', 'danger'].includes(level)) return res.status(400).json({ message: 'level harus warn atau danger' });
      const settings = getNotificationSettings();
      const targetCost = level === 'danger' ? settings.dangerLimit + 1 : settings.warnLimit + 1;
      const targetEnergy = targetCost / settings.tariffPerKwh;
      const [currentRows] = await db.query('SELECT COALESCE(SUM(daily_energy), 0) AS total FROM energy_counters WHERE energy_date=CURDATE()');
      const currentEnergy = Number(currentRows[0]?.total) || 0;
      const additionalEnergy = Math.max(0, targetEnergy - currentEnergy);
      const perLoadEnergy = additionalEnergy / loads.length;
      for (const load of loads) {
        const [lastRows] = await db.query('SELECT energy, total_energy FROM power_readings WHERE load_id=? ORDER BY id DESC LIMIT 1', [load.id]);
        const previousEnergy = Number(lastRows[0]?.energy) || 0;
        const previousTotal = Number(lastRows[0]?.total_energy ?? previousEnergy) || previousEnergy;
        const nextEnergy = Number((previousEnergy + perLoadEnergy).toFixed(6));
        const nextTotal = Number((previousTotal + perLoadEnergy).toFixed(6));
        await db.query(`INSERT INTO power_readings
          (load_id, voltage, current, power, energy, total_energy, frequency, power_factor, measured_at)
          VALUES (?, 220, ?, 10, ?, ?, 50, 0.95, NOW())`,
        [load.id, Number((10 / 220).toFixed(4)), nextEnergy, nextTotal]);
      }
      await db.query('UPDATE energy_counters SET daily_energy=?, energy_date=CURDATE()', [targetEnergy / loads.length]);
      await cekDanKirimNotif(targetEnergy);
      return res.json({ message: `Pemicu ${level} dikirim`, energy_kwh: targetEnergy, cost: targetCost });
    }

    if (action === 'anomaly') {
      const loadId = Number(req.body?.load_id || 1);
      if (!Number.isInteger(loadId) || loadId <= 0) return res.status(400).json({ message: 'load_id tidak valid' });
      await db.query('UPDATE loads SET relay_status=1, anomaly_protection=1, baseline_watt=IFNULL(baseline_watt, 10), anomaly_baseline_updated_at=NOW() WHERE id=?', [loadId]);
      const [lastRows] = await db.query('SELECT energy, total_energy FROM power_readings WHERE load_id=? ORDER BY id DESC LIMIT 1', [loadId]);
      const lastEnergy = Number(lastRows[0]?.energy) || 0;
      const lastTotalEnergy = Number(lastRows[0]?.total_energy ?? lastEnergy) || lastEnergy;
      await db.query('INSERT INTO power_readings (load_id, voltage, current, power, energy, total_energy, frequency, power_factor, measured_at) VALUES (?,220,0.0636,14,?,?,50,1,NOW())', [loadId, lastEnergy, lastTotalEnergy]);
      await checkAndHandleAnomaly(loadId, 14);
      const [guardRows] = await db.query('SELECT relay_status, anomaly_protection, baseline_watt FROM loads WHERE id=? LIMIT 1', [loadId]);
      return res.json({
        message: 'Pemicu anomaly dikirim dan guard diperiksa',
        load_id: loadId,
        triggered_power: 14,
        relay_status_after_guard: Number(guardRows[0]?.relay_status) || 0,
        anomaly_protection: Number(guardRows[0]?.anomaly_protection) === 1,
        baseline_watt: Number(guardRows[0]?.baseline_watt) || 0,
        guard_triggered: Number(guardRows[0]?.relay_status) === 0,
      });
    }
    return res.status(400).json({ message: 'action harus seed, threshold, atau anomaly' });
  } catch (error) {
    console.error('[DemoSeed]', error);
    return res.status(500).json({ message: 'Demo seed gagal', error: error.message });
  }
});

module.exports = router;
