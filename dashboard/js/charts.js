function chartAxisOptions(titleText, options = {}) {
  const tickOptions = {
    color: CHART_TEXT,
    font: { family: "JetBrains Mono", size: 15, weight: "700" },
    ...(options.ticks || {}),
  };

  if (options.scrollable) {
    tickOptions.autoSkip = false;
    tickOptions.maxRotation = 0;
  }

  return {
    ticks: tickOptions,
    grid: { color: CHART_GRID },
    title: {
      display: true,
      text: titleText,
      color: CHART_TEXT,
      font: { family: "Space Grotesk", size: 16, weight: "700" },
    },
  };
}

function paddedYAxisOptions(titleText, options = {}) {
  const base = chartAxisOptions(titleText, options);
  return {
    beginAtZero: true,
    grace: options.grace || "18%",
    ...base,
    grid: {
      ...base.grid,
      color: (ctx) => (ctx.tick.value === 0 ? CHART_ZERO_LINE : CHART_GRID),
      lineWidth: (ctx) => (ctx.tick.value === 0 ? 1.5 : 1),
      borderDash: [4, 4],
    },
  };
}

function getPowerTrendLocalDayBoundsMs(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const endExclusive = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
  );
  return { start: start.getTime(), endExclusive: endExclusive.getTime() };
}

function normalizePowerTrendTimestamp(value) {
  if (value === null || value === undefined || value === "") return null;

  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) {
    // API stores *_ms in milliseconds, but accept Unix seconds too.
    return numeric < 100_000_000_000 ? numeric * 1000 : numeric;
  }

  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function getPowerTrendMinuteIndex(timestamp) {
  const date = new Date(timestamp);
  return date.getHours() * 60 + date.getMinutes();
}

