const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");
const { db } = require("../config/env");

function identifier(value) {
  if (!/^[A-Za-z0-9_]+$/.test(value || "")) throw new Error("DB_NAME hanya boleh berisi huruf, angka, dan underscore");
  return `\`${value}\``;
}

async function main() {
  if (!db.host || !db.user || db.password === undefined || !db.name) throw new Error("DB_HOST, DB_USER, DB_PASSWORD, dan DB_NAME wajib diisi di .env");
  const database = identifier(db.name);
  const connection = await mysql.createConnection({ host: db.host, user: db.user, password: db.password, multipleStatements: true });
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await connection.query(`USE ${database}`);
    await connection.query(`CREATE TABLE IF NOT EXISTS \`schema_migrations\` (\`name\` VARCHAR(255) NOT NULL PRIMARY KEY, \`ran_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`);

    const directory = path.resolve(__dirname, "..", "db", "migrations");
    const files = fs.readdirSync(directory).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files) {
      const [rows] = await connection.query("SELECT 1 FROM schema_migrations WHERE name = ? LIMIT 1", [file]);
      if (rows.length) {
        console.log(`Skip ${file}`);
        continue;
      }
      const sql = fs.readFileSync(path.join(directory, file), "utf8");
      console.log(`Run ${file}`);
      await connection.query(sql);
      await connection.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
    }
    console.log("Database migration selesai.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Migration gagal:", error.code || "ERROR", error.message || error);
  process.exitCode = 1;
});
