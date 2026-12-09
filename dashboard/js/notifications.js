function ensureNotificationHost() {
  let host = document.getElementById("statusNotificationHost");
  if (host) return host;

  host = document.createElement("div");
  host.id = "statusNotificationHost";
  host.className = "status-notification-host";
  host.setAttribute("aria-live", "polite");
  host.setAttribute("aria-relevant", "additions");
  document.body.appendChild(host);
  return host;
}

const actionNotifications = new Map();

function showActionNotification(
  level,
  title,
  message,
  durationMs = 7000,
  coalesceKey = null,
) {
  const existing = coalesceKey ? actionNotifications.get(coalesceKey) : null;
  if (
    existing?.notification.isConnected &&
    !existing.notification.classList.contains("is-hiding")
  ) {
    existing.notification.classList.remove("hemat", "waspada", "boros");
    existing.notification.classList.add(level);
    existing.notification.setAttribute(
      "role",
      level === "boros" ? "alert" : "status",
    );
    existing.notification.style.setProperty(
      "--notification-duration",
      `${durationMs / 1000}s`,
    );
    existing.dot.style.background = getSafetyNotificationColor(level);
    existing.title.textContent = title;
    existing.message.textContent = message;
    window.clearTimeout(existing.removeTimer);
    existing.notification.classList.add("is-refreshing");
    void existing.notification.offsetWidth;
    existing.notification.classList.remove("is-refreshing");
    existing.removeTimer = window.setTimeout(existing.dismiss, durationMs);
    return;
  }

  const notification = document.createElement("div");
  notification.className = `status-notification ${level}`;
  notification.setAttribute("role", level === "boros" ? "alert" : "status");
  notification.setAttribute("aria-atomic", "true");
  notification.style.setProperty(
    "--notification-duration",
    `${durationMs / 1000}s`,
  );

  const dot = document.createElement("span");
  dot.className = "status-notification-dot";
  dot.style.background = getSafetyNotificationColor(level);
  const body = document.createElement("div");
  body.className = "status-notification-body";
  const titleElement = document.createElement("div");
  titleElement.className = "status-notification-title";
  titleElement.textContent = title;
  const messageElement = document.createElement("div");
  messageElement.className = "status-notification-message";
  messageElement.textContent = message;
  body.append(titleElement, messageElement);

  const closeButton = document.createElement("button");
  closeButton.className = "status-notification-close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", t().closeNotification);
  closeButton.textContent = "×";
  notification.append(dot, body, closeButton);

  let dismissed = false;
  const entry = {
    notification,
    dot,
    title: titleElement,
    message: messageElement,
    removeTimer: null,
  };
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    window.clearTimeout(entry.removeTimer);
    if (coalesceKey && actionNotifications.get(coalesceKey) === entry) {
      actionNotifications.delete(coalesceKey);
    }
    notification.classList.add("is-hiding");
    window.setTimeout(() => notification.remove(), 250);
  };

  entry.dismiss = dismiss;
  closeButton.addEventListener("click", dismiss, { once: true });
  ensureNotificationHost().appendChild(notification);
  if (coalesceKey) actionNotifications.set(coalesceKey, entry);
  entry.removeTimer = window.setTimeout(dismiss, durationMs);
}

const SHOWN_ANOMALY_STORAGE_KEY = "sems-shown-anomaly-ids";
const shownAnomalyIds = new Set(
  (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SHOWN_ANOMALY_STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.map(Number).filter(Number.isInteger) : [];
    } catch {
      return [];
    }
  })(),
);

function rememberShownAnomaly(id) {
  shownAnomalyIds.add(Number(id));
  try {
    localStorage.setItem(
      SHOWN_ANOMALY_STORAGE_KEY,
      JSON.stringify(Array.from(shownAnomalyIds).slice(-100)),
    );
  } catch {
    // Notifikasi tetap berjalan jika storage browser tidak tersedia.
  }
}
async function checkAnomalyAlerts(relays) {
  const results = await Promise.all(
    relays.map(async (relay) => {
      const id = Number(relay.load_id || relay.id);
      try {
        const response = await fetchJSON(
          `${API_BASE_URL}/api/loads/${id}/anomaly-logs`,
        );
        return { id, anomaly: response.data || null };
      } catch {
        return { id, anomaly: null };
      }
    }),
  );
  results.forEach(({ id, anomaly }) => {
    const card = document.querySelector(
      `[data-relay-card][data-relay-id="${id}"]`,
    );
    if (card) card.classList.toggle("has-anomaly-alert", Boolean(anomaly));
    if (!anomaly || shownAnomalyIds.has(anomaly.id)) return;
    rememberShownAnomaly(anomaly.id);
    showAnomalyNotification(anomaly, relayNameById(id));
  });
}

