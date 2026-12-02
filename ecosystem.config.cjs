module.exports = {
  apps: [{
    name: "monitoring-listrik",
    script: "server.js",
    env: { NODE_ENV: "production" },
    autorestart: true,
    watch: false,
  }],
};
