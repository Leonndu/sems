function t() {
  return TRANSLATIONS[currentLang];
}

function applyStaticTranslations() {
  const dict = t();
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) {
      el.innerHTML = dict[key];
    }
  });

  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    if (dict[key] !== undefined) {
      el.setAttribute("aria-label", dict[key]);
    }
  });

  document.querySelectorAll(".drawer-close, .sidebar-close").forEach((el) => {
    el.setAttribute("aria-label", dict.closeMenu);
  });

  const pzemResetBtn = document.getElementById("pzemResetBtn");
  if (pzemResetBtn && !pzemResetBtn.disabled) {
    pzemResetBtn.textContent = dict.resetPzemBtn;
  }

  renderCostSettingsForm();

  document
    .getElementById("langId")
    ?.classList.toggle("active", currentLang === "id");
  document
    .getElementById("langEn")
    ?.classList.toggle("active", currentLang === "en");

  const monthSelect = document.getElementById("monthSelect");
  if (monthSelect) {
    const prevValue = monthSelect.value;
    monthSelect.innerHTML = dict.months
      .map((name, idx) => `<option value="${idx + 1}">${name}</option>`)
      .join("");
    monthSelect.value = prevValue || String(new Date().getMonth() + 1);
  }

  document.querySelectorAll(".resolution-pill").forEach((resolutionLabel) => {
    resolutionLabel.textContent = resolutionLabel.classList.contains(
      "power-resolution-pill",
    )
      ? dict.powerResolutionLive
      : dict.resolutionHour;
  });
}

function setLanguage(lang) {
  if (!TRANSLATIONS[lang]) return;
  currentLang = lang;
  localStorage.setItem("sems-lang", lang);
  document.documentElement.lang = lang;
  applyStaticTranslations();
  refreshAll();
}

function applyTheme() {
  document.body.setAttribute("data-theme", currentTheme);
  CHART_TEXT = currentTheme === "light" ? "#5a6385" : "#a3acd0";
  CHART_GRID =
    currentTheme === "light"
      ? "rgba(90, 99, 133, 0.18)"
      : "rgba(139, 140, 255, 0.14)";
  CHART_ZERO_LINE =
    currentTheme === "light"
      ? "rgba(90, 99, 133, 0.34)"
      : "rgba(255,255,255,0.18)";
  document
    .getElementById("themeDark")
    ?.classList.toggle("active", currentTheme === "dark");
  document
    .getElementById("themeLight")
    ?.classList.toggle("active", currentTheme === "light");
}

function setTheme(theme) {
  if (theme !== "dark" && theme !== "light") return;
  currentTheme = theme;
  localStorage.setItem("sems-theme", theme);
  applyTheme();
  refreshAll();
}

