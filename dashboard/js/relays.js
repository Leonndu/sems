function createRelayDisplayState(relay) {
  const readingAt = relay.reading_created_at
    ? new Date(relay.reading_created_at).getTime()
    : null;
  // Gunakan data_status dari server agar konsisten dengan total daya di beranda.
  // Pengecekan usia client-side dihapus karena menyebabkan kartu lampu
  // menampilkan 0 lebih awal (~5 detik) dibanding total daya yang masih
  // menggunakan klasifikasi server.
  const isFresh = relay.data_status === "online" && readingAt !== null;

  const currentReading = {
    voltage: Number(relay.voltage) || 0,
    current: Number(relay.current) || 0,
    power: Number(relay.power) || 0,
    energy: Number(relay.energy) || 0,
    frequency: Number(relay.frequency) || 0,
    power_factor: Number(relay.power_factor) || 0,
    reading_created_at: relay.reading_created_at || "",
  };
  const displayData = isFresh
    ? currentReading
    : {
        voltage: 0,
        current: 0,
        power: 0,
        energy: 0,
        frequency: 0,
        power_factor: 0,
        reading_created_at: "",
      };

  return {
    ...relay,
    display_voltage: displayData.voltage,
    display_current: displayData.current,
    display_power: displayData.power,
    display_energy: displayData.energy,
    display_frequency: displayData.frequency,
    display_power_factor: displayData.power_factor,
    display_reading_created_at: displayData.reading_created_at,
    isWaiting: !isFresh,
    isHoldActive: false,
    sensor_stale: Boolean(readingAt && !isFresh),
    frozen_timer_sec: null,
    timer_running:
      Number(relay.relay_status) === 1 && Boolean(relay.last_on_at),
  };
}

/* ===================== Bulb indicator ===================== */

function bulbIcon(isOn) {
  return `
    <div class="bulb ${isOn ? "on" : ""}" aria-hidden="true">
      <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <path class="bulb-glass" d="M12 3a6.5 6.5 0 0 0-3.7 11.84c.55.39.7 1 .7 1.56v.6h6v-.6c0-.56.15-1.17.7-1.56A6.5 6.5 0 0 0 12 3Z"/>
        <path class="bulb-filament" d="M10.2 12.4 12 10l1.8 2.4-1 1v1.6h-1.6v-1.6l-1-1Z"/>
        <rect class="bulb-base" x="9.5" y="18" width="5" height="1.4" rx="0.4"/>
        <rect class="bulb-base" x="9.8" y="19.7" width="4.4" height="1.4" rx="0.4"/>
      </svg>
    </div>
  `;
}

function getRelaySessionSeconds(r) {
  const isOn = Number(r.relay_status) === 1;
  const lastOnAt = r.last_on_at || r.effective_last_on_at || "";
  if (!isOn || !lastOnAt) return 0;
  return Math.max(
    0,
    Math.floor((Date.now() - new Date(lastOnAt).getTime()) / 1000),
  );
}

// Biaya sesi = energi TERUKUR PZEM sejak relay dinyalakan (dari backend),
// sumber sama dengan Total Biaya -> selaras & tidak turun ke 0.
function getRelaySessionCost(relay) {
  return kwhToRupiah(Number(relay.session_energy_kwh) || 0);
}

const relaySchedulesCache = new Map();
let relaySchedulesCacheUpdatedAt = 0;
let relaySchedulesRequest = null;

async function loadRelayScheduleCache(force = false) {
  if (!force && Date.now() - relaySchedulesCacheUpdatedAt < 30000) return;
  if (relaySchedulesRequest) return relaySchedulesRequest;

  relaySchedulesRequest = fetchJSON(SCHEDULES_API)
    .then((response) => {
      const schedules = Array.isArray(response)
        ? response
        : response.data || [];
      relaySchedulesCache.clear();
      schedules.forEach((schedule) => {
        relaySchedulesCache.set(Number(schedule.load_id), {
          load_id: Number(schedule.load_id),
          enabled: Boolean(schedule.enabled),
          action: schedule.action === "on" ? "on" : "off",
          time: schedule.time || "22:00",
        });
      });
      relaySchedulesCacheUpdatedAt = Date.now();
    })
    .finally(() => {
      relaySchedulesRequest = null;
    });
  return relaySchedulesRequest;
}

function getRelaySchedule(loadId) {
  return (
    relaySchedulesCache.get(Number(loadId)) || {
      load_id: Number(loadId),
      enabled: false,
      time: "22:00",
    }
  );
}

function clearLegacyRelayScheduleStorage() {
  try {
    localStorage.removeItem("sems-relay-schedules");
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith("sems-schedule-fired-")) localStorage.removeItem(key);
    }
  } catch (error) {
    // Browser storage is only used here to clean up schedules from the old version.
  }
}

function updateScheduleActionLabels(action) {
  const timeLabel = document
    .querySelector("#relayScheduleTime")
    ?.closest(".settings-field")
    ?.querySelector("span");
  if (timeLabel)
    timeLabel.textContent =
      action === "on" ? t().scheduleTimeOn : t().scheduleTimeOff;
}

