if (window.Chart && window.ChartZoom) {
  Chart.register(window.ChartZoom);
}

/**
 * Konfigurasi zoom/pan seragam untuk semua chart.
 * - Rentang waktu dipilih melalui tombol 6 jam, 12 jam, 24 jam, atau semua.
 * - Klik-tahan + geser (drag) = pan/geser timeline ke kiri-kanan.
 * - Saat zoom, label sumbu waktu otomatis menyesuaikan (makin rapat = makin banyak label muncul).
 */
function buildZoomPlugin({ enableWheelZoom = false } = {}) {
  return {
    pan: {
      enabled: true,
      mode: "x",
      threshold: 2,
    },
    zoom: {
      pinch: { enabled: false },
      wheel: {
        enabled: enableWheelZoom,
        modifierKey: "ctrl",
        speed: 0.08,
      },
      mode: "x",
      onZoomComplete: ({ chart }) => {
        chart.options.scales.x.ticks.autoSkip = true;
        chart.options.scales.x.ticks.maxTicksLimit = 20;
        chart.update("none");
        updateTimelineSlider(chart.canvas, () => chart);
      },
    },
    limits: { x: { minRange: 3 } },
  };
}

/**
 * Ambil nomor hari (1-31) langsung dari string tanggal "YYYY-MM-DD..."
 * tanpa lewat `new Date().getDate()`, supaya tidak bergeser akibat
 * konversi timezone browser. Hasilnya selalu sesuai kalender asli
 * (28/29/30/31 hari tergantung bulan & tahun kabisat).
 */
function parseDayOfMonth(value) {
  const str = String(value || "");
  const match = str.match(/-(\d{2})(?:[T\s]|$)/);
  if (match) return Number(match[1]);
  const fallback = new Date(str);
  return Number.isNaN(fallback.getTime()) ? null : fallback.getDate();
}

function attachZoomReset(canvas, chartGetter) {
  if (!canvas || canvas.dataset.zoomResetBound) return;
  canvas.dataset.zoomResetBound = "1";
  canvas.addEventListener("dblclick", () => {
    const chart = chartGetter();
    chart?.resetZoom?.();
  });
}

function attachTrackpadTimelinePan(canvas, chartGetter) {
  if (!canvas || canvas.dataset.trackpadPanBound) return;
  canvas.dataset.trackpadPanBound = "1";

  let pendingDelta = 0;
  let rafId = 0;

  const applyPan = () => {
    rafId = 0;
    const chart = chartGetter();
    const xScale = chart?.scales?.x;
    const labels = chart?.data?.labels || [];
    if (!chart || !xScale || labels.length < 2) {
      pendingDelta = 0;
      return;
    }

    const min = Number.isFinite(xScale.min) ? xScale.min : 0;
    const max = Number.isFinite(xScale.max) ? xScale.max : labels.length - 1;
    const visibleRange = max - min;
    const isZoomed = visibleRange < labels.length - 1;
    if (!isZoomed) {
      pendingDelta = 0;
      return;
    }

    const step = Math.max(0.15, visibleRange / 18);
    const shift = (pendingDelta / 90) * step;
    pendingDelta = 0;

    let nextMin = min + shift;
    let nextMax = max + shift;
    if (nextMin < 0) {
      nextMax -= nextMin;
      nextMin = 0;
    }
    if (nextMax > labels.length - 1) {
      const overflow = nextMax - (labels.length - 1);
      nextMin -= overflow;
      nextMax = labels.length - 1;
    }

    chart.options.scales.x.min = Math.max(0, nextMin);
    chart.options.scales.x.max = Math.min(labels.length - 1, nextMax);
    chart.update("none");
    updateTimelineSlider(canvas, chartGetter);
  };

  canvas.addEventListener(
    "wheel",
    (event) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      const chart = chartGetter();
      const xScale = chart?.scales?.x;
      const labels = chart?.data?.labels || [];
      if (!xScale || labels.length < 2) return;

      const min = Number.isFinite(xScale.min) ? xScale.min : 0;
      const max = Number.isFinite(xScale.max) ? xScale.max : labels.length - 1;
      if (max - min >= labels.length - 1) return;

      event.preventDefault();
      pendingDelta += event.deltaX;
      if (!rafId) rafId = requestAnimationFrame(applyPan);
    },
    { passive: false },
  );
}

