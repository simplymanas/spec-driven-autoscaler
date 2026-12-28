#!/usr/bin/env node
// Decide a batch from a JSON file: node bin/plan.mjs examples/fleet.json
import { readFileSync } from 'node:fs';
import { plan } from '../src/plan.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node bin/plan.mjs <readings.json>');
  process.exit(2);
}

let readings;
try {
  readings = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(readings)) throw new Error('expected a JSON array of readings');
} catch (err) {
  console.error(`Can't read ${file}: ${err.message}`);
  process.exit(2);
}

const result = plan(readings);
const width = Math.max(7, ...result.services.map((s) => s.service.length));
console.log(`${'SERVICE'.padEnd(width)}  ${'ADD'.padStart(3)}  ALERT`);
for (const { service, add, alert } of result.services) {
  console.log(`${service.padEnd(width)}  ${String(add).padStart(3)}  ${alert ?? ''}`);
}
const { services, scaled, instances, alerts } = result.summary;
const alertText = Object.entries(alerts).map(([code, count]) => `${code} ${count}`).join(', ') || 'none';
console.log(`\n${services} services, ${scaled} scaled, ${instances} instances added. Alerts: ${alertText}`);
