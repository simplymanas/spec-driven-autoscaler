# Tasks: scale-up decisions v1

From `design.md`. Each task names the spec IDs it covers and how it's checked. Done means `npm test` passes and a person has reviewed the change.

| # | Task | Covers | Checked by | Status |
|---|---|---|---|---|
| 1 | Write the feature files from the spec's rules and examples, tagged with rule IDs, and their step definitions. Every `Then` step asserts | R1–R7 | `npm run trace`, review | Done |
| 2 | `validate.mjs`: field presence, type and range checks | R5 | `test/validate.test.mjs`, `@R5` scenarios | Done |
| 3 | `decide.mjs`: checks in spec order, then need, round up, cap at quota, round down | R1–R5 | `@R1`–`@R5` scenarios | Done |
| 4 | `plan.mjs`: duplicates, decide each service, sort, summary | R6, R7 | `@R6`, `@R7` scenarios | Done |
| 5 | Property tests | P1–P5 | `test/properties.test.mjs` | Done |
| 6 | CLI `bin/plan.mjs` and an example batch | (none) | `npm run example` | Done |
| 7 | Traceability script and CI workflow | All | `npm run trace` in CI | Done |
| 8 | Performance check: 10,000 services in under 1 s | Constraints | `test/performance.test.mjs` | Done |
| 9 | Test-change guard in CI, and branch protection on `main` requiring it | Change policy | `test/test-change-guard.test.mjs`, `test-guard` in CI | Done |