function getChartVisibleWindow(chart) {
  const xScale = chart?.scales?.x;
  const labels = chart?.data?.labels || [];
  if (!xScale || labels.length < 2) return null;

  const fullMin = 0;
  const fullMax = labels.length - 1;
  const min = Number.isFinite(xScale.min) ? xScale.min : fullMin;
  const max = Number.isFinite(xScale.max) ? xScale.max : fullMax;
  const range = Math.max(1, max - min);

  return {
    fullMin,
    fullMax,
    min,
    max,
    range,
    isZoomed: range < fullMax - fullMin,
  };
}

function updateTimelineSlider(canvas, chartGetter) {
  const controlsContainer =
    canvas?.closest(".chart-wrap") || canvas?.parentElement;
  const slider = controlsContainer?.querySelector(".chart-timeline-slider");
  if (!slider) return;

  const chart = chartGetter();
  const view = getChartVisibleWindow(chart);
  if (!view || !view.isZoomed) {
    slider.disabled = true;
    slider.value = "0";
    slider.max = "0";
    return;
  }

  const maxStart = Math.max(0, view.fullMax - view.range);
  slider.disabled = false;
  slider.max = String(maxStart);
  slider.step = "0.05";
  slider.value = String(Math.min(maxStart, Math.max(0, view.min)));
}

function attachTimelineSlider(canvas, chartGetter) {
  const wrap = canvas?.closest(".chart-wrap") || canvas?.parentElement;
  if (!wrap || wrap.querySelector(".chart-timeline-control")) return;

  const control = document.createElement("div");
  control.className = "chart-timeline-control";
  control.innerHTML = `
    <input class="chart-timeline-slider" type="range" min="0" max="0" value="0" step="0.05" disabled aria-label="Geser timeline grafik">
  `;
  wrap.appendChild(control);

  const slider = control.querySelector(".chart-timeline-slider");
  slider.addEventListener("input", () => {
    const chart = chartGetter();
    const view = getChartVisibleWindow(chart);
    if (!chart || !view || !view.isZoomed) return;

    const nextMin = Number(slider.value) || 0;
    chart.options.scales.x.min = nextMin;
    chart.options.scales.x.max = Math.min(view.fullMax, nextMin + view.range);
    chart.update("none");
  });

  setTimeout(() => updateTimelineSlider(canvas, chartGetter), 0);
}

function attachChartInteractions(canvas, chartGetter) {
  attachZoomReset(canvas, chartGetter);
  attachTrackpadTimelinePan(canvas, chartGetter);
  if (canvas?.closest(".history-report-section")) {
    canvas
      .closest(".chart-wrap")
      ?.querySelector(".chart-timeline-control")
      ?.remove();
  } else {
    attachTimelineSlider(canvas, chartGetter);
  }
  attachTimelineRangeButtons(canvas, chartGetter);
}

function setupScrollableChart(
  canvas,
  count,
  pxPerPoint,
  { mobileOnly = false } = {},
) {
  if (!canvas) return;
  let inner = canvas.closest(".chart-scroll-inner");
  let scroll = canvas.closest(".chart-scroll");
  if (!inner) {
    scroll = document.createElement("div");
    scroll.className = "chart-scroll";
    inner = document.createElement("div");
    inner.className = "chart-scroll-inner";
    canvas.parentNode.insertBefore(scroll, canvas);
    scroll.appendChild(inner);
    inner.appendChild(canvas);
  }

  inner.dataset.scrollPointCount = String(count);
  inner.dataset.scrollPointWidth = String(pxPerPoint);
  inner.dataset.scrollMobileOnly = String(mobileOnly);
  inner.syncResponsiveChartWidth = () => {
    const isMobile = window.matchMedia
      ? window.matchMedia("(max-width: 760px)").matches
      : window.innerWidth <= 760;
    const shouldScroll = !mobileOnly || isMobile;
    const minWidth = shouldScroll
      ? Math.round(
          Number(inner.dataset.scrollPointCount) *
            Number(inner.dataset.scrollPointWidth),
        )
      : 0;
    inner.style.minWidth = `${minWidth}px`;
    scroll.nextElementSibling?.syncScrollbar?.();
  };

  if (inner.dataset.scrollResizeBound !== "1") {
    inner.dataset.scrollResizeBound = "1";
    window.addEventListener(
      "resize",
      () => inner.syncResponsiveChartWidth?.(),
      { passive: true },
    );
  }
  inner.syncResponsiveChartWidth();
  attachPersistentChartScrollbar(scroll, inner);
}

