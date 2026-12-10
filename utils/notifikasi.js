const config = require("../config/env");
const DEFAULT_SETTINGS = { warnLimit: 50000, dangerLimit: 100000, tariffPerKwh: 1444.7 };
let notificationSettings = { ...DEFAULT_SETTINGS };
function resetNotificationSettings() {
  notificationSettings = null;
  // Reset operasional juga mengizinkan peringatan biaya dikirim ulang.
  alertState.delete("cost-warn");
  alertState.delete("cost-danger");
}
const alertState = new Map();
function setNotificationSettings(settings) { const v = validateNotificationSettings(settings); if (!v.valid) throw new Error(v.reason); notificationSettings = { warnLimit: v.warnLimit, dangerLimit: v.dangerLimit, tariffPerKwh: v.tariffPerKwh }; }
function validateNotificationSettings(settings) { const warnLimit = Number(settings?.warnLimit), dangerLimit = Number(settings?.dangerLimit), tariffPerKwh = Number(settings?.tariffPerKwh); if (![warnLimit, dangerLimit, tariffPerKwh].every(Number.isFinite) || warnLimit < 0 || dangerLimit < warnLimit || tariffPerKwh < 0) return { valid: false, reason: "Pengaturan notifikasi tidak valid" }; return { valid: true, warnLimit, dangerLimit, tariffPerKwh }; }
function getNotificationSettings() { return notificationSettings; }
function isWhatsAppConfigured() { return Boolean(config.whatsapp.enabled && config.whatsapp.accessToken && config.whatsapp.phoneNumberId && config.whatsapp.recipientPhone); }
async function sendWhatsAppAlert(message, key, cooldownMs = 30 * 60 * 1000) {
  if (!isWhatsAppConfigured()) return false;
  const now = Date.now();
  if (now - (alertState.get(key) || 0) < cooldownMs) return false;
  // Kunci sebelum request dikirim agar beberapa pembacaan bersamaan tidak
  // melewati cooldown secara bersamaan (race condition).
  alertState.set(key, now);
  const response = await fetch(`https://graph.facebook.com/${config.whatsapp.graphVersion}/${config.whatsapp.phoneNumberId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${config.whatsapp.accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", to: config.whatsapp.recipientPhone, type: "text", text: { body: message.slice(0, 4096) } }) });
  const body = await response.text();
  if (!response.ok) {
    alertState.delete(key);
    throw new Error(`Meta WhatsApp ${response.status}: ${body}`);
  }
  return true;
}
async function cekDanKirimNotif(totalEnergyKwh) { try { const cost = Math.max(0, Number(totalEnergyKwh) || 0) * notificationSettings.tariffPerKwh; const level = cost >= notificationSettings.dangerLimit ? "danger" : cost >= notificationSettings.warnLimit ? "warn" : "safe"; if (level === "safe") { alertState.delete("cost-warn"); alertState.delete("cost-danger"); return false; } const label = level === "danger" ? "TINGGI" : "WASPADA"; return await sendWhatsAppAlert(`⚠️ PERINGATAN BIAYA LISTRIK (${label})\n\nPemakaian hari ini: Rp${Math.round(cost).toLocaleString("id-ID")}\nEnergi: ${Number(totalEnergyKwh).toFixed(3)} kWh\n\nMohon periksa dashboard SEMS.`, `cost-${level}`); } catch (error) { console.error("[WhatsApp] Gagal mengirim peringatan biaya:", error.message); return false; } }
async function kirimNotifikasiAnomali({ loadId, deviceName, baseline, triggered, threshold }) { try { return await sendWhatsAppAlert(`⚠️ PERINGATAN ANOMALI PEMAKAIAN\n\nPerangkat: ${deviceName || "Tidak diketahui"}\nDaya normal: ${Number(baseline).toFixed(1)} Watt\nDaya terukur: ${Number(triggered).toFixed(1)} Watt\nBatas anomali: ${Number(threshold).toFixed(0)}%\n\n🚨 Relay telah dimatikan otomatis untuk keamanan.\n\nWaktu: ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB\n\nMohon periksa kondisi perangkat melalui dashboard SEMS.`, `anomaly-${loadId || deviceName || "unknown"}`, 5 * 1000); } catch (error) { console.error("[WhatsApp] Gagal mengirim peringatan anomali:", error.message); return false; } }
module.exports = { cekDanKirimNotif, kirimNotifikasiAnomali, setNotificationSettings, resetNotificationSettings, validateNotificationSettings, getNotificationSettings };
