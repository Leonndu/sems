const assert = require('assert');
const { classifyReading, classifyDevice } = require('../utils/dataQuality');
const now = new Date('2026-10-15T05:00:00.000Z');
assert.strictEqual(classifyReading({ reading_created_at: '2026-10-15T04:59:30.000Z' }, now), 'online');
assert.strictEqual(classifyReading({ reading_created_at: '2026-10-15T04:56:00.000Z' }, now), 'stale');
assert.strictEqual(classifyReading({}, now), 'unavailable');
assert.strictEqual(classifyDevice('2026-10-15T04:59:30.000Z', now), 'online');
assert.strictEqual(classifyDevice(null, now), 'unavailable');
console.log('dataQuality tests passed');
