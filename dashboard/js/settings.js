const DEFAULT_COST_SETTINGS = {
  tariffPlan: "1300",
  tariffPerKwh: 1444.7,
  warnLimit: 50000,
  dangerLimit: 100000,
  monthlyTarget: 0,
  notificationPhone: "",
  tariffUpdatedAt: "",
};

const COST_SETTINGS_KEY = "sems-cost-settings";
const RESET_SETTINGS_REQUIRED_KEY = "sems-reset-settings-required";
let initialSettingsRequired = false;
const TARIFF_PLANS = {
  "450_SUBSIDI": 415,
  "900_SUBSIDI": 605,
  "900_RTM": 1352,
  "1300": 1444.7,
  "2200": 1444.7,
  "3500_PLUS": 1699.53,
};

function readCostSettings() {
  try {
    const raw = localStorage.getItem(COST_SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const tariffPlan =
      parsed.tariffPlan && TARIFF_PLANS[parsed.tariffPlan]
        ? parsed.tariffPlan
        : DEFAULT_COST_SETTINGS.tariffPlan;
    return {
      tariffPlan,
      tariffPerKwh:
        TARIFF_PLANS[tariffPlan] || DEFAULT_COST_SETTINGS.tariffPerKwh,
      warnLimit: Number(parsed.warnLimit) || DEFAULT_COST_SETTINGS.warnLimit,
      dangerLimit:
        Number(parsed.dangerLimit) || DEFAULT_COST_SETTINGS.dangerLimit,
      monthlyTarget: Math.max(0, Number(parsed.monthlyTarget) || 0),
      notificationPhone:
        typeof parsed.notificationPhone === "string"
          ? parsed.notificationPhone
          : "",
      tariffUpdatedAt:
        typeof parsed.tariffUpdatedAt === "string"
          ? parsed.tariffUpdatedAt
          : DEFAULT_COST_SETTINGS.tariffUpdatedAt,
    };
  } catch (error) {
    return { ...DEFAULT_COST_SETTINGS };
  }
}

function saveCostSettings(settings) {
  localStorage.setItem(COST_SETTINGS_KEY, JSON.stringify(settings));
}

function setInitialSettingsGate(required) {
  initialSettingsRequired = required;
  if (!required) localStorage.removeItem(RESET_SETTINGS_REQUIRED_KEY);
  document.body.classList.toggle("initial-settings-required", required);
  const gate = document.getElementById("initialSettingsGate");
  if (gate) gate.hidden = !required;
}

function showInitialSettingsGate() {
  const welcomeDialog = document.getElementById("welcomeDialog");
  if (welcomeDialog?.open) welcomeDialog.close();

  let gate = document.getElementById("initialSettingsGate");
  if (!gate) {
    gate = document.createElement("section");
    gate.id = "initialSettingsGate";
    gate.className = "initial-settings-gate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.innerHTML = `
      <div class="initial-settings-card">
        <p class="eyebrow">PENGATURAN AWAL</p>
        <h2>Lengkapi pengaturan sebelum mulai</h2>
        <p>Isi <strong>tarif listrik, batas biaya, dan nomor WhatsApp</strong>. Informasi ini dipakai untuk menghitung biaya pemakaian dan mengirim peringatan.</p>
        <button id="initialSettingsButton" class="bulk-btn" type="button">Buka Pengaturan</button>
      </div>
    `;
    document.body.appendChild(gate);
    document
      .getElementById("initialSettingsButton")
      ?.addEventListener("click", () => {
        const dialog = document.getElementById("settingsDialog");
        if (!dialog) {
          window.location.href = "index.html?openSettings=1";
          return;
        }
        if (!dialog.open) dialog.showModal();
        document
          .getElementById("tariffPlanSelect")
          ?.focus({ preventScroll: true });
      });
  }
  setInitialSettingsGate(true);
}

async function requireInitialSettings() {
  if (localStorage.getItem(RESET_SETTINGS_REQUIRED_KEY) === "true") {
    showInitialSettingsGate();
    return false;
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/notification-settings`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload?.data) {
      setInitialSettingsGate(false);
      return true;
    }
  } catch (error) {
    console.warn(
      "Status pengaturan awal belum dapat diperiksa:",
      error.message,
    );
  }
  showInitialSettingsGate();
  return false;
}