function buildPowerTrendChartData() {
  const labels = Array.from({ length: 1440 }, (_, index) => {
    const hour = Math.floor(index / 60);
    const minute = index % 60;
    return (
      String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0")
    );
  });
  const values = Array(1440).fill(null);
  const measuredIndices = Array(1440).fill(false);
  const points = [...powerTrendPoints]
    .filter(
      (point) =>
        Number.isFinite(point.timestamp) &&
        Number.isFinite(Number(point.value)),
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  points.forEach((point) => {
    const index = getPowerTrendMinuteIndex(point.timestamp);
    if (index >= 0 && index < values.length) {
      values[index] = Number(point.value) || 0;
      measuredIndices[index] = true;
    }
  });

  const now = new Date();
  const currentMinute = Math.min(
    values.length - 1,
    now.getHours() * 60 + now.getMinutes(),
  );
  for (let index = 0; index <= currentMinute; index += 1) {
    if (!measuredIndices[index]) values[index] = 0;
  }

  return {
    labels,
    values,
    measuredIndices,
    points,
  };
}

function getChartForCanvas(canvas) {
  const ChartApi = window.Chart;
  if (!canvas || !ChartApi) return null;

  return (
    ChartApi.getChart?.(canvas) ||
    (canvas.id ? ChartApi.getChart?.(canvas.id) : null) ||
    Object.values(ChartApi.instances || {}).find(
      (chart) => chart.canvas === canvas,
    ) ||
    null
  );
}

function createTrendChart(canvas, config) {
  try {
    return new Chart(canvas, config);
  } catch (error) {
    // Clear an instance Chart.js may have registered before initialization failed.
    getChartForCanvas(canvas)?.destroy();
    throw error;
  }
}

function formatPowerTrendTime(timestamp) {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(t().locale, {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
}

function setPowerTrendRange(chart, hours, redraw = true) {
  if (!chart) return;
  const selectedHours = Number(hours) || 24;
  const now = new Date();
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  chart.$selectedHours = selectedHours;
  chart.options.scales.x.min =
    selectedHours >= 24 ? 0 : Math.max(0, currentMinute - selectedHours * 60);
  chart.options.scales.x.max = selectedHours >= 24 ? 1439 : currentMinute;

  const controls = chart.canvas
    .closest(".chart-wrap")
    ?.querySelector(".chart-range-controls");
  controls?.querySelectorAll("[data-chart-range]").forEach((button) => {
    button.classList.toggle(
      "active",
      Number(button.dataset.chartRange) === selectedHours,
    );
  });
  if (redraw) {
    chart.update("none");
  }
}

function setInitialPowerTrendRange(chart, chartData) {
  const firstMeasuredIndex = chartData.measuredIndices.indexOf(true);
  const lastMeasuredIndex = chartData.measuredIndices.lastIndexOf(true);
  if (firstMeasuredIndex < 0 || lastMeasuredIndex < 0) {
    setPowerTrendRange(chart, 24, false);
    return;
  }

  const currentMinute = new Date().getHours() * 60 + new Date().getMinutes();
  const earliestStart = Math.max(0, lastMeasuredIndex - 360);
  const start = Math.max(
    earliestStart,
    Math.min(firstMeasuredIndex - 60, currentMinute - 360),
  );
  chart.$selectedHours = 6;
  chart.options.scales.x.min = start;
  chart.options.scales.x.max = Math.min(1439, currentMinute, start + 360);
}

function attachPowerTrendRangeControls(host, chart) {
  const chartWrap = host.closest(".chart-wrap") || host.parentElement;
  if (!chartWrap) return;

  let controls = chartWrap.querySelector(".chart-range-controls");
  if (!controls) {
    controls = document.createElement("div");
    controls.className = "chart-range-controls";
    controls.setAttribute("aria-label", t().chartRangeLabel);
    ["6", "12", "24"].forEach((range) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.chartRange = range;
      controls.appendChild(button);
    });
    controls.addEventListener("click", (event) => {
      const button = event.target.closest("[data-chart-range]");
      if (button) setPowerTrendRange(chart, button.dataset.chartRange);
    });

    const scroll = host.closest(".chart-scroll");
    const reference = scroll?.parentElement === chartWrap ? scroll : host;
    chartWrap.insertBefore(controls, reference);
  }

  controls.querySelectorAll("[data-chart-range]").forEach((button) => {
    button.textContent = t().chartRangeHours(button.dataset.chartRange);
    button.title = t().chartRangeTooltip(button.dataset.chartRange);
    button.classList.toggle(
      "active",
      Number(button.dataset.chartRange) === chart.$selectedHours,
    );
  });
  controls.setAttribute("aria-label", t().chartRangeLabel);
}

function updateTrendChartEmptyState(canvasId, hasData) {
  const canvas = document.getElementById(canvasId);
  const placeholder = canvas
    ?.closest(".chart-wrap")
    ?.querySelector(".chart-empty-state");
  if (placeholder) placeholder.hidden = hasData;
}

function createPowerTrendChart(host) {
  if (typeof window.Chart !== "function") return null;

  const canvas =
    host instanceof HTMLCanvasElement ? host : host.querySelector("canvas");
  if (!canvas) return null;
  setupScrollableChart(canvas, 1440, 3);
  const isCompact = window.matchMedia
    ? window.matchMedia("(max-width: 600px)").matches
    : window.innerWidth <= 600;
  const chartData = buildPowerTrendChartData();
  const tickFont = {
    family: "JetBrains Mono",
    size: isCompact ? 12 : 15,
    weight: "700",
  };
  const axisTitleFont = {
    family: "Space Grotesk",
    size: isCompact ? 14 : 16,
    weight: "700",
  };
  const hoverGuide = {
    id: "powerTrendHoverGuide",
    beforeDatasetsDraw(chartInstance) {
      const { ctx, chartArea, scales } = chartInstance;
      if (!chartArea || !scales.y) return;

      const zeroY = scales.y.getPixelForValue(0);
      ctx.save();
      ctx.strokeStyle = CHART_ZERO_LINE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(chartArea.left, zeroY);
      ctx.lineTo(chartArea.right, zeroY);
      ctx.stroke();
      ctx.restore();
    },
    afterDraw(chartInstance) {
      const { ctx, chartArea } = chartInstance;
      if (!chartArea) return;

      const active = chartInstance.tooltip
        ?.getActiveElements?.()
        .find(
          (item) =>
            !chartInstance.data.datasets[item.datasetIndex]?.visualBaseline,
        );
      if (!active) return;

      const x = active.element?.x;
      if (!Number.isFinite(x)) return;

      ctx.save();
      ctx.beginPath();
      ctx.rect(
        chartArea.left,
        chartArea.top,
        chartArea.right - chartArea.left,
        chartArea.bottom - chartArea.top,
      );
      ctx.clip();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(0, 229, 212, 0.76)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      ctx.restore();
    },
  };
  const chart = createTrendChart(canvas, {
    type: "line",
    plugins: [hoverGuide],
    data: {
      labels: chartData.labels,
      datasets: [
        {
          label: "Garis dasar 0 W",
          data: [],
          visualBaseline: true,
          backgroundColor: "transparent",
          fill: false,
          showLine: false,
          borderWidth: 0,
          pointRadius: 0,
          pointHoverRadius: 0,
          pointHitRadius: 0,
        },
        {
          label: "Watt",
          data: chartData.values,
          borderColor: POWER_TREND_COLOR,
          backgroundColor: POWER_TREND_FILL,
          fill: chartData.points.length >= 2,
          showLine: true,
          spanGaps: true,
          clip: 10,
          borderWidth: 3.5,
          borderCapStyle: "round",
          borderJoinStyle: "round",
          tension: 0.36,
          measuredIndices: chartData.measuredIndices,
          pointRadius: (context) =>
            context.dataset.measuredIndices?.[context.dataIndex] ? 3 : 0,
          pointHoverRadius: (context) =>
            context.dataset.measuredIndices?.[context.dataIndex] ? 7 : 0,
          pointHitRadius: 32,
          pointBorderWidth: 1,
          pointBorderColor: "#182c30",
          pointHoverBorderWidth: 2,
          pointHoverBorderColor: "#f5fffe",
          pointHoverBackgroundColor: POWER_TREND_COLOR,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 450, easing: "easeOutQuart" },
      interaction: { mode: "nearest", axis: "x", intersect: false },
      onHover: (_event, activeElements, chartInstance) => {
        chartInstance.canvas.style.cursor = activeElements.length
          ? "crosshair"
          : "default";
      },
      layout: { padding: { left: 8, right: 18, top: 8, bottom: 2 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#241810",
          borderColor: POWER_TREND_COLOR,
          borderWidth: 1.5,
          padding: 12,
          boxPadding: 6,
          titleMarginBottom: 8,
          displayColors: false,
          mode: "nearest",
          axis: "x",
          intersect: false,
          filter: (item) =>
            !item.dataset.visualBaseline &&
            item.raw !== null &&
            item.raw !== undefined,
          titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
          bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
          callbacks: {
            title: (items) => {
              const index = items[0]?.dataIndex;
              const label = chartData.labels[index];
              return label ? t().chartTooltipTime(label) : "";
            },
            label: (context) =>
              t().chartTooltipPower(formatDisplayPower(context.parsed.y)),
          },
        },
        zoom: buildZoomPlugin({ enableWheelZoom: true }),
      },
      scales: {
        x: {
          type: "category",
          min: 0,
          max: 1439,
          afterBuildTicks(axis) {
            const min = Math.max(0, Math.ceil(Number(axis.min) || 0));
            const max = Math.min(
              1439,
              Number.isFinite(Number(axis.max))
                ? Math.floor(Number(axis.max))
                : 1439,
            );
            const hours = axis.chart.$selectedHours || 24;
            const step = 120;
            const ticks = [];
            for (
              let value = Math.ceil(min / step) * step;
              value <= max;
              value += step
            ) {
              ticks.push(value);
            }
            if (hours >= 24 && min === 0 && max === 1439) {
              ticks.push(1439);
            } else {
              ticks.push(min, max);
            }
            if (!ticks.length && max >= min) ticks.push(min);
            axis.ticks = [...new Set(ticks)].map((value) => ({ value }));
          },
          ticks: {
            color: CHART_TEXT,
            font: tickFont,
            autoSkip: false,
            maxTicksLimit: 13,
            maxRotation: 0,
            callback(value) {
              return chartData.labels[Number(value)] || "";
            },
          },
          offset: true,
          grid: { color: CHART_GRID },
          title: { display: false },
        },
        y: {
          ...paddedYAxisOptions(t().watt, {
            grace: "18%",
            ticks: {
              font: tickFont,
              callback: (value) => formatDisplayPower(value),
            },
          }),
          min: 0,
          suggestedMax: 200,
          title: {
            display: true,
            text: t().watt,
            color: CHART_TEXT,
            font: axisTitleFont,
          },
        },
      },
    },
  });

  chart.$semsPowerTrendChart = true;
  chart.$selectedHours = 6;
  chart.$powerTrendPoints = chartData.points;
  setInitialPowerTrendRange(chart, chartData);
  attachPowerTrendRangeControls(host, chart);
  attachZoomReset(canvas, () => chart);
  return chart;
}

function buildEnergyTrendDataset() {
  const settings = readCostSettings();
  const hasSingleDataPoint =
    energyTrendDataRange?.start === energyTrendDataRange?.end;
  return {
    label: t().energyTrendLegend,
    data: energyTrendPoints.map((point, index) =>
      energyTrendDataRange &&
      index >= energyTrendDataRange.start &&
      index <= energyTrendDataRange.end
        ? kwhToRupiah(point.value, settings)
        : null,
    ),
    borderColor: "#ffb020",
    backgroundColor: "rgba(255, 176, 32, 0.08)",
    fill: true,
    showLine: true,
    spanGaps: true,
    clip: 8,
    borderWidth: 3.5,
    borderCapStyle: "round",
    borderJoinStyle: "round",
    tension: 0.36,
    pointRadius: hasSingleDataPoint ? 4 : 0,
    pointHoverRadius: 6,
    pointHitRadius: 24,
    pointBackgroundColor: "#ffb020",
    pointBorderColor: "#fff4da",
    pointBorderWidth: hasSingleDataPoint ? 1 : 0,
    pointHoverBorderWidth: 2,
    pointHoverBorderColor: "#fff4da",
    pointHoverBackgroundColor: "#ffb020",
  };
}

const energyWarningLimitPlugin = {
  id: "energyWarningLimit",
  afterDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    const yScale = scales.y;
    if (!chartArea || !yScale) return;

    const warningLimit = Number(readCostSettings().warnLimit);
    if (!Number.isFinite(warningLimit)) return;
    const y = yScale.getPixelForValue(warningLimit);
    ctx.save();
    ctx.strokeStyle = "#eab308";
    ctx.fillStyle = "#eab308";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(chartArea.left, y);
    ctx.lineTo(chartArea.right, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  },
};

function createTrendCharts() {
  const powerHost = document.getElementById("powerTrendChart");
  const energyCtx = document.getElementById("energyTrendChart");
  if (!powerHost || !energyCtx) return;

  let powerSetupError = null;
  const mountedPowerChart = getChartForCanvas(powerHost);
  if (powerTrendChart && mountedPowerChart !== powerTrendChart)
    powerTrendChart = null;
  if (!powerTrendChart) {
    if (mountedPowerChart?.$semsPowerTrendChart) {
      powerTrendChart = mountedPowerChart;
    } else {
      mountedPowerChart?.destroy();
      try {
        powerTrendChart = createPowerTrendChart(powerHost);
      } catch (error) {
        getChartForCanvas(powerHost)?.destroy();
        powerTrendChart = null;
        powerSetupError = error;
      }
    }
    if (!powerTrendChart) {
      const info = document.getElementById("powerTrendInfo");
      if (info)
        info.textContent = powerSetupError
          ? `Gagal load daya: ${powerSetupError.message}`
          : "Chart.js gagal dimuat.";
    }
  }
  if (powerTrendChart) {
    attachPowerTrendRangeControls(powerHost, powerTrendChart);
  }

  // Gradient energy (orange) remains rendered by Chart.js.
  const energyGrad = energyCtx
    .getContext("2d")
    .createLinearGradient(0, 0, 0, 320);
  energyGrad.addColorStop(0, "rgba(255, 176, 32, 0.28)");
  energyGrad.addColorStop(1, "rgba(255, 176, 32, 0.00)");

  const mountedEnergyChart = getChartForCanvas(energyCtx);
  if (energyTrendChart && mountedEnergyChart !== energyTrendChart)
    energyTrendChart = null;
  if (!energyTrendChart) {
    if (mountedEnergyChart?.$semsEnergyTrendChart) {
      energyTrendChart = mountedEnergyChart;
    } else {
      mountedEnergyChart?.destroy();
    }
  }
  if (!energyTrendChart) {
    const energyLabels = energyTrendPoints.map((point) => point.time);
    setupScrollableChart(energyCtx, energyLabels.length, 60);
    const isCompact = window.matchMedia
      ? window.matchMedia("(max-width: 600px)").matches
      : window.innerWidth <= 600;
    const trendTickFont = {
      family: "JetBrains Mono",
      size: isCompact ? 12 : 15,
      weight: "700",
    };
    const trendAxisTitleFont = {
      family: "Space Grotesk",
      size: isCompact ? 14 : 16,
      weight: "700",
    };
    energyTrendChart = createTrendChart(energyCtx, {
      type: "line",
      plugins: [energyWarningLimitPlugin],
      data: {
        labels: energyLabels,
        datasets: [buildEnergyTrendDataset()],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 450, easing: "easeOutQuart" },
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          energyWarningLimit: {},
          zoom: buildZoomPlugin(),
          tooltip: {
            backgroundColor: "#241810",
            borderColor: "#ff9870",
            borderWidth: 1.5,
            padding: 12,
            boxPadding: 6,
            titleMarginBottom: 8,
            titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
            bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
            callbacks: {
              title: (items) => t().chartTooltipTime(items[0]?.label || ""),
              label: (ctx) =>
                t().energyTrendTooltip(formatRupiah(ctx.parsed.y)),
            },
          },
        },
        scales: {
          x: {
            afterBuildTicks(axis) {
              const min = Math.max(0, Math.ceil(Number(axis.min) || 0));
              const max = Math.min(
                axis.chart.data.labels.length - 1,
                Math.floor(Number(axis.max) || 0),
              );
              const hours = axis.chart.$selectedHours || 24;
              const labels = axis.chart.data.labels;
              const desiredTicks =
                hours >= 24
                  ? [0, 8, 16, labels.length - 1]
                  : hours >= 12
                    ? [0, 6, 12]
                    : [0, 3, 6];
              axis.ticks = desiredTicks
                .filter((index) => index >= min && index <= max)
                .map((value) => ({ value }));
            },
            ticks: {
              color: CHART_TEXT,
              font: trendTickFont,
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 4,
              callback(value, index, ticks) {
                const label =
                  this.chart.data.labels[value] ?? this.getLabelForValue(value);
                const time = String(label).match(/^(\d{2}):?(\d{2})?$/);
                if (!time) return "";
                const hour = Number(time[1]);
                const minute = Number(time[2] || 0);
                if (label === "23:59") return label;
                if (minute !== 0 || hour > 23) return "";
                return `${String(hour).padStart(2, "0")}:00`;
              },
            },
            grid: { color: CHART_GRID },
            offset: true,
            title: {
              display: true,
              text: t().axisHour,
              color: CHART_TEXT,
              font: trendAxisTitleFont,
            },
          },
          y: {
            ...paddedYAxisOptions("Rp", {
              grace: "18%",
              ticks: { font: trendTickFont },
            }),
            title: {
              display: true,
              text: "Rp",
              color: CHART_TEXT,
              font: trendAxisTitleFont,
            },
          },
        },
      },
    });
    energyTrendChart.$semsEnergyTrendChart = true;
    energyTrendChart.$selectedHours = 24;
    attachZoomReset(energyCtx, () => energyTrendChart);
  }
  if (energyTrendChart) {
    const energyLabels = energyTrendPoints.map((point) => point.time);
    setupScrollableChart(energyCtx, energyLabels.length, 60);
    attachTimelineRangeButtons(energyCtx, () => energyTrendChart);
  }
}

function refreshTrendCharts() {
  createTrendCharts();
  if (powerTrendChart) {
    const chartData = buildPowerTrendChartData();
    powerTrendChart.$powerTrendPoints = chartData.points;
    powerTrendChart.data.labels = chartData.labels;
    powerTrendChart.options.scales.x.ticks.color = CHART_TEXT;
    powerTrendChart.options.scales.x.grid.color = CHART_GRID;
    powerTrendChart.options.scales.y.ticks.color = CHART_TEXT;
    powerTrendChart.options.scales.y.title.color = CHART_TEXT;
    powerTrendChart.options.scales.y.title.text = t().watt;
    powerTrendChart.options.plugins.tooltip.borderColor = POWER_TREND_COLOR;
    powerTrendChart.data.datasets[0].data = [];
    powerTrendChart.data.datasets[1].data = chartData.values;
    powerTrendChart.data.datasets[1].measuredIndices =
      chartData.measuredIndices;
    powerTrendChart.data.datasets[1].borderColor = POWER_TREND_COLOR;
    powerTrendChart.data.datasets[1].backgroundColor = POWER_TREND_FILL;
    powerTrendChart.data.datasets[1].fill = chartData.points.length >= 2;
    powerTrendChart.data.datasets[1].tension = 0.36;
    powerTrendChart.data.datasets[1].pointRadius = (context) =>
      context.dataset.measuredIndices?.[context.dataIndex] ? 3 : 0;
    powerTrendChart.data.datasets[1].pointHoverRadius = (context) =>
      context.dataset.measuredIndices?.[context.dataIndex] ? 7 : 0;
    powerTrendChart.data.datasets[1].pointHitRadius = 32;
    powerTrendChart.data.datasets[1].pointBorderWidth = 1;
    powerTrendChart.data.datasets[1].pointBorderColor = "#182c30";
    powerTrendChart.data.datasets[1].pointHoverBorderWidth = 2;
    powerTrendChart.data.datasets[1].pointHoverBorderColor = "#f5fffe";
    powerTrendChart.data.datasets[1].pointHoverBackgroundColor =
      POWER_TREND_COLOR;
    powerTrendChart.update("none");
  }
  if (energyTrendChart) {
    energyTrendChart.data.labels = energyTrendPoints.map((p) => p.time);
    energyTrendChart.data.datasets[0].label = t().energyTrendLegend;
    energyTrendChart.data.datasets[0] = buildEnergyTrendDataset();
    energyTrendChart.options.scales.x.offset = true;
    energyTrendChart.options.scales.x.title.text = t().axisHour;
    delete energyTrendChart.options.scales.y.max;
    delete energyTrendChart.options.scales.y.suggestedMax;
    energyTrendChart.options.scales.y.grace = "18%";
    energyTrendChart.options.scales.y.title.text = "Rp";
    energyTrendChart.update("none");
  }
}

async function loadPowerTrend() {
  const info = document.getElementById("powerTrendInfo");
  const peakInfo = document.getElementById("powerTrendPeak");
  try {
    const { data: rows = [] } = await fetchJSON(
      `${POWER_TREND_API}?resolution=live`,
    );
    const localDay = getPowerTrendLocalDayBoundsMs();
    const receivedPoints = rows
      .map((r) => {
        const fallbackTime = String(r.time || "");
        let fallbackDate = null;
        if (fallbackTime.length >= 16) {
          const candidateDate = new Date(fallbackTime.replace(" ", "T"));
          if (!Number.isNaN(candidateDate.getTime()))
            fallbackDate = candidateDate;
        } else if (/^\d{2}:\d{2}$/.test(fallbackTime)) {
          fallbackDate = new Date();
          const [hour, minute] = fallbackTime.split(":").map(Number);
          fallbackDate.setHours(hour, minute, 0, 0);
        }
        const timestamp =
          [r.observed_at_ms, r.timestamp_ms, r.timestamp_seconds]
            .map(normalizePowerTrendTimestamp)
            .find(Number.isFinite) ??
          fallbackDate?.getTime() ??
          null;
        if (!Number.isFinite(timestamp)) return null;
        const date = new Date(timestamp);
        return {
          time: `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`,
          timestamp,
          hasSamples:
            r.sample_count === undefined || r.sample_count === null
              ? r.value !== undefined && r.value !== null
              : Number(r.sample_count) > 0,
          value: Number(r.value) || 0,
        };
      })
      .filter((point) => point?.hasSamples)
      .sort((a, b) => a.timestamp - b.timestamp);
    const latestActive = receivedPoints.reduce(
      (latest, point) =>
        point.value > 0 && (!latest || point.timestamp > latest.timestamp)
          ? point
          : latest,
      null,
    );
    // Keep today's zero-watt samples in the chart. They are real readings and
    // should remain visible, even though the status badge reports the latest
    // positive (active) reading instead of replacing it with 0 W.
    powerTrendPoints = receivedPoints.filter(
      (point) =>
        point.timestamp >= localDay.start &&
        point.timestamp < localDay.endExclusive,
    );
    const measuredPoints = powerTrendPoints.filter((point) => point.hasSamples);
    updateTrendChartEmptyState("powerTrendChart", measuredPoints.length > 0);
    refreshTrendCharts();
    if (peakInfo) {
      peakInfo.classList.toggle("sparse", measuredPoints.length < 2);
      if (!measuredPoints.length) {
        peakInfo.hidden = true;
      } else {
        const peak = measuredPoints.reduce(
          (highest, point) => (point.value > highest.value ? point : highest),
          measuredPoints[0],
        );
        const peakText =
          peak.value > 0
            ? t().powerPeak(
                measuredPoints.length,
                formatDisplayPower(peak.value),
                formatPowerTrendTime(peak.timestamp),
              )
            : t().noActivePower(measuredPoints.length);
        peakInfo.textContent = peakText;
      }
      if (measuredPoints.length) peakInfo.hidden = false;
    }
    if (info) {
      if (!latestActive) {
        info.textContent = t().noRecentActivePower;
        info.classList.remove("is-live");
        info.classList.add("is-stale");
      } else {
        const ageMinutes = (Date.now() - latestActive.timestamp) / 60000;
        const isLive = ageMinutes >= -1 && ageMinutes <= 2.5;
        info.textContent = (
          isLive ? t().powerLatestLive : t().powerLatestStale
        )(
          formatDisplayPower(latestActive.value),
          formatPowerTrendTime(latestActive.timestamp),
        );
        info.classList.toggle("is-live", isLive);
        info.classList.toggle("is-stale", !isLive);
      }
    }
  } catch (error) {
    updateTrendChartEmptyState("powerTrendChart", true);
    if (info) {
      info.textContent = `Gagal load daya: ${error.message}`;
      info.classList.remove("is-live", "is-stale");
    }
  }
}

async function loadEnergyTrend() {
  const info = document.getElementById("energyTrendInfo");
  try {
    const { data: rows = [] } = await fetchJSON(
      `${ENERGY_API}?resolution=hour`,
    );
    const totals = new Map();
    rows.forEach((row) =>
      totals.set(
        row.time || `${String(row.hour).padStart(2, "0")}:00`,
        (totals.get(row.time || `${String(row.hour).padStart(2, "0")}:00`) ||
          0) + (Number(row.energy_kwh) || 0),
      ),
    );
    const labels = buildTimeLabels();
    const populatedIndices = rows
      .map((row) => {
        if (!(Number(row.energy_kwh) > 0)) return -1;
        const time = normalizeDayEndLabel(
          row.time || `${String(row.hour).padStart(2, "0")}:00`,
        );
        return labels.indexOf(time);
      })
      .filter((index) => index >= 0);
    if (populatedIndices.length) {
      const now = new Date();
      const currentIndex = now.getHours();
      energyTrendDataRange = {
        start: Math.min(...populatedIndices),
        end: Math.max(
          Math.min(labels.length - 1, currentIndex),
          Math.min(...populatedIndices),
        ),
      };
    } else {
      energyTrendDataRange = null;
    }
    let running = 0;
    energyTrendPoints = labels.map((time) => {
      running += totals.get(time) || 0;
      return { time, value: Number(running.toFixed(4)) };
    });
    updateTrendChartEmptyState(
      "energyTrendChart",
      rows.some((row) => Number(row.energy_kwh) > 0),
    );
    refreshTrendCharts();
    if (info)
      info.textContent = `Update ${new Date().toLocaleTimeString(t().locale)}`;
  } catch (error) {
    updateTrendChartEmptyState("energyTrendChart", true);
    if (info) info.textContent = `Gagal load energi: ${error.message}`;
  }
}

async function loadEnergyChart() {
  const dict = t();
  const energyInfo = document.getElementById("energyInfo");
  const settings = readCostSettings();

  try {
    const { data: rows = [] } = await fetchJSON(
      `${ENERGY_API}?resolution=hour`,
    );

    if (energyInfo) {
      energyInfo.textContent = rows.length
        ? dict.updatedAt(new Date().toLocaleTimeString(dict.locale))
        : dict.noEnergyToday;
    }

    const labels = buildTimeLabels();
    const loadIds = LOAD_ORDER;

    const datasets = loadIds.map((id, idx) => {
      const name = getLoadLabel(id);
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];
      return {
        label: name,
        data: labels.map((label) => {
          const found = rows.find(
            (r) =>
              r.load_id === id &&
              Number(r.hour) === Number(label.split(":")[0]),
          );
          return found ? kwhToRupiah(found.energy_kwh, settings) : 0;
        }),
        borderColor: color,
        backgroundColor: `${color}1f`,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHitRadius: 8,
        pointBackgroundColor: color,
        tension: 0.4,
        fill: true,
        clip: 8,
      };
    });

    const ctx = document.getElementById("energyChart");
    if (!ctx) return;

    setupScrollableChart(ctx, labels.length, 64);

    if (energyChart) {
      energyChart.data.labels = labels;
      energyChart.data.datasets = datasets;
      energyChart.options.scales.x.title.text = dict.axisHour;
      energyChart.options.scales.y.title.text = dict.axisEnergyCost;
      energyChart.update("none");
      return;
    }

    energyChart = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: SCROLL_LAYOUT,
        interaction: { mode: "index", intersect: false },
        scales: {
          x: chartAxisOptions(dict.axisHour, { scrollable: true }),
          y: paddedYAxisOptions(dict.axisEnergyCost),
        },
        plugins: {
          legend: {
            labels: {
              color: CHART_TEXT,
              font: { family: "Space Grotesk", size: 16, weight: "700" },
            },
          },
          tooltip: {
            backgroundColor: "#241810",
            borderColor: "#ff9870",
            borderWidth: 1.5,
            padding: 12,
            boxPadding: 6,
            titleMarginBottom: 8,
            titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
            bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
            callbacks: {
              label: (ctx) =>
                `${ctx.dataset.label}: ${formatRupiah(ctx.parsed.y)}`,
            },
          },
        },
      },
    });
    attachChartInteractions(ctx, () => energyChart);
  } catch (error) {
    if (energyInfo)
      energyInfo.textContent = dict.failedEnergyChart(error.message);
    console.error("Failed to load energy chart:", error.message);
  }
}

