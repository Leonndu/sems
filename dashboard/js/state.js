let energyChart = null;
let monthlyChart = null;
let monthlyKwhChart = null;
let powerTrendChart = null;
let energyTrendChart = null;
let voltageChart = null;
let voltageMonthlyChart = null;
let powerTrendPoints = [];
let energyTrendPoints = [];
let energyTrendDataRange = null;
let dailyLampEnergyByLoad = new Map();
let dailyLampEnergyReady = false;
let lastRelaySnapshot = new Map();
let latestRelayStatusById = new Map();
let notificationSeq = 0;
let activeStatusNotification = null;
let activeStatusTimer = null;
let activeStatusCountdown = null;

function buildTimeLabels() {
  return Array.from({ length: 25 }, (_, index) =>
    index === 24 ? "23:59" : `${String(index).padStart(2, "0")}:00`,
  );
}

function normalizeDayEndLabel(time) {
  return String(time || "") === "24:00" ? "23:59" : String(time || "");
}