function installRelayScheduleDialog() {
  const relayGrid = document.getElementById("relayGrid");
  if (!relayGrid || document.getElementById("relayScheduleDialog")) return;

  const dialog = document.createElement("dialog");
  dialog.id = "relayScheduleDialog";
  dialog.className = "relay-schedule-dialog";
  dialog.setAttribute("aria-labelledby", "relayScheduleTitle");
  dialog.innerHTML = `
    <form id="relayScheduleForm" class="relay-schedule-form">
      <header class="relay-schedule-header">
        <h2 id="relayScheduleTitle"></h2>
        <button id="relayScheduleClose" class="settings-close" type="button" aria-label="${t().scheduleClose}">×</button>
      </header>
      <label class="relay-schedule-enabled">
        <input id="relayScheduleActive" type="checkbox" />
        <span>${t().scheduleActive}</span>
      </label>
      <label class="relay-schedule-enabled">
        <input id="relayScheduleEnabled" type="checkbox" />
        <span data-i18n="scheduleEnabled">${t().scheduleEnabled}</span>
      </label>
      <label class="settings-field schedule-action-field" for="relayScheduleAction">
        <span>${t().scheduleActionLabel}</span>
        <select id="relayScheduleAction" class="settings-select">
          <option value="off">${t().scheduleOff}</option>
          <option value="on">${t().scheduleOn}</option>
        </select>
        <small class="schedule-field-help">${t().scheduleActionHelp}</small>
      </label>
      <label class="settings-field" for="relayScheduleDate">
        <span data-i18n="scheduleOneTimeDate">${t().scheduleOneTimeDate}</span>
        <input id="relayScheduleDate" type="date" />
      </label>
      <label class="settings-field" for="relayScheduleTime">
        <span data-i18n="scheduleTime">${t().scheduleTime}</span>
        <input id="relayScheduleTime" type="time" value="22:00" />
      </label>
      <p class="relay-schedule-note" data-i18n="scheduleBrowserNote">${t().scheduleBrowserNote}</p>
      <div class="relay-schedule-actions">
        <button id="relayScheduleCancel" class="bulk-btn" type="button" data-i18n="scheduleCancel">${t().scheduleCancel}</button>
        <button class="bulk-btn" type="submit" data-i18n="scheduleSave">${t().scheduleSave}</button>
      </div>
    </form>
  `;
  document.body.appendChild(dialog);

  let activeLoadId = null;
  relayGrid.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-schedule-open]");
    if (!button) return;
    activeLoadId = Number(button.getAttribute("data-schedule-open"));
    button.disabled = true;
    try {
      const response = await fetchJSON(`${SCHEDULES_API}/${activeLoadId}`);
      const schedule = response.data || response;
      relaySchedulesCache.set(activeLoadId, {
        load_id: activeLoadId,
        enabled: Boolean(schedule.enabled),
        action: schedule.action || "off",
        repeat_daily: Boolean(schedule.repeat_daily),
        run_date: schedule.run_date || null,
        time: schedule.time || "22:00",
      });
      const name = LOAD_LABELS[activeLoadId] || t().unnamed;
      document.getElementById("relayScheduleTitle").textContent =
        currentLang === "en"
          ? `Light schedule · ${name}`
          : `Jadwal lampu · ${name}`;
      document.getElementById("relayScheduleActive").checked = Boolean(
        schedule.enabled,
      );
      document.getElementById("relayScheduleEnabled").checked = Boolean(
        schedule.repeat_daily,
      );
      document.getElementById("relayScheduleAction").value =
        schedule.action || "off";
      updateScheduleActionLabels(schedule.action || "off");
      document.getElementById("relayScheduleDate").value = schedule.run_date
        ? String(schedule.run_date).slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      document.getElementById("relayScheduleTime").value =
        schedule.time || "22:00";
      dialog.showModal();
    } catch (error) {
      const statusInfo = document.getElementById("statusInfo");
      if (statusInfo) statusInfo.textContent = t().failedControl(error.message);
      const name = LOAD_LABELS[activeLoadId] || t().unnamed;
      showActionNotification(
        "boros",
        t().actionFailureTitle,
        t().scheduleLoadFailure(name),
      );
    } finally {
      button.disabled = false;
    }
  });

  document
    .getElementById("relayScheduleAction")
    .addEventListener("change", (event) => {
      updateScheduleActionLabels(event.target.value);
    });

  document
    .getElementById("relayScheduleClose")
    .addEventListener("click", () => dialog.close());
  document
    .getElementById("relayScheduleCancel")
    .addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  document
    .getElementById("relayScheduleForm")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!activeLoadId) return;
      const schedule = {
        load_id: activeLoadId,
        enabled: document.getElementById("relayScheduleActive").checked,
        action: document.getElementById("relayScheduleAction").value,
        repeat_daily: document.getElementById("relayScheduleEnabled").checked,
        run_date: document.getElementById("relayScheduleDate").value || null,
        time: document.getElementById("relayScheduleTime").value || "22:00",
      };
      const saveButton = document.querySelector(
        "#relayScheduleForm button[type='submit']",
      );
      if (saveButton) saveButton.disabled = true;
      const name = LOAD_LABELS[activeLoadId] || t().unnamed;
      try {
        const response = await fetchJSON(`${SCHEDULES_API}/${activeLoadId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            enabled: schedule.enabled,
            action: schedule.action,
            repeat_daily: schedule.repeat_daily,
            run_date: schedule.run_date,
            time: schedule.time,
          }),
        });
        if (!response.success)
          throw new Error(response.message || "Gagal menyimpan jadwal");
        clearLegacyRelayScheduleStorage();
        relaySchedulesCache.set(activeLoadId, schedule);
        relaySchedulesCacheUpdatedAt = Date.now();
        dialog.close();
        await loadRelays();
        showActionNotification(
          "hemat",
          t().actionSuccessTitle,
          t().scheduleSaveSuccess(name, schedule),
        );
      } catch (error) {
        const statusInfo = document.getElementById("statusInfo");
        if (statusInfo)
          statusInfo.textContent = t().failedControl(error.message);
        showActionNotification(
          "boros",
          t().actionFailureTitle,
          t().scheduleSaveFailure(name),
        );
      } finally {
        if (saveButton) saveButton.disabled = false;
      }
    });
}

function dataQualityLabel(status) {
  const labels =
    currentLang === "en"
      ? {
          online: "UP TO DATE",
          offline: "DEVICE OFFLINE",
          stale: "SENSOR NOT RESPONDING",
          unavailable: "LOADING DATA...",
          invalid: "CHECK SENSOR",
        }
      : {
          online: "TERBARU",
          offline: "PERANGKAT TIDAK TERHUBUNG",
          stale: "SENSOR TIDAK MERESPONS",
          unavailable: "MEMUAT DATA...",
          invalid: "PERIKSA SENSOR",
        };
  return labels[status] || labels.unavailable;
}

function formatSensorTime(value, locale) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const time = date
    .toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
    .replace(/\./g, ":");
  const dateText = date.toLocaleDateString(locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  return `${time} · ${dateText}`;
}

function buildRelayDetailSection(r, relayId, quality, updatedAt) {
  const dict = t();
  const isOn = Number(r.relay_status) === 1;
  const isWaiting = Boolean(r.isWaiting);
  const currentPower = Number(r.display_power) || 0;
  const durationSeconds = isOn
    ? getRelaySessionSeconds(r)
    : Number(r.last_on_duration_sec) || 0;
  const voltage = Number(r.display_voltage) || 0;
  const current = Number(r.display_current) || 0;
  const pf = Number(r.display_power_factor) || 0;
  const dailyKwh = dailyLampEnergyByLoad.get(Number(relayId));
  const dailyCost =
    dailyLampEnergyReady && dailyKwh !== undefined
      ? formatRupiah(kwhToRupiah(dailyKwh, readCostSettings()))
      : dict.dailyCostWaiting;
  const durationLabel = isOn ? dict.onDurationLabel : dict.lastDurationLabel;
  const dailyCostHtml = `<span class="daily-cost-value${dailyLampEnergyReady && dailyKwh !== undefined ? "" : " is-estimated"}" data-daily-cost-load="${relayId}">${dailyCost}</span>`;
  const durationHtml = `<span data-live-timer>${formatDuration(durationSeconds)}</span>`;
  const durationProgressHtml = isOn
    ? `<div class="relay-duration-progress is-${durationProgressLevel(durationSeconds)}" data-duration-progress role="progressbar" aria-label="${dict.onDurationLabel}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round((durationSeconds / 86400) * 100))}"><span class="relay-duration-progress-fill" style="width: ${Math.min(100, (durationSeconds / 86400) * 100)}%"></span></div>`
    : "";

  const qualityClass = [
    "online",
    "offline",
    "stale",
    "unavailable",
    "invalid",
  ].includes(String(r.data_status).toLowerCase())
    ? String(r.data_status).toLowerCase()
    : "unavailable";
  const rows = [
    { label: dict.detail.voltage, value: `${voltage.toFixed(1)} ${dict.volt || "Volt"}` },
    { label: dict.detail.current, value: `${current.toFixed(3)} ${dict.ampere || "Ampere"}` },
    {
      label: dict.detail.pf,
      value: `${(pf * 100).toFixed(0)}%`,
      help:
        currentLang === "en"
          ? "Shows how effectively electricity is being used."
          : "Seberapa efisien energi yang diserap perangkat dari sumber listrik (dari sensor).",
      info: true,
    },
    {
      label: dict.sessionCostLabel,
      value: formatRupiah(getRelaySessionCost(r)),
    },
    {
      label: dict.waitingSensorLabel,
      html: isWaiting
        ? `<span class="sensor-loading"><span class="loading-spinner" aria-hidden="true"></span><span>${dict.waitingSensorValue}</span></span>`
        : isOn
          ? currentLang === "en"
            ? "Live"
            : "Aktif"
          : dict.off,
    },
    {
      label: currentLang === "en" ? "Sensor status" : "Status sensor",
      value: quality,
      html:
        qualityClass === "stale"
          ? `<span class="sensor-status-warning"><span aria-hidden="true">⚠️</span> ${quality}</span>`
          : null,
    },
    {
      label: currentLang === "en" ? "Updated" : "Diperbarui",
      value: updatedAt,
      wrap: true,
    },
  ];

  return `
    <section class="relay-highlight" aria-label="${currentLang === "en" ? "Key readings" : "Ringkasan pemakaian"}">
      <div class="relay-highlight-item">
        <span class="relay-highlight-label">${dict.dailyCostLabel}</span>
        <strong>${dailyCostHtml}</strong>
      </div>
      <div class="relay-highlight-item">
        <span class="relay-highlight-label">${dict.currentPowerLabel}</span>
        <strong>${formatDisplayPower(currentPower)} <span class="relay-value-unit">${dict.watt || "Watt"}</span></strong>
      </div>
      <div class="relay-highlight-item">
        <span class="relay-highlight-label">${durationLabel}</span>
        <strong>${durationHtml}</strong>
        ${durationProgressHtml}
      </div>
    </section>
    <details class="relay-details">
      <summary class="relay-details-toggle">
        <span class="relay-show-label">${dict.showDetail}</span>
        <span class="relay-hide-label">${dict.hideDetail}</span>
      </summary>
      <ul class="detail-list" id="relay-detail-${relayId}">
        ${rows
          .map(
            (row) => `
              <li>
                <span class="detail-label">${row.label}${row.info ? `<span class="detail-info" tabindex="0" aria-label="${row.help}" title="${row.help}">i</span>` : ""}${row.help && !row.info ? `<small class="detail-help">${row.help}</small>` : ""}</span>
                <span class="detail-value${row.wrap ? " detail-value-wrap" : ""}${row.html ? " detail-value-rich" : ""}${row.label === (currentLang === "en" ? "Sensor status" : "Status sensor") ? ` quality-${qualityClass}` : ""}">${row.html || row.value}</span>
              </li>`,
          )
          .join("")}
      </ul>
    </details>
  `;
}

function registerRelayChangeMarkers(relays) {
  const current = new Map();
  let changed = false;

  relays.forEach((relay) => {
    const id = Number(relay.id || relay.load_id);
    const status = Number(relay.relay_status) === 1 ? 1 : 0;
    current.set(id, status);

    if (lastRelaySnapshot.has(id) && lastRelaySnapshot.get(id) !== status) {
      changed = true;
    }
  });

  lastRelaySnapshot = current;
  if (changed) refreshTrendCharts();
}

let pendingAnomalyMessage = null;

function anomalyGuardHelpText(baseline, threshold) {
  if (currentLang === "en") {
    if (!Number.isFinite(baseline))
      return "Needs at least 20 readings from the last 7 days before protection can work.";
    return `Automatically turns off the device if power rises more than ${threshold}% above its usual level (about ${formatDisplayPower(baseline * (1 + threshold / 100))} W).`;
  }
  if (!Number.isFinite(baseline))
    return "Proteksi perlu minimal 20 data dalam 7 hari terakhir sebelum bisa bekerja.";
  const limit = baseline * (1 + threshold / 100);
  return `Perangkat otomatis dimatikan jika dayanya naik lebih dari ${threshold}% dari pemakaian biasanya (sekitar ${formatDisplayPower(limit)} W).`;
}

function confirmAnomalyProtection(nextState) {
  const modal = document.getElementById("anomalyProtectionModal");
  const title = document.getElementById("anomalyProtectionTitle");
  const message = document.getElementById("anomalyProtectionMessage");
  const confirmButton = document.getElementById("confirmAnomalyProtection");
  const cancelButton = document.getElementById("cancelAnomalyProtection");
  const closeButton = document.getElementById("closeAnomalyProtectionModal");
  const eyebrow = document.getElementById("anomalyProtectionEyebrow");
  if (
    !modal ||
    !title ||
    !message ||
    !confirmButton ||
    !cancelButton ||
    !closeButton
  )
    return Promise.resolve(false);

  const strings =
    currentLang === "en"
      ? {
          eyebrow: "Protection confirmation",
          title: nextState
            ? "Enable Smart Protection?"
            : "Turn off Smart Protection?",
          message: nextState
            ? "The system will compare this device’s power use with its usual pattern and can switch it off if it detects an unusual spike. It needs at least 20 readings from the last 7 days to learn the pattern."
            : "Automatic protection will stop monitoring this device for unusual power spikes.",
          confirm: nextState ? "Enable protection" : "Turn off protection",
          cancel: "Cancel",
          close: "Close confirmation",
        }
      : {
          eyebrow: "Konfirmasi perlindungan",
          title: nextState
            ? "Aktifkan Perlindungan Cerdas?"
            : "Matikan Perlindungan Cerdas?",
          message: nextState
            ? "Sistem akan mempelajari pemakaian listrik perangkat ini. Jika dayanya melonjak tidak wajar, sistem bisa mematikannya otomatis. Perlindungan mulai bekerja setelah tersedia minimal 20 data dalam 7 hari."
            : "Sistem tidak lagi memantau lonjakan daya pada perangkat ini dan tidak akan mematikannya otomatis.",
          confirm: nextState ? "Aktifkan perlindungan" : "Matikan perlindungan",
          cancel: "Batal",
          close: "Tutup konfirmasi",
        };

  eyebrow.textContent = strings.eyebrow;
  title.textContent = strings.title;
  message.textContent = strings.message;
  confirmButton.textContent = strings.confirm;
  cancelButton.textContent = strings.cancel;
  closeButton.setAttribute("aria-label", strings.close);
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  confirmButton.focus();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (confirmed) => {
      if (settled) return;
      settled = true;
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      confirmButton.removeEventListener("click", onConfirm);
      cancelButton.removeEventListener("click", onCancel);
      closeButton.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      document.removeEventListener("keydown", onKeydown);
      resolve(confirmed);
    };
    const onConfirm = () => finish(true);
    const onCancel = () => finish(false);
    const onBackdrop = (event) => {
      if (event.target === modal) onCancel();
    };
    const onKeydown = (event) => {
      if (event.key === "Escape") onCancel();
    };
    confirmButton.addEventListener("click", onConfirm);
    cancelButton.addEventListener("click", onCancel);
    closeButton.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
    document.addEventListener("keydown", onKeydown);
  });
}

async function saveAnomalyProtection(loadId, enabled, threshold) {
  await fetchJSON(`${API_BASE_URL}/api/loads/${loadId}/anomaly-protection`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      anomaly_protection: enabled,
      anomaly_threshold_pct: threshold,
    }),
  });
}

function bindAnomalyGuardControls() {
  document.querySelectorAll(".anomaly-guard-panel").forEach((panel) => {
    const toggle = panel.querySelector("[data-anomaly-toggle]");
    const input = panel.querySelector("[data-anomaly-threshold]");
    const meta = panel.querySelector(".anomaly-guard-meta");
    const baselineText = meta?.querySelector("span");
    const rawBaseline =
      panel.closest("[data-relay-card]")?.dataset.anomalyBaseline || "";
    const baseline = rawBaseline === "" ? null : Number(rawBaseline);
    const threshold = Number(input?.value || 30);
    const label = panel.querySelector(".anomaly-guard-toggle span");
    if (label)
      label.textContent =
        currentLang === "en" ? "Smart Protection" : "Perlindungan Cerdas";
    if (toggle) {
      toggle.title =
        currentLang === "en"
          ? "Use this for devices that normally use a lot of power, such as an AC or refrigerator. It will still turn off the device if an unusual power spike is detected."
          : "Aktifkan jika perangkat memang memakai daya tinggi seperti AC atau kulkas. Sistem tetap mematikannya jika terjadi lonjakan daya yang tidak wajar.";
      toggle.dataset.wasEnabled = String(toggle.checked);
    }
    if (baselineText)
      baselineText.textContent = Number.isFinite(baseline)
        ? currentLang === "en"
          ? `✅ Normal pattern: ${baseline.toFixed(1)} watts`
          : `✅ Pola normal: ${baseline.toFixed(1)} watt`
        : currentLang === "en"
          ? "⏳ Protection needs at least 20 readings from the last 7 days."
          : "⏳ Proteksi perlu minimal 20 data dalam 7 hari terakhir.";
    const metaLabel = meta?.querySelector("label");
    if (metaLabel && input)
      metaLabel.firstChild.textContent =
        currentLang === "en" ? "Spike tolerance " : "Toleransi lonjakan ";
    if (input && !panel.querySelector(".anomaly-guard-help")) {
      const presetLabels =
        currentLang === "en"
          ? ["Strict 15%", "Normal 30%", "Loose 50%"]
          : ["Ketat 15%", "Normal 30%", "Longgar 50%"];
      const intro =
        currentLang === "en"
          ? "Compares power use with the device’s usual level and turns it off if an unusual spike occurs."
          : "Membandingkan daya dengan pemakaian biasanya dan mematikan perangkat jika terjadi lonjakan tidak wajar.";
      (
        panel.querySelector(".anomaly-guard-details") || panel
      ).insertAdjacentHTML(
        "beforeend",
        `<small class="anomaly-guard-help">${anomalyGuardHelpText(baseline, threshold)}</small><div class="anomaly-guard-presets"><button type="button" data-anomaly-preset="15" data-load-id="${input.dataset.loadId}">${presetLabels[0]}</button><button type="button" data-anomaly-preset="30" data-load-id="${input.dataset.loadId}">${presetLabels[1]}</button><button type="button" data-anomaly-preset="50" data-load-id="${input.dataset.loadId}">${presetLabels[2]}</button></div><small class="anomaly-guard-message">${pendingAnomalyMessage || intro}</small>`,
      );
      pendingAnomalyMessage = null;
    }
    const badge = panel.querySelector(".anomaly-guard-badge");
    if (badge) {
      badge.textContent = Number.isFinite(baseline)
        ? currentLang === "en"
          ? `🛡️ Active · Normal pattern ${baseline.toFixed(1)} W`
          : `🛡️ Aktif · Pola normal ${baseline.toFixed(1)} W`
        : currentLang === "en"
          ? "⏳ Active · Learning pattern"
          : "⏳ Aktif · Sedang belajar";
      badge.classList.toggle("is-learning", !Number.isFinite(baseline));
    }
  });
  document.querySelectorAll("[data-anomaly-toggle]").forEach((toggle) => {
    toggle.addEventListener("change", async () => {
      const loadId = toggle.dataset.loadId;
      const threshold = document.querySelector(
        `[data-anomaly-threshold][data-load-id="${loadId}"]`,
      );
      const nextState = toggle.checked;
      if (!(await confirmAnomalyProtection(nextState))) {
        toggle.checked = !nextState;
        return;
      }
      try {
        const wasEnabled = toggle.dataset.wasEnabled === "true";
        await saveAnomalyProtection(
          loadId,
          nextState,
          Number(threshold?.value || 30),
        );
        toggle.dataset.wasEnabled = String(nextState);
        if (toggle.checked && !wasEnabled)
          pendingAnomalyMessage =
            currentLang === "en"
              ? "Smart protection is enabled. The system will learn this device’s normal pattern for the next 7 days before it starts working."
              : "Perlindungan cerdas diaktifkan. Sistem akan mempelajari pola normal perangkat ini selama 7 hari ke depan sebelum mulai bekerja.";
        const message = toggle
          .closest(".anomaly-guard-panel")
          ?.querySelector(".anomaly-guard-message");
        if (message)
          message.textContent = nextState
            ? currentLang === "en"
              ? "Automatic protection is enabled."
              : "Perlindungan otomatis aktif."
            : currentLang === "en"
              ? "Automatic protection is off."
              : "Perlindungan otomatis nonaktif.";
        const relayName = relayNameById(loadId);
        const protectionTitle = nextState
          ? currentLang === "en"
            ? "Smart protection enabled"
            : "Perlindungan Cerdas aktif"
          : currentLang === "en"
            ? "Smart protection disabled"
            : "Perlindungan Cerdas nonaktif";
        const protectionMessage = nextState
          ? currentLang === "en"
            ? `${relayName} is protected. The system is learning its normal power use before automatic protection starts.`
            : `${relayName} sekarang dilindungi. Sistem sedang mempelajari pemakaian dayanya sebelum proteksi otomatis mulai bekerja.`
          : currentLang === "en"
            ? `Automatic protection for ${relayName} has been turned off.`
            : `Proteksi otomatis untuk ${relayName} sudah dimatikan.`;
        const noticeKey = `anomaly-protection-${loadId}`;
        showActionNotification(
          nextState ? "hemat" : "waspada",
          protectionTitle,
          protectionMessage,
          8500,
          noticeKey,
        );
        actionNotifications
          .get(noticeKey)
          ?.notification.classList.add("anomaly-protection-notice");
      } catch (error) {
        toggle.checked = !toggle.checked;
        const message = toggle
          .closest(".anomaly-guard-panel")
          ?.querySelector(".anomaly-guard-message");
        if (message)
          message.textContent = `Belum tersimpan. Coba lagi: ${error.message}`;
        showActionNotification(
          "boros",
          currentLang === "en"
            ? "Protection was not saved"
            : "Perlindungan belum tersimpan",
          currentLang === "en"
            ? `Please try again. ${error.message}`
            : `Coba lagi. ${error.message}`,
          9000,
          `anomaly-protection-error-${loadId}`,
        );
      }
    });
  });
  document.querySelectorAll("[data-anomaly-threshold]").forEach((input) => {
    input.addEventListener("change", async () => {
      const toggle = document.querySelector(
        `[data-anomaly-toggle][data-load-id="${input.dataset.loadId}"]`,
      );
      if (!toggle?.checked) return;
      saveAnomalyProtection(
        input.dataset.loadId,
        true,
        Number(input.value || 30),
      )
        .then(() => {
          input.setCustomValidity("");
          const help = input
            .closest(".anomaly-guard-panel")
            ?.querySelector(".anomaly-guard-help");
          if (help) {
            const baseline = Number(
              input.closest("[data-relay-card]")?.dataset.anomalyBaseline,
            );
            help.textContent = anomalyGuardHelpText(
              Number.isFinite(baseline) ? baseline : null,
              Number(input.value || 30),
            );
          }
        })
        .catch((error) => {
          input.setCustomValidity(t().anomalySaveFailure(error.message));
          input.reportValidity();
        });
    });
  });
  document.querySelectorAll("[data-anomaly-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      const loadId = button.dataset.loadId;
      const input = document.querySelector(
        `[data-anomaly-threshold][data-load-id="${loadId}"]`,
      );
      if (!input) return;
      input.value = button.dataset.anomalyPreset;
      input.dispatchEvent(new Event("change"));
    });
  });
}

async function loadRelays() {
  const dict = t();
  const relayGrid = document.getElementById("relayGrid");
  const statusInfo = document.getElementById("statusInfo");
  if (!relayGrid || !statusInfo) return;

  try {
    const { data: relays = [] } = await fetchJSON(LATEST_API);
    latestRelayStatusById = new Map(
      relays.map((relay) => [
        Number(relay.load_id || relay.id),
        Number(relay.relay_status) === 1 ? 1 : 0,
      ]),
    );
    updateLampComparisonStatuses();
    await loadRelayScheduleCache();

    if (relays.length === 0) {
      statusInfo.textContent = dict.noRelayData;
      statusInfo.classList.add("control-summary");
      relayGrid.innerHTML = "";
      return;
    }

    const activeRelayCount = relays.filter(
      (relay) => Number(relay.relay_status) === 1,
    ).length;
    const totalPower = relays.reduce(
      (total, relay) => total + (
        Number(relay.relay_status) === 1 && relay.data_status === "online"
          ? Number(relay.power) || 0
          : 0
      ),
      0,
    );
    statusInfo.classList.add("control-summary");
    statusInfo.classList.toggle("all-on", activeRelayCount === relays.length);
    statusInfo.classList.toggle(
      "partially-on",
      activeRelayCount > 0 && activeRelayCount < relays.length,
    );
    statusInfo.classList.toggle("all-off", activeRelayCount === 0);
    statusInfo.innerHTML = dict.controlSummary(
      activeRelayCount,
      relays.length,
      totalPower,
    );
    const dailyRuntimeHours = recordDailyRelayRuntime(relays);
    renderDailyRecommendation(relays, dailyRuntimeHours);

    // Urutan kartu harus stabil berdasarkan ID database. Jika diurutkan
    // berdasarkan energi sesi, posisi kartu berubah setelah seed/data masuk
    // dan tombol terlihat seperti mengendalikan lampu yang berbeda.
    const orderedRelays = [...relays].sort(
      (a, b) => Number(a.load_id || a.id) - Number(b.load_id || b.id),
    );
    const openProtectionPanels = new Set(
      [...relayGrid.querySelectorAll("[data-relay-card]")]
        .filter((card) => card.querySelector(".anomaly-guard-details")?.open)
        .map((card) => card.dataset.relayId),
    );
    const openRelayDetails = new Set(
      [...relayGrid.querySelectorAll("[data-relay-card]")]
        .filter((card) => card.querySelector(".relay-details")?.open)
        .map((card) => card.dataset.relayId),
    );
    relayGrid.innerHTML = orderedRelays
      .map((r) => {
        const displayRelay = createRelayDisplayState(r);
        const isOn = Number(r.relay_status) === 1;
        const anomalyProtectionEnabled =
          r.anomaly_protection === true || Number(r.anomaly_protection) === 1;
        const anomalyProtectionReady =
          r.anomaly_ready === true || Number(r.anomaly_ready) === 1;
        const relayId = Number(r.load_id || r.id);
        // Nama dan ID harus berasal dari database. LOAD_LABELS hanya fallback
        // untuk data lama yang tidak menyertakan nama, agar tombol tidak
        // mengendalikan lampu berbeda dari kartu yang terlihat.
        const displayName = r.name || LOAD_LABELS[relayId] || dict.unnamed;
        const power = Number(displayRelay.display_power) || 0;
        const lastDuration = Number(displayRelay.last_on_duration_sec) || 0;
        const schedule = getRelaySchedule(relayId);
        const quality = dataQualityLabel(
          displayRelay.sensor_stale ? "stale" : r.data_status,
        );
        const updatedAt = formatSensorTime(r.reading_created_at, dict.locale);
        const sensorIsStale = displayRelay.sensor_stale;

        return `
          <article
            class="card ${isOn ? "is-on" : "is-off"}${sensorIsStale ? " sensor-stale" : ""}"
            data-relay-card
            data-relay-status="${Number(r.relay_status)}"
            data-last-on-at="${displayRelay.last_on_at || displayRelay.effective_last_on_at || ""}"
            data-last-off-at="${displayRelay.last_off_at || ""}"
            data-last-duration="${Number(displayRelay.last_on_duration_sec) || 0}"
            data-live-reading="${Number(displayRelay.has_live_reading) === 1 ? "1" : "0"}"
            data-timer-running="${displayRelay.timer_running ? "1" : "0"}"
            data-frozen-timer="${Number(displayRelay.frozen_timer_sec) || 0}"
            
            data-session-power="${power}"
            data-anomaly-baseline="${r.baseline_watt ?? ""}"
data-relay-id="${relayId}"
          >
            <div class="card-top">
              ${bulbIcon(isOn)}
              <div class="card-title">
                <h3>${displayName}</h3>
                <span class="badge ${isOn ? "on" : "off"}">
                  <span class="led-dot"></span>${isOn ? dict.on : dict.off}
                </span>
              </div>
            </div>

            ${sensorIsStale ? `<div class="sensor-stale-badge">⚠️ ${quality}</div>` : ""}

            <div class="anomaly-guard-panel">
              <div class="anomaly-guard-main">
              <label class="anomaly-guard-toggle">
                <input type="checkbox" data-anomaly-toggle data-load-id="${relayId}" ${anomalyProtectionEnabled ? "checked" : ""} />
                <span>${dict.anomalyProtectionLabel}</span>
              </label>
              ${
                anomalyProtectionEnabled
                  ? anomalyProtectionReady
                    ? `<span class="anomaly-guard-badge">${dict.anomalyProtectionActive}</span>`
                    : `<span class="anomaly-guard-badge is-learning">${dict.anomalyProtectionLearning}</span>`
                  : ""
              }
              </div>
              <details class="anomaly-guard-details">
                <summary>${dict.viewProtectionSettings}</summary>
              <div class="anomaly-guard-meta">
                <span>${r.baseline_watt === null || r.baseline_watt === undefined ? dict.anomalyInsufficientData : dict.anomalyNormalUsage(Number(r.baseline_watt).toFixed(1))}</span>
                <label>${dict.anomalyThreshold} <input type="number" min="0" max="500" step="1" value="${Number(r.anomaly_threshold_pct ?? 30)}" data-anomaly-threshold data-load-id="${relayId}" />%</label>
              </div>
              </details>
            </div>

            ${buildRelayDetailSection(displayRelay, relayId, quality, updatedAt)}

            ${schedule.enabled ? `<p class="relay-schedule-info">${dict.scheduleInfo(schedule.time, schedule.action)}</p>` : ""}

            <div class="actions actions-with-schedule">
              <button class="btn ${isOn ? "on" : "off"}" onclick="toggleRelay(${r.load_id || r.id}, ${Number(r.relay_status)}, this)">
                ${isOn ? dict.turnOff : dict.turnOn}
              </button>
              <button class="btn schedule-btn" type="button" data-schedule-open="${relayId}">${dict.scheduleButton}</button>
            </div>
          </article>
        `;
      })
      .join("");

    relayGrid.querySelectorAll("[data-relay-card]").forEach((card) => {
      if (openRelayDetails.has(card.dataset.relayId)) {
        const details = card.querySelector(".relay-details");
        if (details) details.open = true;
      }
      if (openProtectionPanels.has(card.dataset.relayId)) {
        const details = card.querySelector(".anomaly-guard-details");
        if (details) details.open = true;
      }
      const protectionDetails = card.querySelector(".anomaly-guard-details");
      const protectionSummary = protectionDetails?.querySelector("summary");
      if (protectionDetails && protectionSummary) {
        const updateSummary = () => {
          protectionSummary.textContent = protectionDetails.open
            ? dict.hideProtectionSettings
            : dict.viewProtectionSettings;
        };
        protectionDetails.addEventListener("toggle", updateSummary);
        updateSummary();
      }
    });

    bindAnomalyGuardControls();
    checkAnomalyAlerts(relays).catch(() => {});

    registerRelayChangeMarkers(relays);
  } catch (error) {
    statusInfo.textContent = dict.failedLoad(error.message);
  }
}

async function setRelayStatus(id, status, buttonEl) {
  const dict = t();
  const name = LOAD_LABELS[id] || dict.unnamed;
  const isOn = Number(status) === 1;
  try {
    if (buttonEl) {
      buttonEl.disabled = true;
      buttonEl.textContent = dict.processing;
    }

    const response = await fetchJSON(CONTROL_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const responseStatus = response.relay_status ?? response.data?.relay_status;
    if (
      response.success === false ||
      response.data?.ok === false ||
      (responseStatus !== undefined &&
        Number(responseStatus) !== Number(status))
    ) {
      throw new Error(response.message || dict.controlDefaultError);
    }

    await loadRelays();
    showActionNotification(
      "hemat",
      dict.actionSuccessTitle,
      dict.relayActionSuccess(name, isOn),
      7000,
      "relay-actions",
    );
    return true;
  } catch (error) {
    const statusInfo = document.getElementById("statusInfo");
    if (statusInfo) statusInfo.textContent = dict.failedControl(error.message);
    showActionNotification(
      "boros",
      dict.actionFailureTitle,
      dict.relayActionFailure(name, isOn),
      7000,
      "relay-actions",
    );
    return false;
  } finally {
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.textContent = isOn ? dict.turnOn : dict.turnOff;
    }
  }
}

async function applyBulkRelayMode(mode) {
  const dict = t();
  const action = dict.bulkActionLabel(mode);
  try {
    const { data: relays = [] } = await fetchJSON(RELAY_ALL_API);
    const ids = relays.map((row) => row.id || row.load_id).filter(Boolean);

    if (ids.length === 0) {
      showActionNotification(
        "waspada",
        dict.actionFailureTitle,
        dict.bulkActionNoRelays,
        7000,
        "relay-actions",
      );
      return;
    }

    const response = await fetchJSON(BULK_CONTROL_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, ids }),
    });
    if (
      response.success === false ||
      response.data?.success === false ||
      response.error
    ) {
      throw new Error(
        response.message || response.error || dict.controlDefaultError,
      );
    }

    await refreshAll();
    showActionNotification(
      "hemat",
      dict.actionSuccessTitle,
      dict.bulkActionSuccess(
        action,
        response.updated ?? response.data?.updated ?? ids.length,
      ),
      7000,
      "relay-actions",
    );
    return response;
  } catch (error) {
    const statusInfo = document.getElementById("statusInfo");
    if (statusInfo) {
      statusInfo.textContent = dict.failedControl(error.message);
    }
    showActionNotification(
      "boros",
      dict.actionFailureTitle,
      dict.bulkActionFailure(action),
      7000,
      "relay-actions",
    );
  }
}

async function requestPzemReset(buttonEl) {
  const dict = t();
  const resetModal = document.getElementById("resetPzemModal");
  if (resetModal && !(await confirmPzemReset(resetModal))) return;
  try {
    if (buttonEl) {
      buttonEl.disabled = true;
      buttonEl.textContent = dict.resettingBtn;
    }

    await fetchJSON(PZEM_RESET_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset_request: 1 }),
    });

    localStorage.removeItem(COST_SETTINGS_KEY);
    localStorage.setItem(RESET_SETTINGS_REQUIRED_KEY, "true");
    showInitialSettingsGate();
    await refreshAll();
  } catch (error) {
    showActionNotification(
      "boros",
      dict.actionFailureTitle,
      dict.failedControl(error.message),
      9000,
      "pzem-reset-error",
    );
  } finally {
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.textContent = dict.resetPzemBtn;
    }
  }
}

function confirmPzemReset(modal) {
  return new Promise((resolve) => {
    const finish = (confirmed) => {
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      resolve(confirmed);
    };
    const confirmButton = modal.querySelector("#confirmResetPzemBtn");
    const cancelButton = modal.querySelector("#cancelResetPzemBtn");
    const closeButton = modal.querySelector("#closeResetPzemBtn");
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    confirmButton?.focus();
    confirmButton.onclick = () => finish(true);
    cancelButton.onclick = () => finish(false);
    closeButton.onclick = () => finish(false);
    modal.onclick = (event) => {
      if (event.target === modal) finish(false);
    };
  });
}

async function toggleRelay(loadId, currentStatus, buttonEl) {
  const nextStatus = Number(currentStatus) === 1 ? 0 : 1;
  await setRelayStatus(loadId, nextStatus, buttonEl);
}

window.toggleRelay = toggleRelay;

/* ===================== Navbar connection status ===================== */
/**
 * Checks /api/relay/all and sets the navbar badge:
 * - "Connected" if AT LEAST ONE relay has connection_status === "online"
 * - "Disconnected" if ALL relays are offline (or none are reported online)
 */
async function loadConnectionStatus() {
  const badge = document.getElementById("connStatusBadge");
  if (!badge) return;

  const dict = t();

  try {
    const { data: relays = [] } = await fetchJSON(RELAY_ALL_API);

    const anyOnline = relays.some(
      (r) => String(r.connection_status).toLowerCase() === "online",
    );

    badge.className = `led-badge ${anyOnline ? "safe" : "danger"}`;
    badge.innerHTML = `
      <span class="led-dot"></span>
      <span class="led-text">${anyOnline ? dict.connConnected : dict.connDisconnected}</span>
    `;
    badge.setAttribute(
      "title",
      relays
        .map((r) => `${r.name || dict.unnamed}: ${r.connection_status}`)
        .join(" · "),
    );
  } catch (error) {
    badge.className = "led-badge danger";
    badge.innerHTML = `
      <span class="led-dot"></span>
      <span class="led-text">${dict.connDisconnected}</span>
    `;
    console.error("Failed to load connection status:", error.message);
  }
}
