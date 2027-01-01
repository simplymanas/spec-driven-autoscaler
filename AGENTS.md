# Rules for coding agents

Read these before changing anything.

## Order of work

1. Read `specs/autoscaler/spec.md`. It's the source of truth.
2. Read `specs/autoscaler/design.md` and `specs/autoscaler/tasks.md`.
3. Make `npm test` pass by changing `src/`.

## Never, without asking a person first

- Change `specs/autoscaler/spec.md`.
- Change or delete an existing scenario, `Examples` row, test or assertion in `features/` or `test/`. If a test looks wrong, stop and say why. Don't edit it to pass.
- Widen a threshold or tolerance (for example, 5 minutes to 10) to make a test pass.
- Add or remove the `test-change-approved` label, or fill in the `Test change reason:` line in a PR. Those are a person's approval. CI fails any change to an existing line in `specs/`, `features/`, `test/` or the checks without them.

## Allowed

- Add new scenarios, step definitions and tests for behaviour the spec already describes.
- Propose a spec change in your reply, with the rule ID it adds or changes.

## Checks on your own work

- Every `Then` step must assert something. A step with no assertion makes every scenario that uses it pass.
- Await async assertions. In fast-check 5, `fc.assert` returns a Promise: without `await`, a failing property still shows as passed.
- Tag every new scenario with its rule ID (`@R1`). Name every property test after its ID (`P1: ...`). `npm run trace` checks both.
- Keep `src/decide.mjs` and `src/plan.mjs` pure: no clock, file, network or randomness.
