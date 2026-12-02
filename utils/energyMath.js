function validMeter(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0;
}

function meterDelta(previous, current) {
  if (!validMeter(current)) return { valid: false, reason: 'invalid-current' };
  if (previous === null || previous === undefined) return { valid: false, reason: 'no-baseline' };
  if (!validMeter(previous)) return { valid: false, reason: 'invalid-baseline' };
  if (current < previous) return { valid: true, reset: true, deltaKwh: current };
  return { valid: true, reset: false, deltaKwh: current - previous };
}

function safeMeterDelta(previous, current, { baseline = false, deviceChanged = false } = {}) {
  if (baseline || deviceChanged) {
    return { valid: validMeter(current), baseline: true, reset: false, deltaKwh: 0 };
  }
  return meterDelta(previous, current);
}

function validateEnergyDelta(deltaKwh, durationSeconds, maxWatt = 10000) {
  if (![deltaKwh, durationSeconds, maxWatt].every(Number.isFinite) || deltaKwh < 0 || durationSeconds <= 0 || maxWatt < 0) {
    return { valid: false, reason: durationSeconds <= 0 ? 'duration' : 'invalid' };
  }
  const averageWatt = deltaKwh / (durationSeconds / 3600) * 1000;
  return averageWatt > maxWatt ? { valid: false, reason: 'spike' } : { valid: true };
}

function energyFromPower(powerW, durationHours) {
  const power = Number(powerW); const duration = Number(durationHours);
  if (!Number.isFinite(power) || !Number.isFinite(duration) || power < 0 || duration < 0) return null;
  return (power * duration) / 1000;
}

function costFromEnergy(energyKwh, tariffPerKwh) {
  if (!Number.isFinite(Number(energyKwh)) || !Number.isFinite(Number(tariffPerKwh)) || energyKwh < 0 || tariffPerKwh < 0) return null;
  return Number(energyKwh) * Number(tariffPerKwh);
}

function monthProjection(spent, observedDays, daysInMonth) {
  if (![spent, observedDays, daysInMonth].every(Number.isFinite) || spent < 0 || observedDays <= 0 || daysInMonth < observedDays) return null;
  return (spent / observedDays) * daysInMonth;
}

function savingPotential(powerW, reducedHoursPerDay, days, tariffPerKwh) {
  const energyKwh = energyFromPower(powerW, reducedHoursPerDay);
  if (energyKwh === null || !Number.isFinite(days) || days < 0) return null;
  const monthlyEnergyKwh = energyKwh * days;
  return { energyKwh: monthlyEnergyKwh, cost: costFromEnergy(monthlyEnergyKwh, tariffPerKwh) };
}

module.exports = { validMeter, meterDelta, safeMeterDelta, validateEnergyDelta, energyFromPower, costFromEnergy, monthProjection, savingPotential };
