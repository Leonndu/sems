const monthlyEnergyCache = new Map();

async function fetchMonthlyEnergyRows(year, month) {
  const key = `${year}-${String(month).padStart(2, "0")}`;
  const cached = monthlyEnergyCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = fetchJSON(`${MONTHLY_API}?month=${month}&year=${year}`).then(
    ({ data = [] }) => data,
  );
  monthlyEnergyCache.set(key, { expiresAt: Date.now() + 60000, promise });
  return promise;
}

async function fetchEnergyRowsForRange(
  startDate,
  endDate,
  includePriorMonth = false,
) {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  if (includePriorMonth) cursor.setMonth(cursor.getMonth() - 1);
  const endMonth = new Date(end.getFullYear(), end.getMonth(), 1);
  const months = [];

  while (cursor <= endMonth) {
    months.push(
      fetchMonthlyEnergyRows(cursor.getFullYear(), cursor.getMonth() + 1),
    );
    cursor.setMonth(cursor.getMonth() + 1);
  }

  const rows = (await Promise.all(months)).flat();
  return rows.filter((row) => String(row.day || "").slice(0, 10) <= endDate);
}

function summarizeDailyEnergy(rows) {
  const byLoad = new Map();
  const observedDays = new Set();
  rows.forEach((row) => {
    const day = String(row.day || "").slice(0, 10);
    const loadId = Number(row.load_id);
    const energy = Number(row.energy_kwh) || 0;
    if (!day || !loadId) return;
    if (energy > 0) observedDays.add(day);
    if (!byLoad.has(loadId)) byLoad.set(loadId, []);
    byLoad.get(loadId).push({ day, energy });
  });

  const dailyUsage = new Map();
  byLoad.forEach((readings) => {
    readings.sort((a, b) => a.day.localeCompare(b.day));
    // Jika belum ada pembacaan pembanding, anggap meter mulai dari 0.
    // Ini penting setelah PZEM di-reset atau saat data baru mulai masuk.
    let previousEnergy = 0;
    readings.forEach(({ day, energy }) => {
      if (energy <= 0) return;
      const delta = energy >= previousEnergy ? energy - previousEnergy : energy;
      dailyUsage.set(day, (dailyUsage.get(day) || 0) + delta);
      previousEnergy = energy;
    });
  });

  return { dailyUsage, observedDays };
}

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function loadMonthlyTargetProgress() {
  const panel = document.getElementById("monthlyTargetPanel");
  if (!panel) return;
  const settings = readCostSettings();
  if (settings.monthlyTarget <= 0) {
    panel.hidden = true;
    return;
  }

  const now = new Date();
  const today = localDateString(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const previousMonthStartDate = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1,
  );
  const previousMonthStart = localDateString(previousMonthStartDate);
  const rows = await fetchEnergyRowsForRange(previousMonthStart, today);
  const { dailyUsage, observedDays } = summarizeDailyEnergy(rows);
  const hasCurrentMonthReadings = [...observedDays].some(
    (day) => day >= monthStart && day <= today,
  );
  if (!hasCurrentMonthReadings) {
    panel.hidden = true;
    return;
  }

  let monthKwh = 0;
  dailyUsage.forEach((kwh, day) => {
    if (day >= monthStart && day <= today) monthKwh += kwh;
  });
  const spent = kwhToRupiah(monthKwh, settings);
  const percent = (spent / settings.monthlyTarget) * 100;
  const fill = document.getElementById("monthlyTargetBar");
  const track = document.getElementById("monthlyTargetTrack");
  const usage = document.getElementById("monthlyTargetUsage");
  const estimate = document.getElementById("monthlyTargetEstimate");
  const elapsedDays = now.getDate();
  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
  ).getDate();
  const estimatedMonthEnd = (spent / elapsedDays) * daysInMonth;
  const state = percent > 100 ? "over" : percent >= 80 ? "near" : "safe";

  const wasHidden = panel.hidden;
  panel.hidden = false;
  panel.setAttribute(
    "aria-label",
    currentLang === "en"
      ? "Automatic detail for close readings"
      : "Detail otomatis untuk pembacaan berdekatan",
  );
  if (usage) {
    usage.textContent = t().monthlyTargetUsage(
      Math.round(percent),
      formatRupiah(spent),
      formatRupiah(settings.monthlyTarget),
    );
  }
  if (fill) {
    fill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    fill.dataset.state = state;
  }
  if (track) {
    track.setAttribute(
      "aria-valuenow",
      String(Math.min(100, Math.max(0, Math.round(percent)))),
    );
    track.setAttribute("aria-valuetext", `${Math.round(percent)}%`);
  }
  if (estimate) {
    estimate.textContent = t().monthlyTargetEstimate(
      formatRupiah(estimatedMonthEnd),
    );
  }
}

