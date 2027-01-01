import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, lastLabelEvent, reasonFrom, specIdsFrom, touchedLines } from '../scripts/test-change-guard.mjs';

const diff = `diff --git a/features/scale-up.feature b/features/scale-up.feature
--- a/features/scale-up.feature
+++ b/features/scale-up.feature
@@ -40 +40 @@
-    Then the decision adds 0 instances
+    Then the decision adds 2 instances
diff --git a/test/validate.test.mjs b/test/validate.test.mjs
--- a/test/validate.test.mjs
+++ b/test/validate.test.mjs
@@ -3,0 +4,2 @@
+test('a new test', () => {});
+
diff --git a/src/decide.mjs b/src/decide.mjs
--- a/src/decide.mjs
+++ b/src/decide.mjs
@@ -1 +1 @@
-export const MAX_METRICS_AGE_MINUTES = 5;
+export const MAX_METRICS_AGE_MINUTES = 10;
diff --git a/test/performance.test.mjs b/test/performance.test.mjs
deleted file mode 100644
--- a/test/performance.test.mjs
+++ /dev/null
@@ -1,2 +0,0 @@
-test('10,000 services in under a second', () => {});
-
diff --git a/scripts/check-traceability.mjs b/scripts/check-traceability.mjs
--- a/scripts/check-traceability.mjs
+++ b/scripts/check-traceability.mjs
@@ -30 +29,0 @@
---- a removed line that looks like a header
`;

const person = { event: 'labeled', label: { name: 'test-change-approved' }, actor: { login: 'simplymanas', type: 'User' }, performed_via_github_app: null };
const specIds = specIdsFrom('### R1 Add enough\n### R3 Never scale on stale metrics\n### P1 Whole steps\n');
const touched = touchedLines(diff);

test('touchedLines finds changed and deleted lines in features/, test/ and the checks', () => {
  assert.deepEqual(touched.map((t) => t.file), [
    'features/scale-up.feature',
    'test/performance.test.mjs',
    'scripts/check-traceability.mjs',
  ]);
  assert.equal(touched[0].text, 'Then the decision adds 0 instances');
  assert.equal(touched[2].text, '--- a removed line that looks like a header');
});

test('touchedLines ignores added lines, blank lines and src/', () => {
  assert.equal(touched.some((t) => t.file.startsWith('src/')), false);
  assert.equal(touched.some((t) => t.text === ''), false);
  assert.equal(touched.some((t) => t.text.includes('a new test')), false);
});

test('adding tests needs no approval', () => {
  assert.deepEqual(evaluate({ touched: [], labelEvent: null, reason: '', specIds }), []);
});

test('changing a test without the label fails', () => {
  const problems = evaluate({ touched, labelEvent: null, reason: 'R3 on-call asked for 10 minutes, not 5', specIds });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /must add the 'test-change-approved' label/);
});

test('the label added by a person, with a reason naming a spec ID, passes', () => {
  assert.deepEqual(evaluate({ touched, labelEvent: person, reason: 'R3 on-call asked for 10 minutes, not 5', specIds }), []);
});

test('the label added by a bot or through an app fails', () => {
  const bot = { ...person, actor: { login: 'github-actions[bot]', type: 'Bot' } };
  const app = { ...person, performed_via_github_app: { name: 'some-agent' } };
  assert.match(evaluate({ touched, labelEvent: bot, reason: 'R3 on-call asked for 10 minutes', specIds })[0], /not a person/);
  assert.match(evaluate({ touched, labelEvent: app, reason: 'R3 on-call asked for 10 minutes', specIds })[0], /through the some-agent app/);
});

test('the reason must name an ID the spec has, and say why', () => {
  const check = (reason) => evaluate({ touched, labelEvent: person, reason, specIds });
  assert.match(check('')[0], /Test change reason: R3/);
  assert.match(check('approved')[0], /must start with the rule or property ID/);
  assert.match(check('R9 because reasons')[0], /the spec has no R9/);
  assert.match(check('R3')[0], /Say why after R3/);
});

test('reasonFrom reads the line from a PR description', () => {
  assert.equal(reasonFrom('## What changed\r\n\r\nTest change reason: R3 on-call asked for 10\r\n'), 'R3 on-call asked for 10');
  assert.equal(reasonFrom('Test change reason:\nnext line'), '');
  assert.equal(reasonFrom(null), '');
});

test('lastLabelEvent ignores a label that was taken off again', () => {
  const off = { ...person, event: 'unlabeled' };
  const other = { ...person, label: { name: 'bug' } };
  assert.equal(lastLabelEvent([person, off]), null);
  assert.equal(lastLabelEvent([off, person, other]), person);
});

test('a label added before the latest push fails, one added after passes', () => {
  const labelled = { ...person, created_at: '2026-12-28T10:00:00Z' };
  const reason = 'R3 on-call asked for 10 minutes, not 5';
  const stale = evaluate({ touched, labelEvent: labelled, reason, specIds, pushedAt: '2026-12-28T10:05:00Z' });
  assert.equal(stale.length, 1);
  assert.match(stale[0], /before the latest push at 2026-12-28T10:05:00Z/);
  assert.deepEqual(evaluate({ touched, labelEvent: labelled, reason, specIds, pushedAt: '2026-12-28T09:55:00Z' }), []);
});

const specDiff = `diff --git a/specs/autoscaler/spec.md b/specs/autoscaler/spec.md
--- a/specs/autoscaler/spec.md
+++ b/specs/autoscaler/spec.md
@@ -60 +60 @@
-Metrics older than 5 minutes block scaling.
+Metrics older than 10 minutes block scaling.
@@ -70,0 +71 @@
+### R8 A new rule
`;

test('changing an existing spec line needs the label and a reason naming the rule; adding one does not', () => {
  const specTouched = touchedLines(specDiff);
  assert.deepEqual(specTouched, [{ file: 'specs/autoscaler/spec.md', text: 'Metrics older than 5 minutes block scaling.' }]);
  assert.match(evaluate({ touched: specTouched, labelEvent: person, reason: 'widened', specIds })[0], /must start with the rule or property ID/);
  assert.deepEqual(evaluate({ touched: specTouched, labelEvent: person, reason: 'R3 on-call asked for 10 minutes, not 5', specIds }), []);
});

test('a change to the checks alone needs a reason, but not a spec ID', () => {
  const checksOnly = touched.filter((t) => t.file.startsWith('scripts/'));
  assert.match(evaluate({ touched: checksOnly, labelEvent: person, reason: '', specIds })[0], /<why the check had to change>/);
  assert.deepEqual(evaluate({ touched: checksOnly, labelEvent: person, reason: 'word the failure message for check-only PRs', specIds }), []);
});
