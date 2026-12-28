// Properties P1–P5 of specs/autoscaler/spec.md, checked on random valid inputs.
// The examples in features/ cover cases people thought of; these cover the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { decide } from '../src/decide.mjs';

// Valid readings that pass every bad-data check, so the scaling logic is what gets tested.
const goodReading = fc.record({
  demand: fc.integer({ min: 0, max: 500 }),
  headroom: fc.integer({ min: 0, max: 100 }),
  running: fc.integer({ min: 0, max: 300 }),
  pending: fc.integer({ min: 0, max: 100 }),
  step: fc.integer({ min: 1, max: 16 }),
  quota: fc.integer({ min: 0, max: 600 }),
  metricsAgeMinutes: fc.integer({ min: 0, max: 5 }),
});

// Any valid reading, including the ones that raise an alert.
const anyValidReading = fc.record({
  demand: fc.integer({ min: 0, max: 500 }),
  headroom: fc.integer({ min: 0, max: 100 }),
  running: fc.integer({ min: -50, max: 300 }),
  pending: fc.integer({ min: 0, max: 100 }),
  step: fc.integer({ min: 1, max: 16 }),
  quota: fc.integer({ min: 0, max: 600 }),
  metricsAgeMinutes: fc.integer({ min: 0, max: 30 }),
});

// fast-check 5's fc.assert returns a Promise. Without await, a failing property
// still shows the test as passed. Every property test below awaits it.
const RUNS = { numRuns: 5000 };

test('P1: the addition is always a whole number of steps, and never negative', async () => {
  await fc.assert(fc.property(anyValidReading, (r) => {
    const { add } = decide(r);
    return add >= 0 && add % r.step === 0;
  }), RUNS);
});

test('P2: a positive addition never takes the service over quota', async () => {
  await fc.assert(fc.property(goodReading, (r) => {
    const { add } = decide(r);
    return add === 0 || r.running + r.pending + add <= r.quota;
  }), RUNS);
});

test('P3: a reading with an alert adds nothing', async () => {
  await fc.assert(fc.property(anyValidReading, (r) => {
    const { add, alert } = decide(r);
    return alert === null || add === 0;
  }), RUNS);
});

test('P4: higher demand never lowers the addition', async () => {
  await fc.assert(fc.property(goodReading, fc.integer({ min: 1, max: 200 }), (r, extra) => {
    const before = decide(r).add;
    const after = decide({ ...r, demand: r.demand + extra }).add;
    return after >= before;
  }), RUNS);
});

test('P5: we never over-provision by a full step', async () => {
  await fc.assert(fc.property(goodReading, (r) => {
    const need = r.demand + r.headroom - r.running - r.pending;
    const room = r.quota - r.running - r.pending;
    const uncapped = Math.ceil(need / r.step) * r.step;
    fc.pre(need > 0 && uncapped <= room); // only where R2 doesn't apply
    const { add } = decide(r);
    return add - need < r.step;
  }), RUNS);
});

test('the bad-data checks really do stop scaling (sanity check for P3)', () => {
  const r = { demand: 12, headroom: 2, running: 8, pending: 0, step: 4, quota: 40, metricsAgeMinutes: 9 };
  assert.deepEqual(decide(r), { add: 0, alert: 'STALE_METRICS' });
});