function recordDailyRelayRuntime(relays, now = new Date()) {
  const date = localDateString(now);
  const storageKey = `sems-relay-runtime-${date}`;
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  let runtime = {};
  try {
    runtime = JSON.parse(localStorage.getItem(storageKey) || "{}");
  } catch (error) {
    runtime = {};
  }

  const toTimestamp = (value) => {
    if (!value) return null;
    const timestamp = new Date(value).getTime();
    return Number.isNaN(timestamp) ? null : timestamp;
  };
  const clippedSeconds = (start, end) => {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
    return Math.max(
      0,
      Math.floor(
        (Math.min(end, now.getTime()) - Math.max(start, todayStart)) / 1000,
      ),
    );
  };

  const hoursByLoad = new Map();
  const elapsedTodaySeconds = Math.max(
    0,
    Math.floor((now.getTime() - todayStart) / 1000),
  );
  let changed = false;
  relays.forEach((relay) => {
    const loadId = Number(relay.load_id || relay.id);
    const isOn = Number(relay.relay_status) === 1;
    const startAt = toTimestamp(relay.last_on_at || relay.effective_last_on_at);
    const offAt = toTimestamp(relay.last_off_at);
    let entry = runtime[String(loadId)];

    if (!entry) {
      changed = true;
      entry = {
        completedSeconds: 0,
        status: isOn ? 1 : 0,
        sessionStart: null,
        lastOnAt: startAt,
        lastOffAt: offAt,
      };
      if (isOn) {
        entry.sessionStart = startAt || now.getTime();
      } else if (startAt && offAt) {
        entry.completedSeconds = clippedSeconds(startAt, offAt);
      }
    } else if (entry.status === 1 && !isOn) {
      entry.completedSeconds += clippedSeconds(
        entry.sessionStart,
        offAt || now.getTime(),
      );
      entry.sessionStart = null;
      changed = true;
    } else if (entry.status === 0 && isOn) {
      entry.sessionStart = startAt || now.getTime();
      changed = true;
    } else if (
      entry.status === 1 &&
      isOn &&
      startAt &&
      entry.lastOnAt &&
      startAt !== entry.lastOnAt
    ) {
      entry.completedSeconds += clippedSeconds(entry.sessionStart, startAt);
      entry.sessionStart = startAt;
      changed = true;
    } else if (
      entry.status === 0 &&
      !isOn &&
      startAt &&
      offAt &&
      (startAt !== entry.lastOnAt || offAt !== entry.lastOffAt)
    ) {
      entry.completedSeconds += clippedSeconds(startAt, offAt);
      changed = true;
    }

    if (
      entry.status !== (isOn ? 1 : 0) ||
      (startAt && entry.lastOnAt !== startAt) ||
      (offAt && entry.lastOffAt !== offAt)
    ) {
      changed = true;
    }
    entry.status = isOn ? 1 : 0;
    entry.lastOnAt = startAt || entry.lastOnAt;
    entry.lastOffAt = offAt || entry.lastOffAt;
    // Repair old/duplicated local runtime entries: one lamp cannot accumulate
    // more runtime today than the time elapsed since local midnight.
    const rawCompletedSeconds = Number(entry.completedSeconds) || 0;
    entry.completedSeconds = Math.min(
      elapsedTodaySeconds,
      Math.max(0, rawCompletedSeconds),
    );
    if (entry.completedSeconds !== rawCompletedSeconds) changed = true;
    const openSeconds = isOn
      ? clippedSeconds(entry.sessionStart, now.getTime())
      : 0;
    runtime[String(loadId)] = entry;
    const totalTodaySeconds = Math.min(
      elapsedTodaySeconds,
      entry.completedSeconds + openSeconds,
    );
    hoursByLoad.set(loadId, totalTodaySeconds / 3600);
  });

  if (changed) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(runtime));
    } catch (error) {
      // Recommendations still work for the current page session if storage is unavailable.
    }
  }
  return hoursByLoad;
}