function installGuideDialogs() {
  const topbarRight = document.querySelector(".app-topbar-actions");
  if (topbarRight && !document.getElementById("helpToggle")) {
    const helpToggle = document.createElement("button");
    helpToggle.id = "helpToggle";
    helpToggle.className = "icon-toggle help-toggle";
    helpToggle.type = "button";
    helpToggle.setAttribute("data-i18n-aria", "helpNavLabel");
    helpToggle.classList.add("navbar-icon-action");
    helpToggle.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.6 9a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.2-2.4 3.6" />
        <path d="M12 17h.01" />
      </svg>
    `;
    helpToggle.classList.add("app-icon-btn");
    topbarRight.insertBefore(
      helpToggle,
      document.getElementById("settingsToggle") || null,
    );
  }

  if (!document.getElementById("welcomeDialog")) {
    const welcomeDialog = document.createElement("dialog");
    welcomeDialog.id = "welcomeDialog";
    welcomeDialog.className = "welcome-dialog";
    welcomeDialog.setAttribute("aria-labelledby", "welcomeTitle");
    welcomeDialog.innerHTML = `
      <div class="welcome-content">
        <img class="welcome-logo" src="/img/Logo_SEMS-removebg-preview.png" alt="SEMS" />
        <p class="eyebrow">SEMS</p>
        <h1 id="welcomeTitle" class="welcome-title" data-i18n="welcomeTitle">Selamat datang di SEMS</h1>
        <p class="welcome-system-name" data-i18n="welcomeSystemName">Sistem Monitoring &amp; Kontrol Energi</p>
        <p class="welcome-tagline" data-i18n="welcomeTagline">Pantau dan kendalikan energi rumahmu dengan mudah</p>
        <button id="welcomeStart" class="bulk-btn welcome-start" type="button" data-i18n="welcomeStart">Mulai Gunakan</button>
      </div>
    `;
    document.body.appendChild(welcomeDialog);
  }

  if (!document.getElementById("guideDialog")) {
    const features = [
      {
        icon: '<path fill="currentColor" d="M3 13h7V3H3v10Zm11 8h7V3h-7v18ZM3 21h7v-4H3v4Z" />',
        title: "guidePanelTitle",
        description: "guidePanelDescription",
      },
      {
        icon: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6" />',
        title: "guideControlTitle",
        description: "guideControlDescription",
      },
      {
        icon: '<path d="M4 19V5m0 14h16M7 15l3-4 3 2 4-6" />',
        title: "guideMonitoringTitle",
        description: "guideMonitoringDescription",
      },
      {
        icon: '<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.5M4 4v4.5h4.5M12 8v4l2.8 1.8" />',
        title: "guideHistoryTitle",
        description: "guideHistoryDescription",
      },
      {
        icon: '<path d="M5 20V10m7 10V4m7 16v-7M3 20h18" />',
        title: "guideRecapTitle",
        description: "guideRecapDescription",
      },
      {
        icon: '<path d="M12.22 2h-.44a2 2 0 0 0-1.99 1.8l-.07.68a2 2 0 0 1-1 1.48l-.67.39a2 2 0 0 1-1.8.1l-.6-.25a2 2 0 0 0-2.6 1.06l-.22.4a2 2 0 0 0 .73 2.67l.55.35a2 2 0 0 1 .94 1.6v.78a2 2 0 0 1-.94 1.6l-.55.35a2 2 0 0 0-.73 2.67l.22.4a2 2 0 0 0 2.6 1.06l.6-.25a2 2 0 0 1 1.8.1l.67.39a2 2 0 0 1 1 1.48l.07.68a2 2 0 0 0 1.99 1.8h.44a2 2 0 0 0 1.99-1.8l.07-.68a2 2 0 0 1 1-1.48l.67-.39a2 2 0 0 1 1.8-.1l.6.25a2 2 0 0 0 2.6-1.06l.22-.4a2 2 0 0 0-.73-2.67l-.55-.35a2 2 0 0 1-.94-1.6v-.78a2 2 0 0 1 .94-1.6l.55-.35a2 2 0 0 0 .73-2.67l-.22-.4a2 2 0 0 0-2.6-1.06l-.6.25a2 2 0 0 1-1.8-.1l-.67-.39a2 2 0 0 1-1-1.48l-.07-.68A2 2 0 0 0 12.22 2Z"/><circle cx="12" cy="12" r="3"/>',
        title: "guideSettingsTitle",
        description: "guideSettingsDescription",
      },
      {
        icon: '<path d="M4 19V5m0 14h16M7 15l3-4 3 2 4-6"/><path d="M17 7h3v3"/>',
        title: "guideSavingTitle",
        description: "guideSavingDescription",
      },
      {
        icon: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
        title: "guideScheduleTitle",
        description: "guideScheduleDescription",
      },
      {
        icon: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
        title: "guideNotificationTitle",
        description: "guideNotificationDescription",
      },
    ];
    const guideDialog = document.createElement("dialog");
    guideDialog.id = "guideDialog";
    guideDialog.className = "guide-dialog";
    guideDialog.setAttribute("aria-labelledby", "guideTitle");
    guideDialog.innerHTML = `
      <div class="guide-content">
        <header class="guide-header">
          <div>
            <p class="eyebrow">SEMS</p>
            <h2 id="guideTitle" data-i18n="guideTitle">Panduan Penggunaan</h2>
            <p class="guide-subtitle" data-i18n="guideSubtitle">Ringkasan fitur dashboard SEMS</p>
          </div>
          <button id="guideClose" class="bulk-btn guide-close" type="button" data-i18n="guideClose">Tutup</button>
        </header>
        <div class="guide-grid">
          ${features
            .map(
              ({ icon, title, description }) => `
                <article class="guide-card">
                  <svg class="guide-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>
                  <h3 data-i18n="${title}"></h3>
                  <p data-i18n="${description}"></p>
                </article>
              `,
            )
            .join("")}
        </div>
      </div>
    `;
    document.body.appendChild(guideDialog);
  }

  const welcomeDialog = document.getElementById("welcomeDialog");
  const guideDialog = document.getElementById("guideDialog");
  document.getElementById("helpToggle")?.addEventListener("click", () => {
    if (!guideDialog.open) guideDialog.showModal();
  });
  document.getElementById("guideClose")?.addEventListener("click", () => {
    guideDialog.close();
  });
  guideDialog?.addEventListener("click", (event) => {
    if (event.target === guideDialog) guideDialog.close();
  });
  document.getElementById("welcomeStart")?.addEventListener("click", () => {
    try {
      localStorage.setItem("sems-welcome-seen", "true");
    } catch (error) {
      // Keep the welcome flow usable when browser storage is unavailable.
    }
    welcomeDialog.close();
  });

  try {
    if (
      localStorage.getItem("sems-welcome-seen") !== "true" &&
      localStorage.getItem(RESET_SETTINGS_REQUIRED_KEY) !== "true"
    ) {
      welcomeDialog.showModal();
    }
  } catch (error) {
    welcomeDialog.showModal();
  }
}


/* ---------- Sidebar navigation (desktop collapse + mobile drawer) ---------- */
function initSidebar(navItems = []) {
  const body = document.body;
  const sidebar = document.getElementById("sidebar");
  const toggle = document.querySelector(".sidebar-toggle");
  const closeBtn = document.querySelector(".sidebar-close");
  const backdrop = document.querySelector(".sidebar-backdrop");
  if (!sidebar || !toggle) return;

  const COLLAPSE_KEY = "sems-sidebar-collapsed";
  const isDesktop = () => window.matchMedia("(min-width: 1025px)").matches;

  const setDrawer = (open) => {
    body.classList.toggle("sidebar-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  };

  const setCollapsed = (collapsed) => {
    body.classList.toggle("sidebar-collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch (_) {}
  };

  try {
    if (localStorage.getItem(COLLAPSE_KEY) === "1" && isDesktop()) {
      body.classList.add("sidebar-collapsed");
    }
  } catch (_) {}
  toggle.setAttribute(
    "aria-expanded",
    String(isDesktop() ? !body.classList.contains("sidebar-collapsed") : false),
  );

  toggle.addEventListener("click", () => {
    if (isDesktop()) setCollapsed(!body.classList.contains("sidebar-collapsed"));
    else setDrawer(!body.classList.contains("sidebar-open"));
  });
  closeBtn?.addEventListener("click", () => setDrawer(false));
  backdrop?.addEventListener("click", () => setDrawer(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && body.classList.contains("sidebar-open")) {
      setDrawer(false);
      toggle.focus();
    }
  });
  navItems.forEach((item) =>
    item.addEventListener("click", () => {
      if (!isDesktop()) setDrawer(false);
    }),
  );
  window.addEventListener("resize", () => {
    if (isDesktop()) setDrawer(false);
  });
}
