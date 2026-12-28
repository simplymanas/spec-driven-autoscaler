// Constraint from the spec: decides 10,000 services in under 1 second.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../src/plan.mjs';

test('10,000 services in under 1 second', () => {
  const readings = Array.from({ length: 10_000 }, (_, i) => ({
    service: `svc-${String(i).padStart(5, '0')}`,
    demand: (i * 7) % 200, headroom: 4, running: (i * 3) % 90, pending: i % 6,
    step: 1 + (i % 4), quota: 240, metricsAgeMinutes: i % 7,
  }));
  const start = performance.now();
  const result = plan(readings);
  const ms = performance.now() - start;
  assert.equal(result.summary.services, 10_000);
  assert.ok(ms < 1000, `took ${ms.toFixed(0)} ms`);
});
