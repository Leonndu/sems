const db = require("../db");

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