async function renderDailyRecommendation(relays, runtimeHours = new Map()) {
  const recommendation = document.getElementById("dailyRecommendation");
  if (!recommendation) return;
  if (!relays.length) {
    recommendation.hidden = true;
    return;
  }
  const now = new Date();
  const today = localDateString(now);
  const previousMonthStart = localDateString(
    new Date(now.getFullYear(), now.getMonth() - 1, 1),
  );
  const rows = await fetchEnergyRowsForRange(previousMonthStart, today);
  const { observedDays } = summarizeDailyEnergy(rows);
  const hasPriorDay = [...observedDays].some((day) => day < today);
  if (!hasPriorDay) {
    recommendation.hidden = true;
    return;
  }

  const candidates = relays
    .map((relay) => {
      const loadId = Number(relay.load_id || relay.id);
      const hours = runtimeHours.get(loadId) || 0;
      const power = Number(relay.power) || 0;
      return { relay, hours, power };
    })
    .filter(({ hours, power }) => hours > 2 && power > 0);
  if (!candidates.length) {
    recommendation.hidden = true;
    return;
  }

  const { relay, hours, power } = candidates.sort(
    (a, b) => b.hours - a.hours,
  )[0];
  const saving = kwhToRupiah((power / 1000) * 2 * 30, readCostSettings());
  const id = Number(relay.load_id || relay.id);
  const name = LOAD_LABELS[id] || relay.name || t().unnamed;
  const savingText = formatRupiah(saving);
  recommendation.innerHTML = `
    <span class="recommendation-copy">${t().dailyRecommendation(name, Math.floor(hours), savingText)}</span>
    <button class="recommendation-detail-btn" type="button" aria-expanded="false">${t().recommendationWhy}</button>
    <span class="recommendation-detail-copy" hidden>${t().dailyRecommendationDetail(formatDisplayPower(power), savingText)}</span>
  `;
  const detailButton = recommendation.querySelector(
    ".recommendation-detail-btn",
  );
  const detailCopy = recommendation.querySelector(
    ".recommendation-detail-copy",
  );
  detailButton?.addEventListener("click", () => {
    const isOpen = !detailCopy.hidden;
    detailCopy.hidden = isOpen;
    detailButton.setAttribute("aria-expanded", String(!isOpen));
    detailButton.textContent = isOpen
      ? t().recommendationWhy
      : t().recommendationHideReason;
  });
  recommendation.hidden = false;
}

function shiftLocalDate(date, days) {
  const shifted = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

function getIsoWeekId(date) {
  const utcDate = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const dayNumber = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNumber);
  const weekYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const week = Math.ceil(((utcDate - yearStart) / 86400000 + 1) / 7);
  return `${weekYear}-W${String(week).padStart(2, "0")}`;
}

function getDatesBetween(startDate, endDate) {
  const dates = [];
  for (
    let date = new Date(startDate);
    date <= endDate;
    date = shiftLocalDate(date, 1)
  ) {
    dates.push(localDateString(date));
  }
  return dates;
}

