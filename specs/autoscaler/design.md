# Design: scale-up decisions

Status: approved (v1). Implements `spec.md` v1. Where this document and the spec disagree, the spec wins, and this document gets fixed.

## 1. Context

The spec says *what* the scale-up decision must do. This document says *how* we'll build it, what we considered and rejected, and how we'll know it works. It's written before the code, so a reviewer (or a coding agent) can challenge the approach while changes are still cheap.

## 2. Scope

In scope: the decision for one service (`decide`), input validation, the batch of services (`plan`), and a command-line tool for running a batch from a JSON file.

Out of scope (from the spec's non-goals): scaling down, the forecast, launching instances, and instance types.

## 3. Architecture

```
                 ┌──────────────────────────────────────────┐
  fleet.json ───▶│ bin/plan.mjs   (CLI: read file, print)   │──▶ table + summary
                 └───────────────────┬──────────────────────┘
                                     │ readings[]
                 ┌───────────────────▼──────────────────────┐
                 │ src/plan.mjs   (batch: R6, R7)           │
                 │   find duplicate services, decide each,  │
                 │   sort by name, build the summary        │
                 └───────────────────┬──────────────────────┘
                                     │ one reading
                 ┌───────────────────▼──────────────────────┐
                 │ src/decide.mjs   (decision: R1–R5)       │
                 │   validate → stale → negative →          │
                 │   need → round up → cap → round down     │
                 └───────────────────┬──────────────────────┘
                                     │
                 ┌───────────────────▼──────────────────────┐
                 │ src/validate.mjs   (R5: field checks)    │
                 └──────────────────────────────────────────┘
```

Three layers, and only the outer one does I/O. `decide` and `plan` are pure functions. That's what makes the spec testable: a scenario is an input and an expected output, with nothing to mock.

## 4. Data model

Reading (all numbers are plain JavaScript numbers):

```js
{ service, demand, headroom, running, pending, step, quota, metricsAgeMinutes }
```

Decision:

```js
{ add: number, alert: null | 'INVALID_INPUT' | 'STALE_METRICS' | 'BAD_METRICS' | 'DUPLICATE_SERVICE' }
```

Batch result:

```js
{
  services: [{ service, add, alert }],     // sorted by service name
  summary: { services, scaled, instances, alerts: { STALE_METRICS: 2, ... } }
}
```

Alert codes are strings, not numbers or exceptions, so they read the same in the spec, the feature files, the logs and the output.

## 5. The decision, step by step

```
1. validate(reading)            → INVALID_INPUT            (R5)
2. metricsAgeMinutes > 5        → STALE_METRICS            (R3)
3. running < 0                  → BAD_METRICS              (R4)
4. need = demand + headroom − running − pending
   need ≤ 0                     → add 0, no alert          (R1)
5. add = ceil(need / step) × step                          (R1)
6. room = quota − running − pending
   add > room                   → add = max(0, floor(room / step) × step)   (R2)
```

The threshold (5 minutes) is an exported constant, named after the spec's wording, so a reviewer can find it.

## 6. Decisions

### D1 A pure function, not a service

- **Chosen:** a library function, called by whatever runs the scaling loop.
- **Rejected:** an HTTP service. It adds deployment, auth and retries, and none of the rules need them.
- **Consequence:** the scenarios run in milliseconds with no setup, and any scheduler can call the function. `test/purity.test.mjs` fails if anything in `src/` imports a network, file or package module, so a task that brings the service back fails CI.

### D2 Bad data returns an alert, not an exception

- **Chosen:** `{ add: 0, alert: 'STALE_METRICS' }`.
- **Rejected:** throwing. One stale reading would stop the batch, which breaks R6, and every caller would need a try/catch to get the same result.
- **Consequence:** bad data is a normal, countable outcome, and it shows up in the summary.

### D3 Round up for demand, round down for quota

- **Chosen:** R1 rounds up, so we never under-provision by part of a step. R2 rounds down, so the cap always fits.
- **Rejected:** round to the nearest step. It can under-provision (a backed-up queue) or ask for more than the quota, which the cloud API rejects.
- **Consequence:** property P5 bounds the overshoot to less than one step.

### D4 Validation is a separate module with no business rules

- **Chosen:** `validate.mjs` checks types and ranges only. Business rules stay in `decide.mjs`.
- **Rejected:** checking inside `decide`. Mixing "is this a number?" with "are these metrics stale?" made the order of checks hard to read.
- **Consequence:** `BAD_METRICS` is a business rule (R4), so `validate` accepts a negative `running`.

### D5 Duplicates are decided in the batch, not per reading

- **Chosen:** `plan` finds duplicate services before deciding any reading.
- **Rejected:** "last one wins". It silently drops data, and the spec says not to guess (R7).
- **Note:** `plan` detects duplicates; it doesn't prevent them. One reading per service is the batch builder's guarantee (spec non-goals), and who owns that is still an open question.

## 7. Testing strategy

| Layer | Tool | What it proves | Where |
|---|---|---|---|
| Acceptance examples | Cucumber (Gherkin) | Each rule R1–R7 with real numbers an on-call engineer can read | `features/*.feature` |
| Properties | fast-check | P1–P5 hold for thousands of random valid inputs | `test/properties.test.mjs` |
| Validation | node:test | Each field's edge cases for R5 | `test/validate.test.mjs` |
| Traceability | script | Every R has a tagged scenario; every P has a property test | `scripts/check-traceability.mjs` |
| Performance | node:test | 10,000 services in under 1 s | `test/performance.test.mjs` |
| Purity | node:test | D1 and the constraints: `src/` imports only its own modules; no clock, randomness or runtime dependencies | `test/purity.test.mjs` |
| Test changes | CI (`test-guard`) | Existing scenarios and tests change only with a person's label and a reason naming the rule | `scripts/check-test-changes.mjs`, `test/test-change-guard.test.mjs` |

Why both examples and properties: the examples are where people agree on behaviour, because "8 running, need 6, add 8" is something a person can check by eye. But examples only cover the inputs someone thought of. The properties cover the rest: a random input that adds 5 instances when the step is 4 fails P1 even though no scenario asked about it.

Every scenario is tagged with its rule ID (`@R1`). `npm run trace` reads the IDs from `spec.md` and fails if a rule has no scenario or a property has no test. So adding a rule to the spec without a check breaks the build.

## 8. Working with a coding agent

The agent works from this folder, in this order: `spec.md`, then `design.md`, then `tasks.md`. `AGENTS.md` holds the rules it follows:

- Make `npm test` pass by changing `src/`, never by changing an existing scenario, test or assertion.
- New behaviour starts with a spec change that a person approves.
- Step definitions must assert something. Reviewers check every new step.

`.github/CODEOWNERS` names a person as reviewer for `specs/`, `features/` and `test/`. It only blocks a merge when branch protection requires code-owner review, and on a one-person repo the author can't be the required reviewer, so there it's a prompt for review rather than a gate.

The gate that does work on one-person repos is `.github/workflows/test-guard.yml`. A PR that changes or deletes an existing line in `specs/`, `features/`, `test/` or the checks fails unless a person added the `test-change-approved` label and the PR description gives a `Test change reason:` that names a spec ID. A label added before the latest push doesn't count, and a new push removes it. The reason names the rule so that, months later, a changed test can be traced to the spec change that moved it.

Branch protection on `main` requires the guard and the tests to pass, with admins included. Required checks, unlike required code-owner review, work on a one-person repo.

## 9. Risks

| Risk | Mitigation |
|---|---|
| A hollow step definition makes scenarios pass without checking anything | Review every new step; the property tests check the same code independently |
| The spec and the code drift apart | Traceability check in CI; changing an existing spec line needs a person's label and a reason naming the rule (`test-guard`) |
| An agent edits a test to make it pass | `test-guard` fails the PR unless a person adds the label and the reason; branch protection makes that a gate |
| The forecast is wrong | Out of scope, but headroom absorbs normal error, and R2 caps the cost |
| Thresholds change (e.g. 10 minutes instead of 5) | One constant, one scenario, one spec line; the PR shows all three |

## 10. Rollout (illustrative)

1. Shadow mode: run next to the cron script for two weeks and compare decisions service by service.
2. Investigate every difference. Each one is either a script bug or a missing rule in the spec.
3. Switch on for a few low-risk services, then the rest.

## 11. Open questions

Carried from the spec: what to do on stale metrics, and planned events. Neither blocks v1.
