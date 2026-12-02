const API_BASE_URL =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1"
    ? "http://localhost:3000"
    : window.location.origin;

const LATEST_API = `${API_BASE_URL}/api/power-readings/latest`;
const ENERGY_API = `${API_BASE_URL}/api/power-readings/energy-today`;
const MONTHLY_API = `${API_BASE_URL}/api/power-readings/energy-monthly`;
const TOTAL_TODAY_API = `${API_BASE_URL}/api/power-readings/total-today`;
const POWER_TREND_API = `${API_BASE_URL}/api/power-readings/trend/power`;
const VOLTAGE_TREND_API = `${API_BASE_URL}/api/power-readings/trend/voltage`;
const VOLTAGE_MONTHLY_API = `${API_BASE_URL}/api/power-readings/voltage-monthly`;
const CONTROL_API = `${API_BASE_URL}/api/relay/control`;
const SCHEDULES_API = `${API_BASE_URL}/api/schedules`;
const BULK_CONTROL_API = `${API_BASE_URL}/api/relay/bulk`;
const RELAY_ALL_API = `${API_BASE_URL}/api/relay/all`;
const PZEM_RESET_API = `${API_BASE_URL}/api/pzem/reset`;

const CHART_COLORS = {
  orange: "#7C7DFF",
  teal: "#22D3EE",
  green: "#4ADE9B",
  purple: "#C084FC",
  pink: "#FB7185",
};
const POWER_TREND_COLOR = "#22D3EE";
const POWER_TREND_FILL = "rgba(34, 211, 238, 0.14)";
const LOAD_LABELS = {
  1: "In-lite",
  2: "Osram",
  3: "Philips",
  4: "Hannochs",
  5: "Nerolight",
};
const LOAD_ORDER = [1, 2, 3, 4, 5];

const CHART_PALETTE = [
  CHART_COLORS.orange,
  CHART_COLORS.teal,
  CHART_COLORS.green,
  CHART_COLORS.purple,
  CHART_COLORS.pink,
];
let CHART_TEXT = "#a3acd0";
let CHART_GRID = "rgba(139, 140, 255, 0.14)";
let CHART_ZERO_LINE = "rgba(255,255,255,0.18)";

function getLoadLabel(id) {
  return LOAD_LABELS[id] || `Load ${id}`;
}
