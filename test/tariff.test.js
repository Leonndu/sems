const assert = require('assert');
const { TARIFF_PLANS, tariffForTimestamp, costForIntervals } = require('../utils/tariff');

assert.strictEqual(TARIFF_PLANS['900_SUBSIDI'].tariffPerKwh, 605);
assert.strictEqual(TARIFF_PLANS['900_RTM'].tariffPerKwh, 1352);
const history = [
  { tariffPlan: '1300', tariffPerKwh: 1000, effectiveFrom: '2026-01-01T00:00:00Z', effectiveUntil: '2026-01-15T00:00:00Z' },
  { tariffPlan: '1300', tariffPerKwh: 2000, effectiveFrom: '2026-01-15T00:00:00Z' },
];
assert.strictEqual(tariffForTimestamp(history, '2026-01-10T00:00:00Z').tariffPerKwh, 1000);
assert.strictEqual(tariffForTimestamp(history, '2026-01-20T00:00:00Z').tariffPerKwh, 2000);
assert.strictEqual(costForIntervals([
  { timestamp: '2026-01-10T00:00:00Z', energyKwh: 2 },
  { timestamp: '2026-01-20T00:00:00Z', energyKwh: 3 },
], history), 8000);
assert.strictEqual(tariffForTimestamp(history, '2026-01-20T00:00:00Z').tariffPerKwh, 2000);
console.log('tariff tests passed');
