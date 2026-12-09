const config = require("./config/env");

const express = require("express");
const cors = require("cors");
const path = require("path");
const { startScheduler } = require("./utils/scheduler");

const app = express();
const routes = require("./routes");
const db = require("./db");

if (config.nodeEnv === "development") {
  const { createDevLiveReload } = require("./utils/devLiveReload");
  app.use("/dashboard", createDevLiveReload(path.join(__dirname, "dashboard")));
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
// Melayani file dashboard
app.use("/dashboard", express.static(path.join(__dirname, "dashboard")));
app.use("/img", express.static(path.join(__dirname, "img")));
app.use("/vendor/uplot", express.static(path.join(__dirname, "node_modules/uplot/dist")));

// API
app.use("/", routes);

db.connect();
startScheduler();

if (require.main === module) {
  app.listen(config.port, config.host, () => console.log(`SEMS berjalan di http://${config.host}:${config.port}`));
}

module.exports = app;