async function loadMonthlyChart() {
  const dict = t();
  const settings = readCostSettings();
  const monthlyInfo = document.getElementById("monthlyInfo");
  const monthlyCostSummary = document.getElementById("monthlyCostSummary");
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  const ctx = document.getElementById("monthlyChart");

  if (!monthSelect || !yearSelect || !ctx) return;
  updateExcelExportLink();

  try {
    const month = Number(monthSelect.value);
    const year = Number(yearSelect.value);

    const {
      meta,
      data: rows = [],
      total_kwh: totalKwh = 0,
      total_cost: totalCost = null,
      cost_status: costStatus = "unavailable",
      cost_per_load: costPerLoad = [],
    } = await fetchJSON(`${MONTHLY_API}?month=${month}&year=${year}`);

    if (monthlyInfo) {
      monthlyInfo.textContent = dict.periodInfo(meta.start_date, meta.end_date);
    }
    if (monthlyCostSummary) {
      monthlyCostSummary.dataset.costStatus = costStatus;
      monthlyCostSummary.textContent =
        totalCost === null
          ? currentLang === "en"
            ? `Total energy: ${Number(totalKwh).toFixed(4)} kWh · Tariff not available`
            : `Total energi: ${Number(totalKwh).toFixed(4)} kWh · Tarif belum tersedia`
          : currentLang === "en"
            ? `Total cost: ${formatRupiah(totalCost)} (${Number(totalKwh).toFixed(4)} kWh) · ${costPerLoad.map((item) => `${item.name}: ${formatRupiah(item.cost)}`).join(" · ")}`
            : `Total biaya: ${formatRupiah(totalCost)} (${Number(totalKwh).toFixed(4)} kWh) · ${costPerLoad.map((item) => `${item.name}: ${formatRupiah(item.cost)}`).join(" · ")}`;
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    const labels = Array.from({ length: daysInMonth }, (_, i) => `${i + 1}`);
    const loadIds = LOAD_ORDER;
    const map = new Map();

    rows.forEach((row) => {
      const day = parseDayOfMonth(row.day);
      map.set(`${row.load_id}-${day}`, kwhToRupiah(row.energy_kwh, settings));
    });

    const datasets = loadIds.map((id, idx) => {
      const name = getLoadLabel(id);
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];

      return {
        label: name,
        data: labels.map((day) => map.get(`${id}-${Number(day)}`) || 0),
        backgroundColor: `${color}80`,
        borderColor: color,
        borderWidth: 1.5,
        borderRadius: 3,
        clip: 8,
      };
    });

    setupScrollableChart(ctx, labels.length, 44, { mobileOnly: true });

    if (monthlyChart) {
      monthlyChart.data.labels = labels;
      monthlyChart.data.datasets = datasets;
      monthlyChart.options.scales.x.title.text = dict.axisDate;
      monthlyChart.options.scales.y.title.text = dict.axisEnergyDay;
      monthlyChart.update("none");
    } else {
      monthlyChart = new Chart(ctx, {
        type: "bar",
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          layout: SCROLL_LAYOUT,
          scales: {
            x: chartAxisOptions(dict.axisDate, { scrollable: true }),
            y: paddedYAxisOptions(dict.axisEnergyDay),
          },
          plugins: {
            legend: {
              labels: {
                color: CHART_TEXT,
                font: { family: "Space Grotesk", size: 16, weight: "700" },
              },
            },
            tooltip: {
              backgroundColor: "#241810",
              borderColor: "#ff9870",
              borderWidth: 1.5,
              padding: 12,
              boxPadding: 6,
              titleMarginBottom: 8,
              titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
              bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
              callbacks: {
                label: (ctx) =>
                  `${ctx.dataset.label}: ${formatRupiah(ctx.parsed.y)}`,
              },
            },
            zoom: buildZoomPlugin(),
          },
        },
      });
      attachZoomReset(ctx, () => monthlyChart);
    }

    await loadMonthlyKwhChart();
  } catch (error) {
    if (monthlyInfo) {
      monthlyInfo.textContent = dict.failedMonthlyChart(error.message);
    }
    if (monthlyCostSummary) monthlyCostSummary.textContent = "";
    console.error("Failed to load monthly chart:", error.message);
  }
}

