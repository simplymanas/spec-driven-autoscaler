# Spec-driven development: a worked example

A small, complete example of **spec-driven development** (SDD) with **BDD**: one rule taken from a written spec, through a design document and Gherkin scenarios, to code, property tests and a CI check that keeps the spec and the tests in step.

The rule: every minute, an autoscaler decides how many instances to add to each service. Too few and the queue backs up; too many and you pay for idle machines; and never scale on metrics you can't trust. The services and numbers are illustrative.

```sh
npm install
npm test          # traceability check, then 15 Gherkin scenarios, then the unit and property tests
npm run example   # decide a sample batch of services
```

Needs Node.js 22.12 or later.

## Read it in this order

| Step | File | What it's for |
|---|---|---|
| 1. Spec | [specs/autoscaler/spec.md](specs/autoscaler/spec.md) | What and why: goal, non-goals, inputs, rules R1–R7, properties P1–P5, constraints, who may change what |
| 2. Design | [specs/autoscaler/design.md](specs/autoscaler/design.md) | How: architecture, data model, decisions with rejected alternatives, testing strategy, risks |
| 3. Tasks | [specs/autoscaler/tasks.md](specs/autoscaler/tasks.md) | The work, each task tied to spec IDs and a check |
| 4. Scenarios | [features/](features/) | The spec's examples in Gherkin, each tagged with its rule (`@R1` ... `@R7`) |
| 5. Code | [src/](src/) | `validate.mjs` (R5), `decide.mjs` (R1–R5), `plan.mjs` (R6, R7) |
| 6. Properties | [test/properties.test.mjs](test/properties.test.mjs) | P1–P5 on thousands of random inputs (fast-check) |
| 7. Traceability | [scripts/check-traceability.mjs](scripts/check-traceability.mjs) | Fails if a rule has no scenario or a property has no test |
| 8. Test-change guard | [.github/workflows/test-guard.yml](.github/workflows/test-guard.yml), [scripts/check-test-changes.mjs](scripts/check-test-changes.mjs) | Fails a PR that changes the existing spec, scenarios or tests without a person's approval (see below) |

## What each layer catches

Try these yourself:

- **Delete the stale-metrics check** in `src/decide.mjs` (the `STALE_METRICS` line). Three scenarios fail, including "Metrics older than 5 minutes block scaling".
- **Remove `Math.max(0, ...)`** from the quota cap. All 15 scenarios still pass. Properties P1 and P4 fail. P1's counterexample: a service already over quota is told to add -1 instances.
- **Add `### R8 ...` to the spec** without a scenario. `npm run trace` fails: `R8 is in the spec but no scenario is tagged @R8`.

Examples are where people agree on behaviour. Properties cover the inputs nobody wrote an example for. The traceability check stops the spec from quietly getting ahead of the tests.

## Working with a coding agent

[AGENTS.md](AGENTS.md) holds the rules (Claude Code reads it through [CLAUDE.md](CLAUDE.md)). In short: the spec, existing scenarios and existing tests are fixed unless a person agrees; make the tests pass by changing `src/`. [.github/CODEOWNERS](.github/CODEOWNERS) names a reviewer for `specs/`, `features/` and `test/`; turn on branch protection with code-owner review to make that a gate.

That gate doesn't work on a one-person repo, so CI adds one that does. [test-guard](.github/workflows/test-guard.yml) fails a pull request that changes or deletes an existing line in `specs/`, `features/`, `test/` or the checks themselves, unless:

- a person (not a bot, not an app) added the `test-change-approved` label, and
- the PR description has a line like `Test change reason: R3 on-call asked for 10 minutes, not 5`, naming a rule or property the spec has. (A change to the checks alone needs a reason but no ID.)

Adding rules, scenarios and tests needs no label. A label added before the latest push doesn't count, and a new push takes it off, so the approval always covers the latest diff. (The time check matters on PRs from forks, where the workflow can't remove labels.) The guard runs from the base branch's copy, so a PR can't weaken the check that judges it. What it can't tell apart: an agent using your own GitHub token looks like you. Keep the agent's token unable to edit labels, or run it as its own account.

A failing check only blocks a merge if branch protection requires it. Here, `main` requires `guard`, `test (22)` and `test (24)` to pass, with admins included, and allows no force-pushes. Without that, the guard is a red mark you can merge past.

## Already have Cucumber scenarios?

They're the examples half of a spec already. What Gherkin can't hold: properties that hold for every input, data-quality rules, constraints, non-goals and the change policy. Put those in a `spec.md` next to the features, give each rule an ID, and tag the scenarios.

## Licence

MIT. Written by Manas Dash ([@simplymanas](https://github.com/simplymanas)).