function attachPersistentChartScrollbar(scroll, inner) {
  if (!scroll || !inner) return;

  let scrollbar = scroll.nextElementSibling;
  if (!scrollbar?.classList.contains("chart-scrollbar")) {
    scrollbar = document.createElement("div");
    scrollbar.className = "chart-scrollbar";
    scrollbar.setAttribute("role", "scrollbar");
    scrollbar.setAttribute("aria-orientation", "horizontal");
    scrollbar.setAttribute("aria-label", "Geser grafik secara horizontal");
    scrollbar.setAttribute("tabindex", "0");
    scrollbar.innerHTML =
      '<span class="chart-scrollbar-thumb" aria-hidden="true"></span>';
    scroll.insertAdjacentElement("afterend", scrollbar);
  }

  if (scrollbar.dataset.bound === "1") {
    scrollbar.syncScrollbar?.();
    return;
  }
  scrollbar.dataset.bound = "1";

  const thumb = scrollbar.querySelector(".chart-scrollbar-thumb");
  let dragging = false;
  let dragOffset = 0;

  const getScrollMetrics = () => ({
    maxScroll: Math.max(0, scroll.scrollWidth - scroll.clientWidth),
    maxThumb: Math.max(0, scrollbar.clientWidth - thumb.offsetWidth),
  });

  const syncScrollbar = () => {
    const maxScroll = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
    scrollbar.hidden = maxScroll === 0;
    if (!maxScroll) {
      scrollbar.setAttribute("aria-valuemin", "0");
      scrollbar.setAttribute("aria-valuemax", "0");
      scrollbar.setAttribute("aria-valuenow", "0");
      return;
    }

    const trackWidth = scrollbar.clientWidth;
    const contentWidth = scroll.scrollWidth;
    const thumbWidth = Math.min(
      trackWidth,
      Math.max(36, (trackWidth * scroll.clientWidth) / contentWidth),
    );
    thumb.style.width = `${thumbWidth}px`;

    const { maxThumb } = getScrollMetrics();
    const thumbLeft = maxScroll
      ? (scroll.scrollLeft / maxScroll) * maxThumb
      : 0;
    thumb.style.transform = `translateX(${thumbLeft}px)`;
    scrollbar.setAttribute("aria-valuemin", "0");
    scrollbar.setAttribute("aria-valuemax", String(maxScroll));
    scrollbar.setAttribute(
      "aria-valuenow",
      String(Math.round(scroll.scrollLeft)),
    );
  };
  scrollbar.syncScrollbar = syncScrollbar;

  const moveThumbTo = (clientX) => {
    const trackRect = scrollbar.getBoundingClientRect();
    const { maxScroll, maxThumb } = getScrollMetrics();
    if (!maxScroll || !maxThumb) return;

    const thumbLeft = Math.min(
      maxThumb,
      Math.max(0, clientX - trackRect.left - dragOffset),
    );
    scroll.scrollLeft = (thumbLeft / maxThumb) * maxScroll;
  };

  scrollbar.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const thumbRect = thumb.getBoundingClientRect();
    const onThumb = event.target === thumb || thumb.contains(event.target);
    dragOffset = onThumb
      ? event.clientX - thumbRect.left
      : thumb.offsetWidth / 2;
    dragging = true;
    scrollbar.classList.add("is-dragging");
    scrollbar.setPointerCapture?.(event.pointerId);
    if (!onThumb) moveThumbTo(event.clientX);
    event.preventDefault();
  });

  scrollbar.addEventListener("pointermove", (event) => {
    if (dragging) moveThumbTo(event.clientX);
  });

  const stopDragging = () => {
    dragging = false;
    scrollbar.classList.remove("is-dragging");
  };
  scrollbar.addEventListener("pointerup", stopDragging);
  scrollbar.addEventListener("pointercancel", stopDragging);

  scrollbar.addEventListener("keydown", (event) => {
    const step = Math.max(80, scroll.clientWidth * 0.1);
    if (event.key === "ArrowLeft") scroll.scrollBy({ left: -step });
    else if (event.key === "ArrowRight") scroll.scrollBy({ left: step });
    else if (event.key === "PageUp")
      scroll.scrollBy({ left: -scroll.clientWidth });
    else if (event.key === "PageDown")
      scroll.scrollBy({ left: scroll.clientWidth });
    else if (event.key === "Home") scroll.scrollTo({ left: 0 });
    else if (event.key === "End") scroll.scrollTo({ left: scroll.scrollWidth });
    else return;
    event.preventDefault();
  });

  scroll.addEventListener("scroll", syncScrollbar, { passive: true });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(syncScrollbar);
    observer.observe(scroll);
    observer.observe(inner);
  }
  window.addEventListener("resize", syncScrollbar, { passive: true });
  requestAnimationFrame(syncScrollbar);
}