async function loadMonthlyKwhChart() {
  const dict = t();
  const monthlyKwhInfo = document.getElementById("monthlyKwhInfo");
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  const ctx = document.getElementById("monthlyKwhChart");

  if (!monthSelect || !yearSelect || !ctx) return;

  try {
    const month = Number(monthSelect.value);
    const year = Number(yearSelect.value);
    const { meta, data: rows = [] } = await fetchJSON(
      `${MONTHLY_API}?month=${month}&year=${year}`,
    );

    if (monthlyKwhInfo) {
      monthlyKwhInfo.textContent = dict.periodInfo(
        meta.start_date,
        meta.end_date,
      );
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    const labels = Array.from({ length: daysInMonth }, (_, i) => `${i + 1}`);
    const map = new Map();

    rows.forEach((row) => {
      const day = parseDayOfMonth(row.day);
      map.set(`${row.load_id}-${day}`, row.energy_kwh);
    });

    const datasets = LOAD_ORDER.map((id, idx) => {
      const name = getLoadLabel(id);
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];

      return {
        label: name,
        data: labels.map((day) => map.get(`${id}-${Number(day)}`) || 0),
        backgroundColor: `${color}80`,
        borderColor: color,
        borderWidth: 1.5,
        borderRadius: 3,
        clip: 8,
      };
    });

    setupScrollableChart(ctx, labels.length, 44, { mobileOnly: true });

    if (monthlyKwhChart) {
      monthlyKwhChart.data.labels = labels;
      monthlyKwhChart.data.datasets = datasets;
      monthlyKwhChart.options.scales.x.title.text = dict.axisDate;
      monthlyKwhChart.options.scales.y.title.text = dict.axisEnergyKwh;
      monthlyKwhChart.update("none");
      return;
    }

    monthlyKwhChart = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: SCROLL_LAYOUT,
        scales: {
          x: chartAxisOptions(dict.axisDate, { scrollable: true }),
          y: paddedYAxisOptions(dict.axisEnergyKwh),
        },
        plugins: {
          legend: {
            labels: {
              color: CHART_TEXT,
              font: { family: "Space Grotesk", size: 16, weight: "700" },
            },
          },
          tooltip: {
            backgroundColor: "#241810",
            borderColor: "#ff9870",
            borderWidth: 1.5,
            padding: 12,
            boxPadding: 6,
            titleMarginBottom: 8,
            titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
            bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
            callbacks: {
              label: (ctx) =>
                `${ctx.dataset.label}: ${formatDisplayKwh(ctx.parsed.y)} kWh`,
            },
          },
          zoom: buildZoomPlugin(),
        },
      },
    });
    attachZoomReset(ctx, () => monthlyKwhChart);
  } catch (error) {
    if (monthlyKwhInfo) {
      monthlyKwhInfo.textContent = dict.failedMonthlyChart(error.message);
    }
    console.error("Failed to load monthly kWh chart:", error.message);
  }
}

