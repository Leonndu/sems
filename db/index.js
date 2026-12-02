const mysql = require("mysql2");
const { db: database } = require("../config/env");

// ============================================================
// KONFIGURASI DATABASE
// ── Lokal: isi langsung di bawah (LOCAL_* )
// ── Hosting (cPanel): set environment variable sebelum deploy,
//    atau ganti nilai fallback di bawah dengan kredensial cPanel.
// ============================================================

// ── Untuk development LOKAL ─────────────────────────────────
const DB_HOST = database.host;
const DB_USER = database.user;
const DB_PASSWORD = database.password;
const DB_NAME = database.name;
if (!DB_HOST || !DB_USER || DB_PASSWORD === undefined || !DB_NAME)
  throw new Error(
    "DB_HOST, DB_USER, DB_PASSWORD, dan DB_NAME wajib dikonfigurasi",
  );

// ── Untuk HOSTING (cPanel) ──────────────────────────────────
// Saat deploy ke cPanel, set environment variable berikut:
//   DB_HOST     = localhost (biasanya tetap localhost di cPanel)
//   DB_USER     = cpanel_username_dbuser
//   DB_PASSWORD = password_database
//   DB_NAME     = cpanel_username_db_monitoring
// Atau ganti nilai fallback di bawah langsung (kurang aman):
//   process.env.DB_HOST     || "localhost"  ← ganti "localhost"
//   process.env.DB_USER     || "root"       ← ganti dengan user cPanel
//   dst.
// ============================================================

const pool = mysql.createPool({
  host: DB_HOST,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  supportBigNumbers: true,
  bigNumberStrings: true,
});

let connected = false;

exports.connect = () => {
  pool.getConnection((err, conn) => {
    if (err) {
      connected = false;
      console.error("Gagal konek ke MySQL:", err.message);
      return;
    }
    connected = true;
    console.log("MySQL pool connected");
    conn.release();
  });
};

exports.query = (sql, params = []) => {
  return pool.promise().query(sql, params);
};

exports.withTransaction = async (callback) => {
  const conn = await pool.promise().getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

exports.isConnected = () => connected;
