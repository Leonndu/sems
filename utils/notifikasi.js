const https = require("https");
const FONNTE_TOKEN = process.env.FONNTE_TOKEN;
let NOMOR_TUJUAN = process.env.FONNTE_TARGET || "";
let statusTerakhir = "hemat";
let tanggalStatus = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
let notificationSettings = null;

function setNotificationSettings(settings) {
  const validation = validateNotificationSettings(settings);
  if (!validation.valid) throw new Error(validation.reason);
  const { warnLimit, dangerLimit, tariffPerKwh, phone } = validation;
  notificationSettings = { warnLimit, dangerLimit, tariffPerKwh };
  if (phone.length >= 10) NOMOR_TUJUAN = phone;
  statusTerakhir = "hemat";
}
function validateNotificationSettings(settings) {
  const warnLimit = Number(settings?.warnLimit);
  const dangerLimit = Number(settings?.dangerLimit);
  const tariffPerKwh = Number(settings?.tariffPerKwh);
  const phone = String(settings?.notificationPhone || '').replace(/\D/g, '');
  if (![warnLimit, dangerLimit, tariffPerKwh].every(Number.isFinite) || warnLimit < 0 || dangerLimit < warnLimit || tariffPerKwh < 0) return { valid: false, reason: "Pengaturan notifikasi tidak valid" };
  return { valid: true, warnLimit, dangerLimit, tariffPerKwh, phone };
}
function getNotificationSettings() { return notificationSettings; }
function resetStatusJikaHariBerganti() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  if (today !== tanggalStatus) { statusTerakhir = "hemat"; tanggalStatus = today; }
}
function kirimWA(message) {
  if (!FONNTE_TOKEN || !NOMOR_TUJUAN) {
    console.error("[Fonnte] FONNTE_TOKEN/FONNTE_TARGET belum dikonfigurasi");
    return;
  }
  const body = JSON.stringify({ target: NOMOR_TUJUAN, message });
  const req = https.request({ hostname: "api.fonnte.com", path: "/send", method: "POST", headers: { Authorization: FONNTE_TOKEN, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, (res) => { let data = ""; res.on("data", (chunk) => (data += chunk)); res.on("end", () => console.log(`[Fonnte] Status: ${res.statusCode} | Response: ${data}`)); });
  req.on("error", (error) => console.error("[Fonnte] Gagal kirim WA:", error.message)); req.write(body); req.end();
}
function kirimNotifikasiAnomali({ loadId, deviceName, baseline, triggered, threshold }) {
  if (!notificationSettings || !NOMOR_TUJUAN) return;
  kirimWA(`⚠️ SEMS - PERLINDUNGAN CERDAS\n\n${deviceName || `Perangkat ${loadId}`} mengalami lonjakan daya.\nPola normal: ${Number(baseline).toFixed(1)} W\nTerbaca: ${Number(triggered).toFixed(1)} W\nBatas toleransi: ${Number(threshold).toFixed(0)}%\n\nPerangkat sudah dimatikan otomatis untuk keamanan.`);
}
function cekDanKirimNotif(totalEnergyKwh) {
  resetStatusJikaHariBerganti();
  if (!notificationSettings) return;
  const value = Number(totalEnergyKwh) || 0;
  const cost = value * notificationSettings.tariffPerKwh;
  const statusBaru = cost < notificationSettings.warnLimit ? "hemat" : cost < notificationSettings.dangerLimit ? "waspada" : "boros";
  if (statusBaru === statusTerakhir) return;
  const waktu = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "long", year: "numeric" });
  const biaya = `Rp ${Math.round(cost).toLocaleString("id-ID")}`;
  if (statusBaru === "waspada") kirimWA(`⚠️ *SEMS — PERLU DIPERHATIKAN*\n\nPemakaian hari ini: *${value.toFixed(4)} kWh*\nPerkiraan biaya: *${biaya}*\nWaktu: ${waktu}\n\nPeriksa lampu atau perangkat yang masih menyala.`);
  else if (statusBaru === "boros") kirimWA(`🔴 *SEMS — KONSUMSI TINGGI*\n\nPemakaian hari ini: *${value.toFixed(4)} kWh*\nPerkiraan biaya: *${biaya}*\nWaktu: ${waktu}\n\nMatikan perangkat yang tidak sedang digunakan.`);
  else if (statusTerakhir !== "hemat") kirimWA(`✅ *SEMS — NORMAL*\n\nPemakaian hari ini: *${value.toFixed(4)} kWh*\nPerkiraan biaya: *${biaya}*\nWaktu: ${waktu}`);
  statusTerakhir = statusBaru;
}
module.exports = { cekDanKirimNotif, kirimNotifikasiAnomali, setNotificationSettings, validateNotificationSettings, getNotificationSettings };