async function loadVoltageChart() {
  const dict = t();
  const voltageInfo = document.getElementById("voltageInfo");

  try {
    const { data: rows = [] } = await fetchJSON(
      `${VOLTAGE_TREND_API}?resolution=hour`,
    );

    if (voltageInfo) {
      voltageInfo.textContent = rows.length
        ? dict.updatedAt(new Date().toLocaleTimeString(dict.locale))
        : dict.noVoltageToday;
    }

    const labels = buildTimeLabels();
    const loadIds = LOAD_ORDER;

    const datasets = loadIds.map((id, idx) => {
      const name = getLoadLabel(id);
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];

      // Build dataset values per label. To match the energy chart's visual
      // appearance, fill missing slots with 0 (energy uses 0 for empty).
      // Note: this makes the chart baseline start at 0 V — if you prefer a
      // focused range around ~220 V, set missing values to null and
      // `beginAtZero: false` on the y-axis.
      const data = labels.map((label) => {
        const found = rows.find(
          (r) =>
            r.load_id === id && Number(r.hour) === Number(label.split(":")[0]),
        );
        return found ? Number(found.voltage_v) : 0;
      });

      return {
        label: name,
        data,
        borderColor: color,
        backgroundColor: `${color}1f`,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHitRadius: 8,
        pointBackgroundColor: color,
        tension: 0.4,
        fill: true,
        spanGaps: true,
        clip: 8,
      };
    });

    const ctx = document.getElementById("voltageChart");
    if (!ctx) return;

    setupScrollableChart(ctx, labels.length, 64);

    if (voltageChart) {
      voltageChart.data.labels = labels;
      voltageChart.data.datasets = datasets;
      voltageChart.options.scales.x.title.text = dict.axisHour;
      voltageChart.options.scales.y.title.text = dict.axisVoltage;
      voltageChart.update("none");
      return;
    }

    voltageChart = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: SCROLL_LAYOUT,
        interaction: { mode: "index", intersect: false },
        scales: {
          x: chartAxisOptions(dict.axisHour, { scrollable: true }),
          y: paddedYAxisOptions(dict.axisVoltage),
        },
        plugins: {
          legend: {
            labels: {
              color: CHART_TEXT,
              font: { family: "Space Grotesk", size: 16, weight: "700" },
            },
          },
          tooltip: {
            backgroundColor: "#241810",
            borderColor: "#ff9870",
            borderWidth: 1.5,
            padding: 12,
            boxPadding: 6,
            titleMarginBottom: 8,
            titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
            bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
            callbacks: {
              label: (ctx) =>
                `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(1)} V`,
            },
          },
          zoom: buildZoomPlugin(),
        },
      },
    });
    attachChartInteractions(ctx, () => voltageChart);
  } catch (error) {
    if (voltageInfo)
      voltageInfo.textContent = dict.failedVoltageChart(error.message);
    console.error("Failed to load voltage chart:", error.message);
  }
}

