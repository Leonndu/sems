function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts = [];

  if (hours > 0)
    parts.push(
      `${hours} ${hours === 1 ? t().durationHour : t().durationHours}`,
    );
  if (minutes > 0 || hours > 0)
    parts.push(
      `${minutes} ${minutes === 1 ? t().durationMinute : t().durationMinutes}`,
    );
  parts.push(
    `${secs} ${secs === 1 ? t().durationSecond : t().durationSeconds}`,
  );

  return parts.join(" ");
}

function durationProgressLevel(seconds) {
  const duration = Math.max(0, Number(seconds) || 0);
  if (duration < 8 * 60 * 60) return "short";
  if (duration <= 16 * 60 * 60) return "medium";
  return "long";
}

function updateDurationProgress(progress, seconds) {
  if (!progress) return;
  const percent = Math.min(
    100,
    (Math.max(0, Number(seconds) || 0) / 86400) * 100,
  );
  progress.classList.remove("is-short", "is-medium", "is-long");
  progress.classList.add(`is-${durationProgressLevel(seconds)}`);
  progress.setAttribute("aria-valuenow", String(Math.round(percent)));
  const fill = progress.querySelector(".relay-duration-progress-fill");
  if (fill) fill.style.width = `${percent}%`;
}

function formatClock(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString(t().locale, {
    dateStyle: "short",
    timeStyle: "medium",
  });
}
