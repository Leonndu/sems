const assert = require('assert');
const math = require('../utils/energyMath');

assert.strictEqual(math.energyFromPower(10, 8), 0.08);
assert(Math.abs(math.costFromEnergy(0.08, 1444.7) - 115.576) < 1e-9);
assert.deepStrictEqual(math.meterDelta(12.5, 12.7), { valid: true, reset: false, deltaKwh: 0.1999999999999993 });
assert.deepStrictEqual(math.meterDelta(12.7, 0.2), { valid: true, reset: true, deltaKwh: 0.2 });
assert.strictEqual(math.meterDelta(null, 0.2).reason, 'no-baseline');
assert.deepStrictEqual(math.safeMeterDelta(null, 25, { baseline: true }), { valid: true, baseline: true, reset: false, deltaKwh: 0 });
assert.deepStrictEqual(math.safeMeterDelta(25, 100, { deviceChanged: true }).deltaKwh, 0);
assert.deepStrictEqual(math.validateEnergyDelta(0.02, 10), { valid: true });
assert.deepStrictEqual(math.validateEnergyDelta(10, 1), { valid: false, reason: 'spike' });
assert.deepStrictEqual(math.validateEnergyDelta(1, 0), { valid: false, reason: 'duration' });
assert.strictEqual(math.monthProjection(100, 0, 31), null);
assert.strictEqual(math.monthProjection(100, 10, 31), 310);
assert.strictEqual(math.savingPotential(10, 2, 30, 1444.7).cost, 866.82);
console.log('energyMath tests passed');