function updateExcelExportLink() {
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  const exportLink = document.getElementById("exportExcelBtn");
  if (!monthSelect || !yearSelect || !exportLink) return;

  const month = String(monthSelect.value).padStart(2, "0");
  exportLink.href = `${API_BASE_URL}/api/export/excel?month=${yearSelect.value}-${month}`;
}

async function loadVoltageMonthlyChart() {
  const dict = t();
  const voltageMonthlyInfo = document.getElementById("voltageMonthlyInfo");
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  const ctx = document.getElementById("voltageMonthlyChart");

  if (!monthSelect || !yearSelect || !ctx) return;

  try {
    const month = Number(monthSelect.value);
    const year = Number(yearSelect.value);

    const { meta, data: rows = [] } = await fetchJSON(
      `${VOLTAGE_MONTHLY_API}?month=${month}&year=${year}`,
    );

    if (voltageMonthlyInfo) {
      voltageMonthlyInfo.textContent = dict.periodInfo(
        meta.start_date,
        meta.end_date,
      );
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    const labels = Array.from({ length: daysInMonth }, (_, i) => `${i + 1}`);
    const loadIds = LOAD_ORDER;
    const map = new Map();

    rows.forEach((row) => {
      const day = parseDayOfMonth(row.day);
      map.set(`${row.load_id}-${day}`, Number(row.voltage_v));
    });

    const datasets = loadIds.map((id, idx) => {
      const name = getLoadLabel(id);
      const color = CHART_PALETTE[idx % CHART_PALETTE.length];

      return {
        label: name,
        data: labels.map((day) => map.get(`${id}-${Number(day)}`) || 0),
        borderColor: color,
        backgroundColor: `${color}80`,
        borderWidth: 1.5,
        borderRadius: 3,
        clip: 8,
      };
    });

    setupScrollableChart(ctx, labels.length, 44, { mobileOnly: true });

    if (voltageMonthlyChart) {
      voltageMonthlyChart.data.labels = labels;
      voltageMonthlyChart.data.datasets = datasets;
      voltageMonthlyChart.options.scales.x.title.text = dict.axisDate;
      voltageMonthlyChart.options.scales.y.title.text = dict.axisVoltage;
      voltageMonthlyChart.update("none");
      return;
    }

    voltageMonthlyChart = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: SCROLL_LAYOUT,
        scales: {
          x: chartAxisOptions(dict.axisDate, { scrollable: true }),
          y: paddedYAxisOptions(dict.axisVoltage),
        },
        plugins: {
          legend: {
            labels: {
              color: CHART_TEXT,
              font: { family: "Space Grotesk", size: 16, weight: "700" },
            },
          },
          tooltip: {
            backgroundColor: "#241810",
            borderColor: "#ff9870",
            borderWidth: 1.5,
            padding: 12,
            boxPadding: 6,
            titleMarginBottom: 8,
            titleFont: { family: "JetBrains Mono", size: 16, weight: "700" },
            bodyFont: { family: "JetBrains Mono", size: 16, weight: "600" },
            callbacks: {
              label: (ctx) =>
                `${ctx.dataset.label}: ${Number(ctx.parsed.y).toFixed(1)} V`,
            },
          },
          zoom: buildZoomPlugin(),
        },
      },
    });
    attachZoomReset(ctx, () => voltageMonthlyChart);
  } catch (error) {
    if (voltageMonthlyInfo) {
      voltageMonthlyInfo.textContent = dict.failedVoltageMonthlyChart(
        error.message,
      );
    }
    console.error("Failed to load voltage monthly chart:", error.message);
  }
}

