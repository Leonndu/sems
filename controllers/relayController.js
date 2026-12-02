const db = require("../db");
const { normalizeResetRequestId, nextResetRequestId } = require('../utils/resetIdentity');
const { staleSeconds } = require("../utils/dataQuality");

exports.getRelayStatus = async (req, res) => {
  try {
    const id = req.query.id || req.body.id;

    if (!id) {
      return res.status(400).json({
        message: "id wajib diisi",
      });
    }

    const [rows] = await db.query(
      `
      SELECT
        id,
        relay_status,
        last_seen,
        last_on_at,
        last_off_at,
        last_on_duration_sec,
        baseline_watt,
        last_on_at AS effective_last_on_at,
        CASE
          WHEN last_seen IS NULL THEN 'offline'
          WHEN TIMESTAMPDIFF(SECOND, last_seen, NOW()) <= ? THEN 'online'
          ELSE 'offline'
        END AS connection_status
      FROM loads
      WHERE id = ?
      LIMIT 1
      `,
      [staleSeconds(), id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Data relay tidak ditemukan",
      });
    }

    return res.json({
      id: rows[0].id,
      relay_status: rows[0].relay_status,
      last_seen: rows[0].last_seen,
      last_on_at: rows[0].last_on_at,
      last_off_at: rows[0].last_off_at,
      last_on_duration_sec: rows[0].last_on_duration_sec,
      anomaly_ready: rows[0].baseline_watt !== null && rows[0].baseline_watt !== undefined,
      effective_last_on_at: rows[0].effective_last_on_at,
      connection_status: rows[0].connection_status,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Gagal ambil relay status",
      error: error.message,
    });
  }
};

exports.getAllRelayStatus = async (req, res) => {
  try {
    const [rows] = await db.query(
      `
      SELECT
        id,
        name,
        relay_status,
        last_seen,
        last_on_at,
        last_off_at,
        last_on_duration_sec,
        baseline_watt,
        last_on_at AS effective_last_on_at,
        CASE
          WHEN last_seen IS NULL THEN 'offline'
          WHEN TIMESTAMPDIFF(SECOND, last_seen, NOW()) <= ? THEN 'online'
          ELSE 'offline'
        END AS connection_status
      FROM loads
      ORDER BY id ASC
      `,
      [staleSeconds()]
    );

    return res.json({
      data: rows.map((row) => ({
        ...row,
        anomaly_ready: row.baseline_watt !== null && row.baseline_watt !== undefined,
      })),
    });
  } catch (error) {
    return res.status(500).json({
      message: "Gagal ambil semua relay status",
      error: error.message,
    });
  }
};

async function setRelayStatusById(id, status) {
  const relayStatus = Number(status) ? 1 : 0;
  const [currentRows] = await db.query(
    "SELECT relay_status, last_on_at, last_on_duration_sec FROM loads WHERE id = ? LIMIT 1",
    [id],
  );

  if (currentRows.length === 0) {
    const error = new Error("Data relay tidak ditemukan");
    error.statusCode = 404;
    throw error;
  }

  const current = currentRows[0];
  let sql;
  let params;

  if (relayStatus === 1 && Number(current.relay_status) !== 1) {
    sql = `
      UPDATE loads
      SET relay_status = 1,
          last_on_at = NOW(),
          last_off_at = NULL
      WHERE id = ?
    `;
    params = [id];
  } else if (relayStatus === 1) {
    sql = "UPDATE loads SET relay_status = 1 WHERE id = ?";
    params = [id];
  } else {
    sql = `
      UPDATE loads
      SET relay_status = 0,
          last_off_at = NOW(),
          last_on_duration_sec = CASE
            WHEN last_on_at IS NULL THEN last_on_duration_sec
            ELSE TIMESTAMPDIFF(SECOND, last_on_at, NOW())
          END
      WHERE id = ?
    `;
    params = [id];
  }

  await db.query(sql, params);
  const durationSec =
    relayStatus === 1
      ? null
      : current.last_on_at
        ? Math.max(
            0,
            Math.floor(
              (Date.now() - new Date(current.last_on_at).getTime()) / 1000,
            ),
          )
        : current.last_on_duration_sec ?? null;

  return {
    id,
    relay_status: relayStatus,
    last_on_duration_sec: durationSec,
  };
}

exports.setRelayStatusById = setRelayStatusById;

