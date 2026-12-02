const TARIFF_PLANS = Object.freeze({
  '450_SUBSIDI': { label: '450 VA subsidi', tariffPerKwh: 415 },
  '900_SUBSIDI': { label: '900 VA subsidi', tariffPerKwh: 605 },
  '900_RTM': { label: '900 VA RTM', tariffPerKwh: 1352 },
  '1300': { label: '1.300 VA', tariffPerKwh: 1444.7 },
  '2200': { label: '2.200 VA', tariffPerKwh: 1444.7 },
  '3500_PLUS': { label: '3.500 VA ke atas', tariffPerKwh: 1699.53 },
});

function validateTariffConfig(plan, tariffPerKwh) {
  if (typeof tariffPerKwh === 'boolean' || tariffPerKwh === null || tariffPerKwh === undefined || (typeof tariffPerKwh === 'string' && tariffPerKwh.trim() === '')) return { valid: false, reason: 'tarif wajib berupa angka eksplisit' };
  if (typeof tariffPerKwh !== 'number' && typeof tariffPerKwh !== 'string') return { valid: false, reason: 'tipe tarif tidak valid' };
  const value = Number(tariffPerKwh);
  if (!Number.isFinite(value) || value < 0 || value > 100000) return { valid: false, reason: 'tarif harus finite dan berada pada 0..100000' };
  if (plan !== 'CUSTOM' && (!TARIFF_PLANS[plan] || value !== TARIFF_PLANS[plan].tariffPerKwh)) return { valid: false, reason: 'tarif tidak sesuai golongan' };
  return { valid: true, value };
}

function validTariff(tariff) {
  return tariff && validateTariffConfig('CUSTOM', tariff.tariffPerKwh).valid && tariff.effectiveFrom && Number.isFinite(new Date(tariff.effectiveFrom).getTime()) && (!tariff.effectiveUntil || Number.isFinite(new Date(tariff.effectiveUntil).getTime()) && new Date(tariff.effectiveUntil) > new Date(tariff.effectiveFrom));
}

function validateTariffHistory(history) {
  const issues = [];
  const validRows = Array.isArray(history) ? history.filter((row) => row && validTariff(row)) : [];
  if (!Array.isArray(history)) issues.push('history bukan array');
  if (validRows.length === 0) issues.push('tidak ada tarif valid');
  if (validRows.length !== (Array.isArray(history) ? history.length : 0)) issues.push('terdapat tarif invalid');
  for (let i = 0; i < validRows.length; i++) {
    const a = validRows[i];
    const aFrom = new Date(a.effectiveFrom).getTime();
    const aUntil = a.effectiveUntil ? new Date(a.effectiveUntil).getTime() : Infinity;
    for (let j = i + 1; j < validRows.length; j++) {
      const b = validRows[j];
      const bFrom = new Date(b.effectiveFrom).getTime();
      const bUntil = b.effectiveUntil ? new Date(b.effectiveUntil).getTime() : Infinity;
      if (aFrom === bFrom) issues.push('duplicate effective_from');
      if (aFrom < bUntil && bFrom < aUntil) issues.push('periode tarif overlap');
    }
  }
  return { valid: issues.length === 0, issues };
}

function tariffForTimestamp(history, timestamp) {
  if (!validateTariffHistory(history).valid) return null;
  const time = new Date(timestamp).getTime();
  if (!Number.isFinite(time)) return null;
  const matches = history.filter(validTariff).filter((tariff) => {
    const from = new Date(tariff.effectiveFrom).getTime();
    const until = tariff.effectiveUntil ? new Date(tariff.effectiveUntil).getTime() : Infinity;
    return Number.isFinite(from) && time >= from && time < until;
  }).sort((a, b) => new Date(b.effectiveFrom) - new Date(a.effectiveFrom));
  return matches[0] || null;
}

function costForIntervals(intervals, history) {
  return intervals.reduce((total, interval) => {
    const tariff = tariffForTimestamp(history, interval.timestamp);
    if (!tariff || !Number.isFinite(Number(interval.energyKwh)) || Number(interval.energyKwh) < 0) return total;
    return total + Number(interval.energyKwh) * Number(tariff.tariffPerKwh);
  }, 0);
}

function costCoverage(intervals, history) {
  if (!Array.isArray(intervals) || intervals.length === 0) return { valid: 0, invalid: 0, missingTariff: 0, complete: false };
  let valid = 0;
  let invalid = 0;
  let missingTariff = 0;
  for (const interval of intervals) {
    const energy = interval.energyKwh;
    if (energy === null || energy === undefined || typeof energy === 'boolean' || (typeof energy === 'string' && energy.trim() === '') || !Number.isFinite(Number(energy)) || Number(energy) < 0) { invalid++; continue; }
    if (tariffForTimestamp(history, interval.timestamp)) valid++;
    else missingTariff++;
  }
  return { valid, invalid, missingTariff, complete: valid > 0 && invalid === 0 && missingTariff === 0 };
}

function hasAmbiguousDailyInterval(intervals, history) {
  return intervals.some((interval) => {
    const start = new Date(interval.timestamp).getTime();
    if (!Number.isFinite(start)) return false;
    const end = interval.intervalEnd ? new Date(interval.intervalEnd).getTime() : start + 86400000;
    return history.some((tariff) => {
      const effective = new Date(tariff.effectiveFrom).getTime();
      return Number.isFinite(effective) && effective > start && effective < end;
    });
  });
}

module.exports = { TARIFF_PLANS, validateTariffConfig, validateTariffHistory, validTariff, tariffForTimestamp, costForIntervals, costCoverage, hasAmbiguousDailyInterval };
