// A batch of services: rules R6 and R7 of specs/autoscaler/spec.md.
import { decide } from './decide.mjs';

export function plan(readings) {
  // R7: find duplicate services before deciding anything (design D5).
  const seen = new Map();
  for (const reading of readings) {
    const name = reading?.service;
    seen.set(name, (seen.get(name) ?? 0) + 1);
  }

  // R6: each service on its own; a bad reading only affects itself.
  const decided = readings.map((reading) => {
    const service = reading?.service;
    if (typeof service !== 'string' || service.trim() === '') return { service: String(service ?? ''), add: 0, alert: 'INVALID_INPUT' };
    if (seen.get(service) > 1) return { service, add: 0, alert: 'DUPLICATE_SERVICE' };
    const { add, alert } = decide(reading);
    return { service, add, alert };
  });

  // Sorted by service name; a stable sort keeps duplicates in input order.
  decided.sort((a, b) => (a.service < b.service ? -1 : a.service > b.service ? 1 : 0));

  const summary = { services: decided.length, scaled: 0, instances: 0, alerts: {} };
  for (const { add, alert } of decided) {
    if (add > 0) { summary.scaled += 1; summary.instances += add; }
    if (alert) summary.alerts[alert] = (summary.alerts[alert] ?? 0) + 1;
  }
  return { services: decided, summary };
}