function relayNameById(id) {
  return LOAD_LABELS[id] || `Lampu ${id}`;
}

function showAnomalyNotification(anomaly, name) {
  showActionNotification(
    "waspada",
    t().anomalyAlertTitle,
    t().anomalyAlertMessage(name),
    12000,
    `anomaly-${anomaly.id}`,
  );
}

function showSettingsSavedNotification() {
  showActionNotification(
    "hemat",
    t().settingsSaved,
    t().settingsSavedMessage,
    6000,
    "settings-saved",
  );
}

function getSafetyNotificationColor(level) {
  if (level === "hemat") return "var(--safe)";
  if (level === "waspada") return "var(--warn)";
  return "var(--danger)";
}

function showStatusNotification(safety, options = {}) {
  const host = ensureNotificationHost();

  if (activeStatusNotification) {
    const previousNotification = activeStatusNotification;
    clearTimeout(activeStatusTimer);
    if (activeStatusCountdown) clearInterval(activeStatusCountdown);
    previousNotification.classList.add("is-hiding");
    setTimeout(() => {
      previousNotification.remove();
      if (activeStatusNotification === previousNotification) {
        activeStatusNotification = null;
      }
    }, 220);
  }

  const id = `status-notification-${Date.now()}-${(notificationSeq += 1)}`;
  const notification = document.createElement("div");
  notification.className = `status-notification ${safety.level}${options.compact ? " is-compact" : ""}`;
  notification.dataset.notificationId = id;
  const durationMs = options.durationMs || 10000;
  notification.style.setProperty(
    "--notification-duration",
    `${durationMs / 1000}s`,
  );
  notification.innerHTML = `
    <span class="status-notification-dot"></span>
    <div class="status-notification-body">
      <div class="status-notification-title">${safety.label}</div>
      <div class="status-notification-message">${safety.message}</div>
    </div>
    <span class="status-notification-timer">${Math.ceil(durationMs / 1000)}s</span>
    <button class="status-notification-close" type="button" aria-label="${t().closeNotification}">×</button>
  `;

  const dot = notification.querySelector(".status-notification-dot");
  if (dot) {
    dot.style.background = getSafetyNotificationColor(safety.level);
    dot.style.boxShadow = `0 0 0 3px ${safety.level === "hemat" ? "rgba(52, 211, 153, 0.16)" : safety.level === "waspada" ? "rgba(255, 176, 32, 0.16)" : "rgba(255, 92, 92, 0.16)"}`;
  }

  const timerLabel = notification.querySelector(".status-notification-timer");
  let startedAt = Date.now();
  let countdownId = null;

  const updateTimer = () => {
    const remaining = Math.max(0, durationMs - (Date.now() - startedAt));
    if (timerLabel) {
      const secondsLeft = Math.max(1, Math.ceil(remaining / 1000));
      timerLabel.textContent = `${secondsLeft}s`;
    }
  };

  const dismiss = () => {
    if (countdownId) clearInterval(countdownId);
    notification.classList.add("is-hiding");
    setTimeout(() => notification.remove(), 200);
    if (activeStatusNotification === notification) {
      activeStatusNotification = null;
      activeStatusTimer = null;
      activeStatusCountdown = null;
    }
  };

  notification
    .querySelector(".status-notification-close")
    ?.addEventListener("click", dismiss);
  host.appendChild(notification);

  activeStatusNotification = notification;
  countdownId = setInterval(updateTimer, 200);
  activeStatusCountdown = countdownId;
  activeStatusTimer = window.setTimeout(dismiss, durationMs);
}

function showDailyProgressNotification(totalCost, settings) {
  if (settings.dangerLimit <= 0) return;
  const ratio = Number(totalCost) / settings.dangerLimit;
  const stage = ratio >= 1 ? 100 : ratio >= 0.8 ? 80 : ratio >= 0.5 ? 50 : 0;
  if (!stage) return;

  const key = `sems-daily-progress-${localDateString(new Date())}`;
  let seen = {};
  try {
    seen = JSON.parse(localStorage.getItem(key) || "{}");
  } catch (error) {
    seen = {};
  }
  if (seen[stage]) return;

  seen[stage] = true;
  if (stage >= 80) seen[50] = true;
  if (stage >= 100) seen[80] = true;
  localStorage.setItem(key, JSON.stringify(seen));

  const stages = {
    50: { level: "hemat", message: t().dailyProgressHalf },
    80: { level: "waspada", message: t().dailyProgressNear },
    100: { level: "boros", message: t().dailyProgressExceeded },
  };
  showStatusNotification(
    { ...stages[stage], label: t().dailyProgressTitle },
    { durationMs: 6000, compact: true },
  );
}