exports.updateAnomalyProtection = async (req, res) => {
  const id = Number(req.params.id || req.body.id);
  const enabled = req.body.anomaly_protection;
  const threshold = req.body.anomaly_threshold_pct;
  if (!Number.isInteger(id) || id <= 0 || ![true, false, 0, 1, '0', '1'].includes(enabled)) {
    return res.status(400).json({ message: 'id dan anomaly_protection wajib valid' });
  }
  const values = [Number(enabled) ? 1 : 0];
  let sql = 'UPDATE loads SET anomaly_protection = ?';
  if (threshold !== undefined) {
    const parsedThreshold = Number(threshold);
    if (!Number.isFinite(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 500) {
      return res.status(400).json({ message: 'anomaly_threshold_pct harus antara 0 sampai 500' });
    }
    sql += ', anomaly_threshold_pct = ?';
    values.push(parsedThreshold);
  }
  sql += ' WHERE id = ?';
  values.push(id);
  try {
    const [result] = await db.query(sql, values);
    if (!result.affectedRows) return res.status(404).json({ message: 'Data relay tidak ditemukan' });
    const [rows] = await db.query(
      'SELECT id, anomaly_protection, baseline_watt, anomaly_threshold_pct FROM loads WHERE id = ?',
      [id],
    );
    return res.json({ message: 'Anomaly Protection diperbarui', data: rows[0] });
  } catch (error) {
    return res.status(500).json({ message: 'Gagal memperbarui Anomaly Protection', error: error.message });
  }
};

exports.getLatestAnomaly = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'id tidak valid' });
  try {
    const [rows] = await db.query(
      'SELECT id, load_id, baseline_watt, triggered_watt, triggered_at FROM anomaly_logs WHERE load_id = ? ORDER BY triggered_at DESC, id DESC LIMIT 1',
      [id],
    );
    return res.json({ data: rows[0] || null });
  } catch (error) {
    return res.status(500).json({ message: 'Gagal mengambil riwayat anomali', error: error.message });
  }
};

exports.updateRelayStatus = async (req, res) => {
  const { id, status } = req.body;
  if (!id || status === undefined) {
    return res.status(400).json({ message: "id dan status wajib diisi" });
  }

  try {
    const result = await setRelayStatusById(id, status);
    return res.json({ message: "Relay status berhasil diupdate", ...result });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error.message || "Gagal update relay status",
      error: error.statusCode ? undefined : error.message,
    });
  }
};

exports.updateLastSeen = async (req, res) => {
  try {
    const { id, ids } = req.body;
    const targetIds = Array.isArray(ids) && ids.length > 0 ? ids : id ? [id] : [];

    if (targetIds.length === 0) {
      return res.status(400).json({
        message: "id atau ids wajib diisi",
      });
    }

    const [result] = await db.query(
      `UPDATE loads SET last_seen = NOW() WHERE id IN (${targetIds.map(() => "?").join(",")})`,
      targetIds
    );

    return res.json({
      message: "last_seen berhasil diupdate",
      updated: result.affectedRows,
      ids: targetIds,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Gagal update last_seen",
      error: error.message,
    });
  }
};

// GET /api/pzem/reset → dipanggil ESP32 tiap 10 detik buat cek flag
exports.getPzemResetStatus = async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, reset_request, reset_request_id, updated_at FROM pzem_commands WHERE id = 1 LIMIT 1"
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Data reset status tidak ditemukan",
      });
    }

    return res.json({ data: rows[0] });
  } catch (error) {
    return res.status(500).json({
      message: "Gagal ambil status reset",
      error: error.message,
    });
  }
};