async function showWeeklySummaryIfAvailable() {
  if (!document.getElementById("panel-utama")) return;
  const now = new Date();
  if (now.getDay() !== 1) return;
  const weeklyKey = `sems-weekly-seen-${getIsoWeekId(now)}`;
  if (localStorage.getItem(weeklyKey)) return;

  const startOfCurrentWeek = shiftLocalDate(now, -((now.getDay() + 6) % 7));
  const lastWeekStart = shiftLocalDate(startOfCurrentWeek, -7);
  const lastWeekEnd = shiftLocalDate(startOfCurrentWeek, -1);
  const previousWeekStart = shiftLocalDate(startOfCurrentWeek, -14);
  const previousWeekEnd = shiftLocalDate(startOfCurrentWeek, -8);
  const startDate = localDateString(previousWeekStart);
  const endDate = localDateString(lastWeekEnd);
  const rows = await fetchEnergyRowsForRange(startDate, endDate, true);
  const { dailyUsage, observedDays } = summarizeDailyEnergy(rows);
  const lastWeekDates = getDatesBetween(lastWeekStart, lastWeekEnd);
  const previousWeekDates = getDatesBetween(previousWeekStart, previousWeekEnd);
  const hasCompleteWeeks = [...lastWeekDates, ...previousWeekDates].every(
    (day) => observedDays.has(day),
  );
  if (!hasCompleteWeeks) return;

  const sumWeek = (dates) =>
    dates.reduce((sum, day) => sum + (dailyUsage.get(day) || 0), 0);
  const lastWeekKwh = sumWeek(lastWeekDates);
  const previousWeekKwh = sumWeek(previousWeekDates);
  if (lastWeekKwh <= 0 || previousWeekKwh <= 0) return;

  const settings = readCostSettings();
  const percent = Math.round(
    Math.abs((lastWeekKwh - previousWeekKwh) / previousWeekKwh) * 100,
  );
  const comparison =
    Math.abs(percent) <= 1
      ? t().weeklySummaryNoChange
      : lastWeekKwh < previousWeekKwh
        ? t().weeklySummaryDown(percent)
        : t().weeklySummaryUp(percent);
  const evaluation =
    Math.abs(percent) <= 1
      ? t().weeklySummaryStable
      : lastWeekKwh < previousWeekKwh
        ? t().weeklyEvaluationDown
        : t().weeklyEvaluationUp;
  const dialog = document.createElement("dialog");
  dialog.className = "weekly-summary-dialog";
  dialog.setAttribute("aria-labelledby", "weeklySummaryTitle");
  dialog.innerHTML = `
    <section class="weekly-summary-content">
      <header class="weekly-summary-header">
        <h2 id="weeklySummaryTitle">${t().weeklySummaryTitle}</h2>
        <button class="settings-close" type="button" aria-label="${t().weeklyClose}">×</button>
      </header>
      <p>${t().weeklySummaryEnergy(formatDisplayKwh(lastWeekKwh))}</p>
      <p>${t().weeklySummaryCost(kwhToRupiah(lastWeekKwh, settings))}</p>
      <p class="weekly-summary-comparison">${comparison}</p>
      <p class="weekly-summary-evaluation">${evaluation}</p>
      <button class="bulk-btn weekly-summary-close" type="button">${t().weeklyClose}</button>
    </section>
  `;
  document.body.appendChild(dialog);
  const closeDialog = () => dialog.close();
  dialog
    .querySelector(".settings-close")
    ?.addEventListener("click", closeDialog);
  dialog
    .querySelector(".weekly-summary-close")
    ?.addEventListener("click", closeDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeDialog();
  });

  try {
    localStorage.setItem(weeklyKey, "true");
  } catch (error) {
    // The summary remains usable when browser storage is unavailable.
  }
  dialog.showModal();
}

function scheduleWeeklySummary() {
  const welcomeDialog = document.getElementById("welcomeDialog");
  if (welcomeDialog?.open) {
    welcomeDialog.addEventListener(
      "close",
      () => showWeeklySummaryIfAvailable(),
      { once: true },
    );
    return;
  }
  showWeeklySummaryIfAvailable();
}

function updateLampComparisonStatuses() {
  document
    .querySelectorAll("[data-lamp-status-load]")
    .forEach((statusBadge) => {
      const relayId = Number(statusBadge.dataset.lampStatusLoad);
      const relayStatus = latestRelayStatusById.get(relayId);
      if (relayStatus === undefined) return;

      const isOn = relayStatus === 1;
      statusBadge.classList.toggle("is-on", isOn);
      statusBadge.classList.toggle("is-off", !isOn);
      statusBadge.textContent = isOn ? "● ON" : "● OFF";
    });
}

