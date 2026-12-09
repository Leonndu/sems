const db = require("../db");
const { resetNotificationSettings } = require("../utils/notifikasi");

exports.home = (req, res) => {
  res.json({
    message: "API monitoring listrik berjalan",
  });
};

exports.health = (req, res) => {
  res.json({
    status: "ok",
    db: db.isConnected() ? "connected" : "not connected",
  });
};

exports.resetOperationalData = async (req, res) => {
  try {
    await db.withTransaction(async (conn) => {
      await conn.query("DELETE FROM power_readings");
      await conn.query("DELETE FROM energy_counters");
      await conn.query("DELETE FROM anomaly_logs");
      await conn.query("DELETE FROM pzem_reset_events");
      await conn.query("DELETE FROM relay_schedules");
      await conn.query("UPDATE pzem_commands SET reset_request = 0, reset_request_id = 0, updated_at = NOW() WHERE id = 1");
      await conn.query("UPDATE loads SET relay_status = 0, last_seen = NULL, last_on_at = NULL, last_off_at = NULL, last_on_duration_sec = 0, baseline_watt = NULL, anomaly_baseline_updated_at = NULL");
    });
    resetNotificationSettings();
    return res.json({ message: "Data operasional berhasil direset" });
  } catch (error) {
    console.error("Gagal reset data operasional:", error);
    return res.status(500).json({ message: "Gagal reset data operasional", error: error.message });
  }
};