// POST /api/pzem/reset
exports.requestPzemReset = async (req, res) => {
  try {
    if (req.body.reset_request === undefined) {
      return res.status(400).json({ message: "reset_request wajib diisi" });
    }
    const resetRequest = Number(req.body.reset_request) ? 1 : 0;

    if (resetRequest === 1) {
      await db.withTransaction(async (conn) => {
        const [current] = await conn.query("SELECT reset_request_id FROM pzem_commands WHERE id = 1 FOR UPDATE");
        if (!current.length) throw new Error('pzem_commands id=1 tidak tersedia');
        const requestId = nextResetRequestId(String(current[0].reset_request_id));
        await conn.query("UPDATE pzem_commands SET reset_request = 1, reset_request_id = reset_request_id + 1, updated_at = NOW() WHERE id = 1");
        await conn.query("INSERT INTO pzem_reset_events (request_id, requested_at, requested_by, status) VALUES (?, NOW(), ?, 'requested')", [requestId, String(req.user?.id || req.ip || 'api')]);
        req.resetRequestId = requestId;
      });
      return res.json({
        message: "Permintaan reset PZEM dicatat. Histori pembacaan tidak dihapus.",
        reset_request: resetRequest,
        power_readings_cleared: false,
        deleted_scope: null,
        deleted_rows: 0,
        request_id: req.resetRequestId,
      });
    } else {
      await db.withTransaction(async (conn) => {
        const requestId = normalizeResetRequestId(req.body.request_id);
        if (requestId === null || requestId === '0') throw new Error('request_id wajib diisi untuk acknowledgment');
        const resetStatus = req.body.reset_status === 'failed' ? 'failed' : 'applied';
        const [commandResult] = await conn.query("UPDATE pzem_commands SET reset_request = 0, updated_at = NOW() WHERE id = 1 AND reset_request = 1 AND reset_request_id = ?", [requestId]);
        if (commandResult.affectedRows !== 1) throw new Error('acknowledgment reset sudah stale atau request tidak aktif');
        const sensorMask = req.body.sensor_mask == null ? null : String(req.body.sensor_mask);
        const [eventResult] = await conn.query("UPDATE pzem_reset_events SET applied_at = NOW(), status = ?, meter_after_json = COALESCE(?, meter_after_json) WHERE request_id = ? AND status = 'requested'", [resetStatus, sensorMask ? JSON.stringify({ sensor_mask: sensorMask }) : null, requestId]);
        if (eventResult.affectedRows !== 1) throw new Error('event reset aktif tidak ditemukan');
      });
    }

    return res.json({
      message: "Reset request berhasil diupdate",
      reset_request: resetRequest,
      power_readings_cleared: false,
    });
  } catch (error) {
    return res.status(500).json({ message: "Gagal update reset request", error: error.message });
  }
};

// PATCH /api/pzem/reset
exports.updatePzemResetStatus = async (req, res) => {
  return exports.requestPzemReset(req, res);
};

exports.updateRelayBulk = async (req, res) => {
  try {
    const { mode } = req.body;
    const [loads] = await db.query(
      "SELECT id, relay_status, last_on_at, last_on_duration_sec FROM loads ORDER BY id ASC"
    );

    if (loads.length === 0) {
      return res.status(404).json({
        message: "Data relay tidak ditemukan",
      });
    }

    const ids = loads.map((row) => row.id);
    let targetIds = [];
    let nextStatus = 0;

    if (mode === "all_on") {
      targetIds = ids;
      nextStatus = 1;
    } else if (mode === "all_off") {
      targetIds = ids;
      nextStatus = 0;
    } else if (mode === "random_3") {
      targetIds = ids.sort(() => Math.random() - 0.5).slice(0, 3);
      nextStatus = 1;
    } else if (mode === "random_2") {
      targetIds = ids.sort(() => Math.random() - 0.5).slice(0, 2);
      nextStatus = 1;
    } else {
      return res.status(400).json({
        message: "mode tidak valid",
      });
    }

    const placeholders = targetIds.map(() => "?").join(",");

    if (targetIds.length > 0) {
      if (nextStatus === 1) {
        await db.query(
          `
          UPDATE loads
          SET relay_status = 1,
              last_on_at = IF(relay_status = 1, last_on_at, NOW()),
              last_off_at = NULL
          WHERE id IN (${placeholders})
          `,
          targetIds
        );
      } else {
        await db.query(
          `
          UPDATE loads
          SET relay_status = 0,
              last_off_at = NOW(),
              last_on_duration_sec = CASE
                WHEN last_on_at IS NULL THEN last_on_duration_sec
                ELSE TIMESTAMPDIFF(SECOND, last_on_at, NOW())
              END
          WHERE id IN (${placeholders})
          `,
          targetIds
        );
      }
    }

    return res.json({
      message: "Bulk relay berhasil diupdate",
      mode,
      relay_status: nextStatus,
      ids: targetIds,
      updated: targetIds.length,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Gagal update bulk relay",
      error: error.message,
    });
  }
};