async function loadTotalToday() {
  const dict = t();
  const totalInfo = document.getElementById("totalInfo");
  const totalEnergyValue = document.getElementById("totalEnergyValue");
  const totalEnergyKwhValue = document.getElementById("totalEnergyKwhValue");
  const totalPowerValue = document.getElementById("totalPowerValue");
  const totalStatusBadge = document.getElementById("totalStatusBadge");
  const safetyLegend = document.getElementById("safetyLegend");
  const energyDataHint = document.getElementById("energyDataHint");

  try {
    const { data = {} } = await fetchJSON(TOTAL_TODAY_API);
    const updatedAtEl = document.getElementById("dashboardUpdatedAt");
    if (updatedAtEl) {
      const updateTime = new Date()
        .toLocaleTimeString(dict.locale, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
        .replace(/\./g, ":");
      updatedAtEl.textContent = dict.dashboardUpdatedAt(updateTime);
    }
    const totalEnergy = Number(data.total_energy_kwh) || 0;
    const hasEnergyData =
      data.has_energy_data === undefined
        ? Number(data.reading_count) > 0
        : Boolean(data.has_energy_data);
    const settings = readCostSettings();
    const totalCost = kwhToRupiah(totalEnergy, settings);
    const totalPower = Number(data.total_power_w) || 0;
    const safety = getSafetyLevel(totalCost);
    const thresholdLabels = getSafetyThresholdLabels(settings);

    if (totalEnergyValue) {
      totalEnergyValue.innerHTML = formatRupiahMetric(totalCost);
    }
    if (totalEnergyKwhValue)
      totalEnergyKwhValue.textContent = formatDisplayKwh(totalEnergy);
    if (energyDataHint) {
      energyDataHint.textContent = hasEnergyData
        ? dict.energyDataAvailable
        : dict.energyDataMissing;
      energyDataHint.classList.toggle("is-empty", !hasEnergyData);
      energyDataHint.hidden = hasEnergyData;
    }

    if (totalPowerValue) {
      totalPowerValue.textContent = formatDisplayPower(totalPower);
    }

    if (totalStatusBadge) {
      totalStatusBadge.className = `led-badge ${hasEnergyData ? safety.level : "waiting"}`;
      totalStatusBadge.innerHTML = `<span class="led-dot"></span><span class="led-text">${hasEnergyData ? safety.label : dict.noDataStatus}</span>`;
    }

    if (totalInfo) {
      totalInfo.className = `status-explanation ${hasEnergyData ? safety.level : "waiting"}`;
      totalInfo.textContent = hasEnergyData
        ? safety.message
        : dict.noEnergyStatus;
      totalInfo.hidden = false;
    }

    if (safetyLegend) {
      safetyLegend.innerHTML = `
        <button class="safety-chip hemat ${hasEnergyData && safety.level === "hemat" ? "active" : ""}" type="button" data-safety-level="hemat">
          <span class="safety-chip-label">${dict.safety.safe.label}</span>
          <span class="safety-chip-value">${thresholdLabels.safe}</span>
        </button>
        <button class="safety-chip waspada ${hasEnergyData && safety.level === "waspada" ? "active" : ""}" type="button" data-safety-level="waspada">
          <span class="safety-chip-label">${dict.safety.warn.label}</span>
          <span class="safety-chip-value">${thresholdLabels.warn}</span>
        </button>
        <button class="safety-chip boros ${hasEnergyData && safety.level === "boros" ? "active" : ""}" type="button" data-safety-level="boros">
          <span class="safety-chip-label">${dict.safety.danger.label}</span>
          <span class="safety-chip-value">${thresholdLabels.danger}</span>
        </button>
      `;
    }

    if (hasEnergyData) showDailyProgressNotification(totalCost, settings);
  } catch (error) {
    if (totalInfo) {
      totalInfo.textContent = dict.failedTotal(error.message);
    }
  }
}
