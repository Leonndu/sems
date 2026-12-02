const express = require("express");
const rateLimit = require("express-rate-limit");
const cors = require("cors");
const { allowedOrigins } = require("./utils/security");
const path = require("path");
const { startScheduler } = require("./utils/scheduler");

if (process.env.NODE_ENV === "production" && !process.env.SEMS_API_TOKEN) {
  throw new Error("SEMS_API_TOKEN wajib dikonfigurasi pada production");
}

const app = express();
const routes = require("./routes");
const db = require("./db");

if (process.env.NODE_ENV === "development") {
  const { createDevLiveReload } = require("./utils/devLiveReload");
  app.use("/dashboard", createDevLiveReload(path.join(__dirname, "dashboard")));
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors({ origin: allowedOrigins(), credentials: true }));
const powerReadingRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: 'Terlalu banyak request, coba lagi nanti' }),
});

// Melayani file dashboard
app.use("/dashboard", express.static(path.join(__dirname, "dashboard")));
app.use("/img", express.static(path.join(__dirname, "img")));
app.use("/vendor/uplot", express.static(path.join(__dirname, "node_modules/uplot/dist")));

// API
app.use("/api/power-readings", powerReadingRateLimit);
app.use("/", routes);

// ============================================================
// cPanel/Phusion Passenger: export app, JANGAN panggil listen
// Passenger yang akan mengelola port secara otomatis.
// Untuk development lokal, jalankan: node server.local.js
// ============================================================
db.connect();
startScheduler();
module.exports = app;
