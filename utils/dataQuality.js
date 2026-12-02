const DEFAULT_STALE_SECONDS = 120;

function staleSeconds() {
  const value = Number(process.env.SEMS_STALE_SECONDS || DEFAULT_STALE_SECONDS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_STALE_SECONDS;
}

function classifyReading(reading, now = new Date()) {
  if (!reading || reading.reading_created_at === null || reading.reading_created_at === undefined) return 'unavailable';
  const timestamp = new Date(reading.reading_created_at).getTime();
  if (!Number.isFinite(timestamp)) return 'invalid';
  if (timestamp > now.getTime() + 5000) return 'invalid';
  return now.getTime() - timestamp <= staleSeconds() * 1000 ? 'online' : 'stale';
}

function classifyDevice(lastSeen, now = new Date()) {
  if (!lastSeen) return 'unavailable';
  const timestamp = new Date(lastSeen).getTime();
  if (!Number.isFinite(timestamp) || timestamp > now.getTime() + 5000) return 'invalid';
  const age = now.getTime() - timestamp;
  if (age <= staleSeconds() * 500) return 'online';
  if (age <= staleSeconds() * 1000) return 'warning';
  return 'offline';
}

module.exports = { DEFAULT_STALE_SECONDS, staleSeconds, classifyReading, classifyDevice };
