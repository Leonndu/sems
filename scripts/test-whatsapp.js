const mysql = require("mysql2/promise");
const config = require("../config/env");

const args = process.argv.slice(2);
const mode = args[0] || "help";
const valueAfter = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const names = { 1: "In-lite", 2: "Osram", 3: "Philips", 4: "Hannochs", 5: "Nerolight" };
const baseUrl = `http://127.0.0.1:${config.port}`;

function usage() {
  console.log("Pengujian melalui endpoint pembacaan ESP32 (bukan kirim WhatsApp langsung):");
  console.log("  npm run test:whatsapp -- anomaly --load-id 1");
  console.log("  npm run test:whatsapp -- threshold --level warn");
  console.log("  npm run test:whatsapp -- threshold --level danger");
}

async function postReadings(readings) {
  const response = await fetch(`${baseUrl}/api/power-readings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ device_id: "whatsapp-integration-test", readings }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Endpoint pembacaan ${response.status}: ${body}`);
  console.log(`Input berhasil masuk melalui API: ${body}`);
}

async function getThresholdSettings() {
  const response = await fetch(`${baseUrl}/api/notification-settings`);
  const body = await response.text();
  if (!response.ok) throw new Error(`Endpoint pengaturan ${response.status}: ${body}`);
  const settings = JSON.parse(body).data;
  const warnLimit = Number(settings?.warnLimit);
  const dangerLimit = Number(settings?.dangerLimit);
  const tariffPerKwh = Number(settings?.tariffPerKwh);
  if (![warnLimit, dangerLimit, tariffPerKwh].every(Number.isFinite) || tariffPerKwh <= 0) throw new Error("Pengaturan ambang atau tarif belum valid");
  return { warnLimit, dangerLimit, tariffPerKwh };
}

async function getEnergyState(loadId) {
  const connection = await mysql.createConnection({ host: config.db.host, user: config.db.user, password: config.db.password, database: config.db.name });
  try {
    const [totalRows] = await connection.query("SELECT COALESCE(SUM(daily_energy), 0) AS daily_energy FROM energy_counters WHERE energy_date = CURDATE()");
    const [loadRows] = await connection.query("SELECT COALESCE(last_energy, 0) AS last_energy FROM energy_counters WHERE load_id = ? LIMIT 1", [loadId]);
    return { dailyEnergy: Number(totalRows[0]?.daily_energy) || 0, lastEnergy: Number(loadRows[0]?.last_energy) || 0 };
  } finally { await connection.end(); }
}

async function main() {
  if (!["threshold", "anomaly"].includes(mode)) { usage(); return; }
  if (!config.whatsapp.enabled) throw new Error("WA_ENABLED belum true di .env");
  if (!config.whatsapp.accessToken || !config.whatsapp.phoneNumberId || !config.whatsapp.recipientPhone) throw new Error("WA_ACCESS_TOKEN, WA_PHONE_NUMBER_ID, dan WA_RECIPIENT_PHONE wajib diisi");

  const loadId = Number(valueAfter("--load-id") || (mode === "anomaly" ? args[1] : 1));
  if (!Number.isInteger(loadId) || loadId <= 0) throw new Error("--load-id harus berupa angka positif");
  const measuredAt = new Date().toISOString();

  if (mode === "threshold") {
    const level = valueAfter("--level") || args[1];
    if (!["warn", "danger"].includes(level)) throw new Error("Gunakan threshold --level warn|danger");
    const settings = await getThresholdSettings();
    const energyState = await getEnergyState(loadId);
    const limit = level === "danger" ? settings.dangerLimit : settings.warnLimit;
    // Lewati ambang hanya sedikit agar alert muncul tepat setelah batas,
    // bukan baru pada 105% dari batas.
    const targetCost = limit + 1;
    const energyDelta = Math.max(0.001, (targetCost / settings.tariffPerKwh) - energyState.dailyEnergy);
    const chunkKwh = 1;
    const chunks = Math.ceil(energyDelta / chunkKwh);
    console.log(`Ambang ${level}: Rp${limit.toLocaleString("id-ID")}; tarif Rp${settings.tariffPerKwh.toLocaleString("id-ID")}/kWh; tambahan energi ${energyDelta.toFixed(6)} kWh dalam ${chunks} pembacaan.`);
    const startTime = Date.now() - (chunks + 2) * 60 * 60 * 1000;
    let cumulativeEnergy = energyState.lastEnergy;
    for (let index = 0; index <= chunks; index += 1) {
      const timestamp = new Date(startTime + index * 60 * 60 * 1000).toISOString();
      if (index > 0) cumulativeEnergy += Math.min(chunkKwh, energyDelta - (index - 1) * chunkKwh);
      await postReadings([{ load_id: loadId, voltage: 220, current: 45.45, power: 10000, energy: cumulativeEnergy, frequency: 50, power_factor: 1, measured_at: timestamp }]);
    }
    return;
  }

  if (mode === "anomaly") {
    const connection = await mysql.createConnection({ host: config.db.host, user: config.db.user, password: config.db.password, database: config.db.name });
    try {
      await connection.query("UPDATE loads SET relay_status = 1, anomaly_protection = 1, baseline_watt = 100, anomaly_threshold_pct = 30, last_seen = NOW() WHERE id = ?", [loadId]);
    } finally { await connection.end(); }
    await postReadings([{ load_id: loadId, voltage: 220, current: 0.82, power: 180, energy: 1, frequency: 50, power_factor: 1, measured_at: measuredAt }]);
    console.log(`Skenario anomali dikirim untuk ${names[loadId] || `load ${loadId}`}; controller seharusnya mematikan relay dan mengirim WhatsApp.`);
    return;
  }

}

main().catch((error) => { console.error("Tes integrasi WhatsApp gagal:", error.message || error); process.exitCode = 1; });
