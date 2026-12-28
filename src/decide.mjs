// The decision for one service: rules R1–R5 of specs/autoscaler/spec.md,
// checked in the order the spec gives (design section 5).
import { validate } from './validate.mjs';

export const MAX_METRICS_AGE_MINUTES = 5; // R3

export function decide(reading) {
  // Bad data first: never scale on input we can't trust.
  if (validate(reading).length > 0) return { add: 0, alert: 'INVALID_INPUT' };              // R5
  const { demand, headroom, running, pending, step, quota, metricsAgeMinutes } = reading;
  if (metricsAgeMinutes > MAX_METRICS_AGE_MINUTES) return { add: 0, alert: 'STALE_METRICS' }; // R3
  if (running < 0) return { add: 0, alert: 'BAD_METRICS' };                                  // R4

  const need = demand + headroom - running - pending;                                      // R1
  if (need <= 0) return { add: 0, alert: null };
  let add = Math.ceil(need / step) * step;                                                 // R1: round up

  const room = quota - running - pending;                                                  // R2
  if (add > room) add = Math.max(0, Math.floor(room / step) * step);                       // R2: round down
  return { add, alert: null };
}
