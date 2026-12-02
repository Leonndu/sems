const { getNotificationSettings, setNotificationSettings, validateNotificationSettings } = require('../utils/notifikasi');
const db = require('../db');
const { validateTariffConfig } = require('../utils/tariff');

exports.getSettings = (req, res) => res.json({ data: getNotificationSettings() });

exports.updateSettings = async (req, res) => {
  try {
    const phone = String(req.body?.notificationPhone || '').replace(/\D/g, '');
    if (phone && phone.length < 10) return res.status(400).json({ message: 'Nomor WhatsApp tidak valid' });
    const tariff = Number(req.body.tariffPerKwh);
    const plan = String(req.body.tariffPlan || 'CUSTOM').slice(0, 32);
    const tariffValidation = validateTariffConfig(plan, req.body.tariffPerKwh);
    if (!tariffValidation.valid) return res.status(400).json({ message: tariffValidation.reason });
    const settingsValidation = validateNotificationSettings(req.body);
    if (!settingsValidation.valid) return res.status(400).json({ message: settingsValidation.reason });
    if (Number.isFinite(tariff)) {
      await db.withTransaction(async (conn) => {
        await conn.query('UPDATE tariff_history SET effective_until = NOW() WHERE effective_until IS NULL');
        await conn.query(
          `INSERT INTO tariff_history (tariff_plan, customer_group, tariff_per_kwh, effective_from)
           VALUES (?, ?, ?, NOW())`,
          [plan, plan === '900_SUBSIDI' ? 'SUBSIDI' : plan === '900_RTM' ? 'RTM' : null, tariff],
        );
      });
    }
    // Commit database changes first; memory must not change when persistence fails.
    setNotificationSettings(req.body);
    return res.json({ message: 'Pengaturan notifikasi diperbarui', data: getNotificationSettings() });
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};