const SCROLL_LAYOUT = { padding: { left: 8, right: 28, top: 8, bottom: 4 } };

function attachTimelineRangeButtons(canvas, chartGetter) {
  const wrap = canvas?.closest(".chart-wrap") || canvas?.parentElement;
  if (!wrap) return;

  const existingControls = [...wrap.querySelectorAll(".chart-range-controls")];
  const existingControl = existingControls.shift();
  existingControls.forEach((control) => control.remove());
  if (existingControl) {
    wrap.prepend(existingControl);
    existingControl.setAttribute("aria-label", t().chartRangeLabel);
    existingControl.querySelectorAll("[data-chart-range]").forEach((button) => {
      const range = button.dataset.chartRange;
      button.textContent =
        range === "all" ? t().chartRangeAll : t().chartRangeHours(range);
      button.title = t().chartRangeTooltip(range);
    });
    return;
  }

  const controls = document.createElement("div");
  controls.className = "chart-range-controls";
  controls.setAttribute("aria-label", t().chartRangeLabel);
  const ranges = ["6", "12", "24"];
  controls.innerHTML = ranges
    .map(
      (range) =>
        `<button type="button" data-chart-range="${range}" title="${t().chartRangeTooltip(range)}">${range === "all" ? t().chartRangeAll : t().chartRangeHours(range)}</button>`,
    )
    .join("");
  wrap.prepend(controls);
  controls.addEventListener("click", (event) => {
    const button = event.target.closest("[data-chart-range]");
    if (!button) return;
    const chart = chartGetter();
    const labels = chart?.data?.labels || [];
    if (!chart || labels.length < 2) return;
    const range = button.dataset.chartRange;
    const hours = range === "all" ? null : Number(range);
    chart.$selectedHours = hours;
    chart.options.scales.x.min = 0;
    chart.options.scales.x.max =
      hours === null ? undefined : Math.min(labels.length, hours + 1) - 1;
    chart.update("none");
    controls
      .querySelectorAll("button")
      .forEach((item) => item.classList.toggle("active", item === button));
    updateTimelineSlider(canvas, chartGetter);
  });
  const initialRange = chartGetter()?.$selectedHours;
  const initialButton =
    controls.querySelector(`[data-chart-range="${initialRange || "all"}"]`) ||
    controls.querySelector('[data-chart-range="all"]') ||
    controls.lastElementChild;
  initialButton?.classList.add("active");
}

// Auto-detect: lokal pakai localhost:3000, hosting pakai domain yang sama