async function loadLampComparison() {
  const section = document.getElementById("lampComparisonSection");
  const bars = document.getElementById("lampComparisonBars");
  const tip = document.getElementById("lampComparisonTip");
  const similarity = document.getElementById("lampComparisonSimilarity");
  const totalSummary = document.getElementById("lampComparisonTotal");
  if (!section || !bars || !tip || !similarity || !totalSummary) return;

  try {
    const { data: rows = [] } = await fetchJSON(
      `${ENERGY_API}?resolution=hour`,
    );
    const totals = new Map();
    rows.forEach((row) => {
      const loadId = Number(row.load_id);
      const energy = Number(row.energy_kwh) || 0;
      if (!loadId) return;
      const current = totals.get(loadId) || {
        loadId,
        name: row.name || getLoadLabel(loadId),
        kwh: 0,
      };
      current.kwh += energy;
      totals.set(loadId, current);
    });

    dailyLampEnergyByLoad = new Map(
      [...totals].map(([loadId, item]) => [loadId, item.kwh]),
    );
    dailyLampEnergyReady = rows.length > 0;
    document.querySelectorAll("[data-daily-cost-load]").forEach((valueEl) => {
      const loadId = Number(valueEl.dataset.dailyCostLoad);
      const kwh = dailyLampEnergyByLoad.get(loadId);
      valueEl.textContent =
        dailyLampEnergyReady && kwh !== undefined
          ? formatRupiah(kwhToRupiah(kwh, readCostSettings()))
          : t().dailyCostWaiting;
      valueEl.classList.toggle(
        "is-estimated",
        !dailyLampEnergyReady || kwh === undefined,
      );
    });

    const ranked = [...totals.values()]
      .filter((item) => item.kwh > 0)
      .sort((a, b) => b.kwh - a.kwh)
      .slice(0, 5);
    const settings = readCostSettings();
    const totalKwh = [...totals.values()].reduce(
      (total, item) => total + item.kwh,
      0,
    );
    const formattedTotalKwh = new Intl.NumberFormat(t().locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(totalKwh);
    totalSummary.textContent = t().lampComparisonTotal(
      formattedTotalKwh,
      formatRupiah(kwhToRupiah(totalKwh, settings)),
    );
    if (!ranked.length) {
      section.hidden = false;
      bars.innerHTML = `<p class="lamp-comparison-empty">${t().lampComparisonEmpty}</p>`;
      tip.hidden = true;
      similarity.hidden = true;
      return;
    }

    const maxKwh = ranked[0].kwh;
    const minKwh = ranked[ranked.length - 1].kwh;
    const hasSimilarUsage = maxKwh === 0 || (maxKwh - minKwh) / maxKwh < 0.05;
    bars.innerHTML = ranked
      .map((item, index) => {
        const value = new Intl.NumberFormat(t().locale, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(item.kwh);
        const percent = (item.kwh / maxKwh) * 100;
        const rupiah = formatRupiah(kwhToRupiah(item.kwh, settings));
        const relayStatus = latestRelayStatusById.get(item.loadId);
        const isOn = relayStatus === 1;
        const relayCard = document.querySelector(
          `[data-relay-card][data-relay-id="${item.loadId}"]`,
        );
        const lastOnAt = relayCard?.dataset.lastOnAt;
        const lastOnTimestamp = lastOnAt ? new Date(lastOnAt).getTime() : NaN;
        const durationSeconds =
          isOn && Number.isFinite(lastOnTimestamp)
            ? Math.max(0, Math.floor((Date.now() - lastOnTimestamp) / 1000))
            : Number(relayCard?.dataset.lastDuration) || 0;
        const hours = new Intl.NumberFormat(t().locale, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }).format(durationSeconds / 3600);
        const tooltip = t().lampComparisonTooltip(value, rupiah, hours);
        const rankClass =
          index === 0 ? "rank-1" : index <= 2 ? "rank-2-3" : "rank-4-5";
        return `
          <div class="lamp-comparison-row ${rankClass}" title="${tooltip}">
            <div class="lamp-comparison-label">
              <span class="lamp-comparison-name">${item.name}</span>
              <span class="lamp-comparison-status ${relayStatus === undefined ? "is-unknown" : isOn ? "is-on" : "is-off"}" data-lamp-status-load="${item.loadId}">${relayStatus === undefined ? "● —" : isOn ? "● ON" : "● OFF"}</span>
            </div>
            <div class="lamp-comparison-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}" aria-label="${item.name}: ${value} kWh">
              <span style="--bar-width: ${percent}%; --bar-delay: ${Math.min(index, 4) * 0.1}s"></span>
            </div>
            <div class="lamp-comparison-values">
              <strong class="lamp-comparison-value">${value} kWh</strong>
              <span class="lamp-comparison-rupiah">${rupiah}</span>
            </div>
          </div>
        `;
      })
      .join("");

    similarity.textContent = t().lampComparisonSimilar;
    similarity.hidden = !hasSimilarUsage;
    tip.innerHTML = `
      <span class="lamp-comparison-tip-icon" aria-hidden="true">💡</span>
      <span class="lamp-comparison-tip-content">
        <span>${t().lampComparisonTip(ranked[0].name)}</span>
        ${hasSimilarUsage ? `<span>${t().lampComparisonSimilarTip}</span>` : ""}
      </span>`;
    tip.hidden = false;
    section.hidden = false;
    updateLampComparisonStatuses();
    requestAnimationFrame(() => {
      bars.querySelectorAll(".lamp-comparison-track").forEach((track) => {
        track.classList.add("is-animated");
      });
    });
  } catch (error) {
    section.hidden = false;
    bars.innerHTML = `<p class="lamp-comparison-empty">${t().lampComparisonLoadError}</p>`;
    tip.hidden = true;
    similarity.hidden = true;
    totalSummary.textContent = "";
  }
}
