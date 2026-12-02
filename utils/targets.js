function spendingProgress(spent, limit, projection = null) {
  const hasLimit = Number.isFinite(Number(limit)) && Number(limit) > 0;
  if (!hasLimit) return { status: 'not-configured', percent: null, remaining: null, projection };
  const amount = Math.max(0, Number(spent) || 0);
  return { status: amount > limit ? 'over' : projection !== null && projection > limit ? 'risk' : 'within-limit', percent: amount / limit * 100, remaining: Math.max(0, limit - amount), projection };
}

function savingProgress(baseline, actual, target, minimumDays = 7) {
  const enough = Number.isFinite(Number(baseline)) && Number(baseline) > 0 && Number.isFinite(Number(actual)) && Number.isFinite(Number(target)) && Number(target) > 0 && minimumDays >= 7;
  if (!enough) return { status: 'insufficient-baseline', saved: null, percent: null, remaining: null };
  const saved = Math.max(0, Number(baseline) - Number(actual));
  return { status: saved >= target ? 'achieved' : 'in-progress', saved, percent: saved / target * 100, remaining: Math.max(0, target - saved) };
}

module.exports = { spendingProgress, savingProgress };
