// Development lokal saja: npm run dev
// Nilai ini hanya untuk mesin lokal; production tetap wajib memakai env sendiri.
process.env.NODE_ENV = process.env.NODE_ENV || "development";
process.env.DB_HOST = process.env.DB_HOST || "localhost";
process.env.DB_USER = process.env.DB_USER || "root";
process.env.DB_PASSWORD = process.env.DB_PASSWORD ?? "";
process.env.DB_NAME = process.env.DB_NAME || "db_monitoring_listrik";
process.env.SEMS_DEV_ALLOW_UNAUTH = process.env.SEMS_DEV_ALLOW_UNAUTH || "true";
process.env.SEMS_ALLOWED_ORIGINS = process.env.SEMS_ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000";
const PORT = process.env.PORT || 3000;

// Check the port before loading server.js, which starts the DB connection and
// scheduler as a side effect. This keeps a second dev command from creating
// duplicate background work when the server is already running.
const net = require("node:net");
const portProbe = net.createServer();

portProbe.once("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.log(`Server sudah berjalan di port ${PORT}; gunakan instance yang aktif.`);
    process.exit(0);
  }
  console.error("Gagal memeriksa port server:", error.message);
  process.exit(1);
});

portProbe.listen(PORT, () => {
  portProbe.close(() => {
    const app = require("./server");
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  });
});
