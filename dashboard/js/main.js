function tickClock() {
  const clock = document.getElementById("clock");
  if (clock) clock.textContent = new Date().toLocaleTimeString(t().locale);

  document.querySelectorAll("[data-relay-card]").forEach((card) => {
    const isOn = Number(card.getAttribute("data-relay-status")) === 1;
    const lastOnAt = card.getAttribute("data-last-on-at");
    const lastDuration = Number(card.getAttribute("data-last-duration")) || 0;

    const liveTimer = card.querySelector("[data-live-timer]");
    if (liveTimer) {
      const lastOnAt = card.getAttribute("data-last-on-at");
      const timerRunning = card.getAttribute("data-timer-running") === "1";
      if (isOn && timerRunning && lastOnAt) {
        const seconds = Math.max(
          0,
          Math.floor((Date.now() - new Date(lastOnAt).getTime()) / 1000),
        );
        liveTimer.textContent = formatDuration(seconds); // hanya timer
        updateDurationProgress(
          card.querySelector("[data-duration-progress]"),
          seconds,
        );
      } else if (!isOn) {
        liveTimer.textContent = formatDuration(lastDuration);
      } else {
        updateDurationProgress(
          card.querySelector("[data-duration-progress]"),
          lastDuration,
        );
      }
    }

    const lastDurationEl = card.querySelector(".relay-last-duration");
    if (lastDurationEl && !isOn) {
      lastDurationEl.textContent = formatDuration(lastDuration);
    }

    const lastClockEl = card.querySelector(".relay-last-clock");
    if (lastClockEl && !isOn) {
      lastClockEl.textContent = formatClock(
        card.getAttribute("data-last-off-at"),
      );
    }
  });
}

function refreshAll() {
  loadRelays();
  loadTotalToday();
  loadMonthlyTargetProgress();
  loadLampComparison();
  loadPowerTrend();
  loadEnergyTrend();
  loadEnergyChart();
  loadMonthlyChart();
  loadVoltageChart();
  loadVoltageMonthlyChart();
  loadConnectionStatus();
}

document.addEventListener("DOMContentLoaded", () => {
  window.addEventListener("storage", (event) => {
    if (event.key === COST_SETTINGS_KEY) loadLampComparison();
  });

  // Defensive reset: never start with a stuck scroll-lock from a previous
  // navigation/resize state.
  document.body.classList.remove("nav-open");
  document.getElementById("mobileNavBackdrop")?.remove();

  const refreshBtn = document.getElementById("refreshBtn");
  const pzemResetBtn = document.getElementById("pzemResetBtn");
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  const now = new Date();

  const navItems = [...document.querySelectorAll(".sidebar-link")];
  const navSections = navItems
    .map((item) => item.getAttribute("href"))
    .filter((href) => href && href.startsWith("#"))
    .map((href) => document.querySelector(href))
    .filter(Boolean);
  initSidebar(navItems);

  if (navSections.length > 0) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries.filter((entry) => entry.isIntersecting);
        if (visibleEntries.length === 0) return;

        const activeSection = visibleEntries.sort(
          (a, b) => b.intersectionRatio - a.intersectionRatio,
        )[0].target;
        navItems.forEach((item) => {
          const isActive = item.getAttribute("href") === `#${activeSection.id}`;
          item.classList.toggle("active", isActive);
        });
      },
      {
        threshold: [0.2, 0.35, 0.6],
        rootMargin: "-8% 0px -40% 0px",
      },
    );

    navSections.forEach((section) => navObserver.observe(section));
  }

  document.documentElement.lang = currentLang;
  applyTheme();
  installGuideDialogs();
  applyStaticTranslations();
  scheduleWeeklySummary();
  bindCostSettingsForm();
  if (new URLSearchParams(window.location.search).get("openSettings") === "1") {
    const settingsDialog = document.getElementById("settingsDialog");
    if (settingsDialog && !settingsDialog.open) {
      settingsDialog.showModal();
      document
        .getElementById("tariffPlanSelect")
        ?.focus({ preventScroll: true });
    }
    window.history.replaceState({}, "", window.location.pathname);
  }
  clearLegacyRelayScheduleStorage();
  installRelayScheduleDialog();

  if (refreshBtn) {
    refreshBtn.addEventListener("click", refreshAll);
  }

  pzemResetBtn?.addEventListener("click", () => requestPzemReset(pzemResetBtn));

  document.querySelectorAll("[data-bulk-mode]").forEach((button) => {
    button.addEventListener("click", async () => {
      const mode = button.getAttribute("data-bulk-mode");
      await applyBulkRelayMode(mode);
    });
  });

  document
    .getElementById("langId")
    ?.addEventListener("click", () => setLanguage("id"));
  document
    .getElementById("langEn")
    ?.addEventListener("click", () => setLanguage("en"));
  document
    .getElementById("themeDark")
    ?.addEventListener("click", () => setTheme("dark"));
  document
    .getElementById("themeLight")
    ?.addEventListener("click", () => setTheme("light"));

  if (yearSelect) {
    for (let y = now.getFullYear() - 2; y <= now.getFullYear() + 2; y += 1) {
      const option = document.createElement("option");
      option.value = String(y);
      option.textContent = String(y);
      if (y === now.getFullYear()) option.selected = true;
      yearSelect.appendChild(option);
    }
  }

  if (monthSelect) {
    monthSelect.value = String(now.getMonth() + 1);
    monthSelect.addEventListener("change", loadMonthlyChart);
    monthSelect.addEventListener("change", loadVoltageMonthlyChart);
  }

  if (yearSelect) {
    yearSelect.addEventListener("change", loadMonthlyChart);
    yearSelect.addEventListener("change", loadVoltageMonthlyChart);
  }

  requireInitialSettings().then((ready) => {
    if (ready) refreshAll();
  });
  tickClock();

  setInterval(loadRelays, 5000);
  setInterval(loadPowerTrend, 5000);
  setInterval(loadEnergyTrend, 60000);
  setInterval(loadEnergyChart, 15000);
  setInterval(loadMonthlyChart, 30000);
  setInterval(loadLampComparison, 60000);
  setInterval(loadVoltageChart, 15000);
  setInterval(loadVoltageMonthlyChart, 30000);
  setInterval(loadTotalToday, 5000);
  setInterval(loadMonthlyTargetProgress, 60000);
  setInterval(loadConnectionStatus, 5000);
  setInterval(tickClock, 1000);
});
