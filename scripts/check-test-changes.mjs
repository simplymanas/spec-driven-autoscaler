#!/usr/bin/env node
// Fails a pull request that changes or deletes existing scenarios, tests or checks,
// unless a person added the test-change-approved label and the PR description says why.
// Runs in CI (.github/workflows/test-guard.yml). Needs BASE_SHA, HEAD_SHA, PR_NUMBER,
// GITHUB_REPOSITORY and GITHUB_TOKEN.
import { execFileSync } from 'node:child_process';
import { LABEL, evaluate, lastLabelEvent, reasonFrom, specIdsFrom, touchedLines } from './test-change-guard.mjs';

const { BASE_SHA, HEAD_SHA, PR_NUMBER, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

async function api(path) {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/${path}`, {
    headers: {
      authorization: `Bearer ${GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const touched = touchedLines(git('diff', '--unified=0', '--no-renames', '--no-color', `${BASE_SHA}...${HEAD_SHA}`));
if (touched.length === 0) {
  console.log('Test changes OK: no existing scenario, test or check was changed.');
  process.exit(0);
}

const pr = await api(`pulls/${PR_NUMBER}`);
const events = [];
for (let page = 1; ; page++) {
  const batch = await api(`issues/${PR_NUMBER}/events?per_page=100&page=${page}`);
  events.push(...batch);
  if (batch.length < 100) break;
}
const labelEvent = pr.labels.some((l) => l.name === LABEL) ? lastLabelEvent(events) : null;

// When the head commit reached GitHub: its earliest pull_request workflow run. This run
// is one of them, so the list is never empty unless the API is failing.
const { workflow_runs: runs } = await api(`actions/runs?head_sha=${HEAD_SHA}&event=pull_request&per_page=100`);
if (!runs.length) throw new Error(`No workflow runs found for ${HEAD_SHA}`);
const pushedAt = runs.map((r) => r.created_at).sort()[0];

const specAt = (ref) => {
  try { return git('show', `${ref}:specs/autoscaler/spec.md`); } catch { return ''; }
};
const specIds = new Set([...specIdsFrom(specAt(BASE_SHA)), ...specIdsFrom(specAt(HEAD_SHA))]);
const reason = reasonFrom(pr.body);

console.log('Existing lines this PR changes or deletes:');
for (const t of touched.slice(0, 20)) console.log(`  ${t.file}: ${t.text}`);
if (touched.length > 20) console.log(`  ...and ${touched.length - 20} more`);

const problems = evaluate({ touched, labelEvent, reason, specIds, pushedAt });
if (problems.length) {
  console.error('\nTest change not approved:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`\nTest change approved by ${labelEvent.actor.login}: ${reason}`);
