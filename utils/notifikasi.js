let notificationSettings = null;

function setNotificationSettings(settings) {
  const validation = validateNotificationSettings(settings);
  if (!validation.valid) throw new Error(validation.reason);
  const { warnLimit, dangerLimit, tariffPerKwh } = validation;
  notificationSettings = { warnLimit, dangerLimit, tariffPerKwh };
}

function validateNotificationSettings(settings) {
  const warnLimit = Number(settings?.warnLimit);
  const dangerLimit = Number(settings?.dangerLimit);
  const tariffPerKwh = Number(settings?.tariffPerKwh);
  if (![warnLimit, dangerLimit, tariffPerKwh].every(Number.isFinite) || warnLimit < 0 || dangerLimit < warnLimit || tariffPerKwh < 0) {
    return { valid: false, reason: "Pengaturan notifikasi tidak valid" };
  }
  return { valid: true, warnLimit, dangerLimit, tariffPerKwh };
}

function getNotificationSettings() {
  return notificationSettings;
}

// Kompatibilitas internal; pengiriman pesan eksternal sudah dihapus.
function kirimNotifikasiAnomali() {}
function cekDanKirimNotif() {}

module.exports = { cekDanKirimNotif, kirimNotifikasiAnomali, setNotificationSettings, validateNotificationSettings, getNotificationSettings };
