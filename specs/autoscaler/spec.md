# Spec: scale-up decisions

Status: agreed (v1). Owner: platform product owner. Changes to this file need a reviewer from `.github/CODEOWNERS`.

This is the source of truth. The design (`design.md`), the feature files (`features/`) and the property tests (`test/properties.test.mjs`) all trace back to the rule and property IDs below. `npm run trace` fails if any ID has no check.

The services and numbers are illustrative.

## Problem

Every minute, an autoscaler decides how many worker instances to add to each service. Too few instances and the queue backs up until requests time out. Too many and we pay for machines that sit idle. Today a cron script scales on whatever the metrics API last returned, even when that was 20 minutes ago.

## Goal

For each service, decide how many instances to add in the next minute, so there's enough capacity for the forecast at the lowest cost, and never scale on metrics we can't trust.

## Non-goals

- Scaling down. A separate component removes instances, with its own rules for draining work.
- The load forecast. It's an input; another team owns the model.
- Launching instances. This component returns a decision; another system calls the cloud API.
- Choosing instance types or regions.
- Building the batch. Whatever collects the readings guarantees one reading per service. R7 is the backstop when it doesn't, not the owner of that guarantee.

## Inputs (one reading per service)

| Field | Meaning | Valid values |
|---|---|---|
| `service` | Service name | Non-empty text. Required in a batch. |
| `demand` | Instances needed for the forecast load over the next 10 minutes | Number ≥ 0 |
| `headroom` | Extra instances for a spike above the forecast | Number ≥ 0 |
| `running` | Healthy instances now | Any number. Negative means the metrics are wrong (R4). |
| `pending` | Instances already launching | Number ≥ 0 |
| `step` | Instances per launch group | Whole number ≥ 1 |
| `quota` | Most instances this service may run | Number ≥ 0 |
| `metricsAgeMinutes` | Minutes since the metrics were read | Number ≥ 0 |

## Output (one decision per reading)

- `add`: instances to add. Always a whole number of steps, possibly 0.
- `alert`: `null`, or one code from the rules below. A reading with an alert adds nothing.

## Rules

### R1 Cover the forecast, in whole launch steps

Need = demand + headroom − running − pending. If the need is 0 or less, add 0. Otherwise add the need rounded **up** to whole steps.

Example: demand 12, headroom 2, running 8, pending 0, step 4 → need 6 → 2 steps → add 8.

### R2 Never go over quota

Room = quota − running − pending. If the addition from R1 is larger than the room, add the room rounded **down** to whole steps (never below 0).

Example: need 13, room 7, step 2 → add 6, not 8.

### R3 Never scale on stale metrics

If the metrics are more than 5 minutes old, add 0 and raise `STALE_METRICS`.

### R4 Treat a negative instance count as bad metrics

If `running` is negative, add 0 and raise `BAD_METRICS`.

### R5 Never scale on invalid input

If a field is missing, isn't a number, or is outside the valid values above, add 0 and raise `INVALID_INPUT`.

The checks run in this order and the first one that matches wins: R5 (invalid input), R3 (stale metrics), R4 (bad metrics). So a reading raises only one alert, and the same input always raises the same one.

### R6 One bad service never blocks the others

In a batch, each service is decided on its own. A reading with an alert adds nothing; every other service is still decided. The output lists services in name order with a summary: services, services scaled, instances added, and a count per alert.

### R7 A service listed twice is ambiguous

If the same `service` appears more than once in a batch, every reading for it adds 0 with `DUPLICATE_SERVICE`. We don't guess which reading is right.

A `DUPLICATE_SERVICE` alert means the batch broke its guarantee (see Non-goals). Fixing it belongs upstream, not in this rule.

## Properties (must hold for every valid input, not just the examples)

### P1 The addition is always a whole number of steps, and never negative

### P2 A positive addition never takes the service over quota

running + pending + add ≤ quota whenever add > 0.

### P3 A reading with an alert adds nothing

### P4 Higher demand never lowers the addition

With every other input the same.

### P5 We never over-provision by a full step

When R2 doesn't apply and the need is positive, add − need < step.

## Constraints

- Pure function: no clock, network or database in the decision. Same input, same output.
- Runs on Node.js 22.12 or later with no runtime dependencies.
- Decides 10,000 services in under 1 second on a laptop.

## Change policy

- A person approves every change to this spec and to existing scenarios and tests.
- A coding agent may propose new scenarios, step definitions, tests and code. It may not change or delete an existing scenario, test or assertion without asking.
- CI enforces both points above: changing an existing line in this spec, a scenario or a test needs the `test-change-approved` label, added by a person, and a `Test change reason:` line in the PR that names the rule or property it changes. Adding a rule, scenario or test doesn't.
- Every rule and property keeps its ID. Retire an ID; don't reuse it.

## Open questions (not in v1)

- Should stale metrics fall back to the last decision instead of adding 0? Needs the on-call team's view on outage risk against cost.
- Planned events (a product launch, a big release) change the forecast but not this rule. Revisit if R2 binds often.
- Who owns the job that builds the batch, and gets `DUPLICATE_SERVICE` alerts? Until that's named, a broken batch raises alerts that nobody is responsible for fixing.
