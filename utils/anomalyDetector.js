const db = require('../db');
const relayController = require('../controllers/relayController');
const { kirimNotifikasiAnomali } = require('./notifikasi');

const BASELINE_DAYS = 7;
const MIN_READINGS = 20;

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

async function updateAllBaselines() {
  const [loads] = await db.query('SELECT id FROM loads ORDER BY id ASC');
  for (const load of loads) {
    const [rows] = await db.query(
      `SELECT power FROM power_readings
       WHERE load_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
         AND power IS NOT NULL AND power >= 0`,
      [load.id],
    );
    if (rows.length < MIN_READINGS) {
      console.log(`[AnomalyGuard] Skip baseline load_id ${load.id}: hanya ${rows.length} pembacaan`);
      continue;
    }
    const baseline = median(rows.map((row) => Number(row.power)));
    if (baseline === null) continue;
    await db.query(
      'UPDATE loads SET baseline_watt = ?, anomaly_baseline_updated_at = NOW() WHERE id = ?',
      [baseline.toFixed(2), load.id],
    );
    console.log(`[AnomalyGuard] Baseline load_id ${load.id}: ${baseline.toFixed(2)} W`);
  }
}

async function checkAndHandleAnomaly(loadId, currentPower) {
  const power = Number(currentPower);
  if (!Number.isFinite(power) || power < 0) return;
  const [rows] = await db.query(
    `SELECT anomaly_protection, baseline_watt, anomaly_threshold_pct, relay_status
     FROM loads WHERE id = ? LIMIT 1`,
    [loadId],
  );
  const load = rows[0];
  if (!load || Number(load.anomaly_protection) !== 1 || load.baseline_watt === null || Number(load.relay_status) !== 1) return;

  const baseline = Number(load.baseline_watt);
  const threshold = baseline * (1 + Number(load.anomaly_threshold_pct || 30) / 100);
  if (power <= threshold) return;

  await relayController.setRelayStatusById(loadId, 0);
  await db.query(
    'INSERT INTO anomaly_logs (load_id, baseline_watt, triggered_watt) VALUES (?, ?, ?)',
    [loadId, baseline, power],
  );
  const [names] = await db.query('SELECT name FROM loads WHERE id = ? LIMIT 1', [loadId]);
  kirimNotifikasiAnomali({ loadId, deviceName: names[0]?.name, baseline, triggered: power, threshold: load.anomaly_threshold_pct });
  console.log(`[AnomalyGuard] Anomali load_id ${loadId}: ${power.toFixed(2)} W > ${threshold.toFixed(2)} W, relay dimatikan`);
}

module.exports = { updateAllBaselines, checkAndHandleAnomaly };