function kwhToRupiah(kwh, settings = readCostSettings()) {
  return (Number(kwh) || 0) * settings.tariffPerKwh;
}

function formatRupiah(value, options = {}) {
  const maximumFractionDigits = options.maximumFractionDigits ?? 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(Number(value) || 0);
}

function formatRupiahMetric(value) {
  const parts = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).formatToParts(Number(value) || 0);
  const currency =
    parts.find((part) => part.type === "currency")?.value || "Rp";
  const amount = parts
    .filter((part) =>
      ["integer", "group", "decimal", "fraction"].includes(part.type),
    )
    .map((part) => part.value)
    .join("");
  return `<span class="relay-value-unit">${currency}</span><span class="relay-value-number">${amount}</span>`;
}

function formatDisplayPower(value) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Number(value) || 0,
  );
}

function formatDisplayKwh(value) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
    Number(value) || 0,
  );
}

function formatTariff(value) {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatSettingDate(value) {
  if (!value) return t().tariffNeverUpdated;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t().tariffNeverUpdated;
  return t().tariffUpdatedAt(
    date.toLocaleString(t().locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }),
  );
}

function formatTariffDate(value) {
  if (!value) return "-";
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value,
  );
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString(t().locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function getSafetyThresholdLabels(settings = readCostSettings()) {
  return {
    safe: `< ${formatRupiah(settings.warnLimit)}`,
    warn: `${formatRupiah(settings.warnLimit)} - ${formatRupiah(settings.dangerLimit)}`,
    danger: `> ${formatRupiah(settings.dangerLimit)}`,
  };
}

/* ===================== Data helpers ===================== */

function getSafetyLevel(totalCostRupiah) {
  const dict = t();
  const settings = readCostSettings();
  const value = Number(totalCostRupiah) || 0;

  if (value < settings.warnLimit) {
    return { level: "hemat", ...dict.safety.safe };
  }

  if (value < settings.dangerLimit) {
    return { level: "waspada", ...dict.safety.warn };
  }

  return { level: "boros", ...dict.safety.danger };
}

function formatWhatsAppDisplay(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  if (!digits) return "";
  if (!digits.startsWith("62")) digits = `62${digits}`;
  const national = digits.slice(2);
  const groups =
    national.length > 3
      ? [national.slice(0, 3), ...(national.slice(3).match(/.{1,4}/g) || [])]
      : [national];
  return `+62${groups.length ? ` ${groups[0]}${groups.length > 1 ? `-${groups.slice(1).join("-")}` : ""}` : ""}`;
}

function renderCostSettingsForm() {
  const settings = readCostSettings();
  const tariffPlanSelect = document.getElementById("tariffPlanSelect");
  const warnLimitInput = document.getElementById("warnLimitInput");
  const dangerLimitInput = document.getElementById("dangerLimitInput");
  const monthlyTargetInput = document.getElementById("monthlyTargetInput");
  const notificationPhoneInput = document.getElementById(
    "notificationPhoneInput",
  );
  const tariffUpdatedAt = document.getElementById("tariffUpdatedAt");
  const tariffDescription = document.getElementById("tariffDescription");
  const activeTariffSummary = document.getElementById("activeTariffSummary");

  if (tariffPlanSelect) tariffPlanSelect.value = settings.tariffPlan;
  if (activeTariffSummary) {
    const planValue = settings.tariffPlan.replace('_SUBSIDI', ' VA subsidi').replace('_RTM', ' VA RTM').replace('_PLUS', '+ VA').replace('1300', '1.300').replace('2200', '2.200').replace('450', '450');
    activeTariffSummary.textContent = `⚡ ${planValue} VA · Rp ${formatTariff(settings.tariffPerKwh)}/kWh`;
  }
  if (warnLimitInput) warnLimitInput.value = new Intl.NumberFormat("id-ID").format(settings.warnLimit);
  if (dangerLimitInput) dangerLimitInput.value = new Intl.NumberFormat("id-ID").format(settings.dangerLimit);
  if (monthlyTargetInput) {
    monthlyTargetInput.value =
      settings.monthlyTarget > 0
        ? new Intl.NumberFormat("id-ID").format(settings.monthlyTarget)
        : "";
  }
  if (notificationPhoneInput)
    notificationPhoneInput.value = formatWhatsAppDisplay(
      settings.notificationPhone || "",
    );
  if (tariffUpdatedAt) {
    tariffUpdatedAt.textContent = formatSettingDate(settings.tariffUpdatedAt);
  }
  if (tariffDescription) {
    tariffDescription.textContent = t().tariffDescription(
      formatTariff(settings.tariffPerKwh),
      formatTariffDate(settings.tariffUpdatedAt),
    );
  }
}

function bindCostSettingsForm() {
  const form = document.getElementById("settingsForm");
  const settingsDialog = document.getElementById("settingsDialog");
  if (!form || !settingsDialog) return;

  const monthlyTargetInput = document.getElementById("monthlyTargetInput");
  const phoneInput = document.getElementById("notificationPhoneInput");
  const phoneError = document.getElementById("notificationPhoneError");
  const formatAmount = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits ? new Intl.NumberFormat("id-ID").format(Number(digits)) : "";
  };
  monthlyTargetInput?.addEventListener("input", () => {
    const start = monthlyTargetInput.selectionStart;
    const before = monthlyTargetInput.value
      .slice(0, start)
      .replace(/\D/g, "").length;
    monthlyTargetInput.value = formatAmount(monthlyTargetInput.value);
    let position = 0;
    let digitsSeen = 0;
    while (position < monthlyTargetInput.value.length && digitsSeen < before) {
      if (/\d/.test(monthlyTargetInput.value[position])) digitsSeen += 1;
      position += 1;
    }
    monthlyTargetInput.setSelectionRange(position, position);
  });
  const currencyInputs = [
    document.getElementById("warnLimitInput"),
    document.getElementById("dangerLimitInput"),
  ];
  currencyInputs.forEach((input) => input?.addEventListener("input", () => {
    const start = input.selectionStart;
    const before = input.value.slice(0, start).replace(/\D/g, "").length;
    input.value = formatAmount(input.value);
    let position = 0;
    let digitsSeen = 0;
    while (position < input.value.length && digitsSeen < before) {
      if (/\d/.test(input.value[position])) digitsSeen += 1;
      position += 1;
    }
    input.setSelectionRange(position, position);
  }));
  phoneInput?.addEventListener("input", () => {
    const digits = phoneInput.value.replace(/\D/g, "");
    phoneInput.value = formatWhatsAppDisplay(digits);
    phoneInput.setCustomValidity("");
    if (phoneError) phoneError.hidden = true;
  });

  const settingsToggle = document.getElementById("settingsToggle");
  document.getElementById("resetOperationalDataBtn")?.addEventListener("click", async () => {
    const confirmed = window.confirm("Reset semua data pembacaan, energi, anomaly, dan jadwal? Daftar lampu serta pengaturan tetap dipertahankan.");
    if (!confirmed) return;
    const secondConfirmed = window.prompt('Ketik RESET untuk melanjutkan:');
    if (secondConfirmed !== "RESET") return;
    const response = await fetch(`${API_BASE_URL}/api/admin/reset-operational-data`, { method: "POST" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    localStorage.removeItem("sems-shown-anomaly-ids");
    localStorage.removeItem(COST_SETTINGS_KEY);
    localStorage.setItem(RESET_SETTINGS_REQUIRED_KEY, "true");
    window.alert("Data operasional berhasil direset.");
    window.location.reload();
  });
  const syncSettingsToggle = () => {
    const isOpen = settingsDialog.open;
    settingsToggle?.setAttribute("aria-expanded", String(isOpen));
    settingsToggle?.classList.toggle("active", isOpen);
  };

  settingsToggle?.addEventListener("click", () => {
    if (settingsDialog.open) {
      settingsDialog.close();
    } else {
      settingsDialog.showModal();
      form.scrollTop = 0;
      document
        .getElementById("tariffPlanSelect")
        ?.focus({ preventScroll: true });
      syncSettingsToggle();
    }
  });
  settingsDialog.addEventListener("close", syncSettingsToggle);
  settingsDialog.addEventListener("click", (event) => {
    if (event.target === settingsDialog) settingsDialog.close();
  });
  document.getElementById("settingsClose")?.addEventListener("click", () => {
    settingsDialog.close();
  });
  document.getElementById("settingsCancel")?.addEventListener("click", () => {
    settingsDialog.close();
  });

  renderCostSettingsForm();
  document
    .getElementById("tariffPlanSelect")
    ?.addEventListener("change", (event) => {
      const plan = event.target.value;
      const previewSettings = {
        ...readCostSettings(),
        tariffPlan: plan,
        tariffPerKwh: TARIFF_PLANS[plan] || DEFAULT_COST_SETTINGS.tariffPerKwh,
      };
      const tariffDescription = document.getElementById("tariffDescription");
      if (tariffDescription) {
        tariffDescription.textContent = t().tariffDescription(
          formatTariff(previewSettings.tariffPerKwh),
          formatTariffDate(previewSettings.tariffUpdatedAt),
        );
      }
    });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const tariffPlan =
      document.getElementById("tariffPlanSelect")?.value ||
      DEFAULT_COST_SETTINGS.tariffPlan;
    const tariffPerKwh =
      TARIFF_PLANS[tariffPlan] || DEFAULT_COST_SETTINGS.tariffPerKwh;
    const tariffUpdatedAt = new Date().toISOString();
    const warnLimit =
      Number((document.getElementById("warnLimitInput")?.value || "").replace(/\D/g, "")) ||
      DEFAULT_COST_SETTINGS.warnLimit;
    const dangerLimit =
      Number((document.getElementById("dangerLimitInput")?.value || "").replace(/\D/g, "")) ||
      DEFAULT_COST_SETTINGS.dangerLimit;
    const monthlyTarget = Math.max(
      0,
      Number((monthlyTargetInput?.value || "").replace(/\D/g, "")) || 0,
    );
    const enteredPhone = phoneInput?.value || "";
    let notificationPhone = enteredPhone.replace(/\D/g, "");
    if (notificationPhone.startsWith("0"))
      notificationPhone = `62${notificationPhone.slice(1)}`;
    if (
      notificationPhone &&
      (!/^\d+$/.test(notificationPhone) ||
        notificationPhone.length < 10 ||
        !notificationPhone.startsWith("62"))
    ) {
      event.preventDefault();
      const message =
        currentLang === "en"
          ? "Enter a valid WhatsApp number with at least 10 digits, starting with country code 62."
          : "Masukkan nomor WhatsApp yang valid, minimal 10 angka dan diawali kode negara 62.";
      if (phoneError) {
        phoneError.textContent = message;
        phoneError.hidden = false;
      }
      phoneInput?.setCustomValidity(message);
      phoneInput?.reportValidity();
      return;
    }

    saveCostSettings({
      tariffPlan,
      tariffPerKwh,
      warnLimit,
      dangerLimit: Math.max(dangerLimit, warnLimit),
      monthlyTarget,
      notificationPhone,
      tariffUpdatedAt,
    });
    fetch(`${API_BASE_URL}/api/notification-settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        warnLimit,
        dangerLimit: Math.max(dangerLimit, warnLimit),
        tariffPerKwh,
        tariffPlan,
        notificationPhone,
      }),
    })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setInitialSettingsGate(false);
        return response.json();
      })
      .catch((error) => {
        showInitialSettingsGate();
        showActionNotification(
          "boros",
          t().actionFailureTitle,
          t().settingsSaveFailure(error.message),
          9000,
          "settings-save-error",
        );
        throw error;
      });

    settingsDialog.close();
    syncSettingsToggle();
    showSettingsSavedNotification();

    renderCostSettingsForm();
    loadLampComparison();
    loadMonthlyTargetProgress();
    loadTotalToday();
    loadEnergyTrend();
    loadEnergyChart();
    loadMonthlyChart();
  });
}
