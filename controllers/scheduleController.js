const db = require("../db");

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

exports.getAllSchedules = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        l.id AS load_id,
        COALESCE(s.enabled, 0) AS enabled,
        s.time, COALESCE(s.action, 'off') AS action, COALESCE(s.repeat_daily, 1) AS repeat_daily, s.run_date
      FROM loads l
      LEFT JOIN relay_schedules s ON s.load_id = l.id
      ORDER BY l.id ASC
    `);

    return res.json(
      rows.map((row) => ({
        load_id: Number(row.load_id),
        enabled: Boolean(Number(row.enabled)),
        time: row.time || null,
        action: row.action || 'off',
        repeat_daily: Boolean(Number(row.repeat_daily)), run_date: row.run_date || null,
      })),
    );
  } catch (error) {
    console.error("Gagal mengambil jadwal relay:", error);
    return res.status(500).json({ message: "Gagal mengambil jadwal relay" });
  }
};

exports.getSchedule = async (req, res) => {
  try {
    const loadId = Number(req.params.load_id);
    if (!Number.isInteger(loadId) || loadId <= 0) {
      return res.status(400).json({ message: "load_id tidak valid" });
    }

    const [rows] = await db.query(
      `
        SELECT
          l.id AS load_id,
          COALESCE(s.enabled, 0) AS enabled,
          s.time, COALESCE(s.action, 'off') AS action, COALESCE(s.repeat_daily, 1) AS repeat_daily, s.run_date
        FROM loads l
        LEFT JOIN relay_schedules s ON s.load_id = l.id
        WHERE l.id = ?
        LIMIT 1
      `,
      [loadId],
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Data relay tidak ditemukan" });
    }

    return res.json({
      load_id: Number(rows[0].load_id),
      enabled: Boolean(Number(rows[0].enabled)),
      time: rows[0].time || "22:00",
      action: rows[0].action || "off",
      repeat_daily: Boolean(Number(rows[0].repeat_daily)), run_date: rows[0].run_date || null,
    });
  } catch (error) {
    console.error("Gagal mengambil jadwal relay:", error);
    return res.status(500).json({ message: "Gagal mengambil jadwal relay" });
  }
};

exports.saveSchedule = async (req, res) => {
  try {
    const loadId = Number(req.params.load_id);
    const { enabled, time, action = 'off', repeat_daily = true, run_date = null } = req.body;
    if (!Number.isInteger(loadId) || loadId <= 0) {
      return res.status(400).json({ message: "load_id tidak valid" });
    }
    if (typeof enabled !== "boolean") {
      return res.status(400).json({ message: "enabled harus berupa true atau false" });
    }
    if (typeof time !== "string" || !TIME_PATTERN.test(time)) {
      return res.status(400).json({ message: "time harus berformat HH:MM" });
    }
    if (action !== 'on' && action !== 'off') return res.status(400).json({ message: "action harus berupa on atau off" });
    if (typeof repeat_daily !== 'boolean') return res.status(400).json({ message: "repeat_daily harus berupa true atau false" });
    if (!repeat_daily && (typeof run_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(run_date))) return res.status(400).json({ message: "Tanggal sekali jalan wajib diisi" });

    const [loads] = await db.query("SELECT id FROM loads WHERE id = ? LIMIT 1", [loadId]);
    if (loads.length === 0) {
      return res.status(404).json({ message: "Data relay tidak ditemukan" });
    }

    await db.query(
      `
        INSERT INTO relay_schedules (load_id, enabled, time, action, repeat_daily, run_date)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          enabled = VALUES(enabled),
          time = VALUES(time),
          action = VALUES(action),
          repeat_daily = VALUES(repeat_daily), run_date = VALUES(run_date),
          updated_at = CURRENT_TIMESTAMP
      `,
      [loadId, enabled ? 1 : 0, time, action, repeat_daily ? 1 : 0, repeat_daily ? null : run_date],
    );

    return res.json({ success: true });
  } catch (error) {
    console.error("Gagal menyimpan jadwal relay:", error);
    return res.status(500).json({ message: "Gagal menyimpan jadwal relay" });
  }
};
