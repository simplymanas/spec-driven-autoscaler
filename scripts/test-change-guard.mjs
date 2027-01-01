// Pure helpers for check-test-changes.mjs: no git, no network, so they're easy to test.
export const LABEL = 'test-change-approved';

const TESTS = [/^features\//, /^test\//];
const SPECS = [/^specs\//];
const CHECKS = [/^scripts\/check-/, /^scripts\/test-change-guard\.mjs$/, /^\.github\/workflows\//];

export const isTestFile = (path) => TESTS.some((re) => re.test(path));
export const isCheckFile = (path) => CHECKS.some((re) => re.test(path));
export const isSpecFile = (path) => SPECS.some((re) => re.test(path));
// Changes to the spec or the tests must name the rule or property they change.
const needsSpecId = (path) => isTestFile(path) || isSpecFile(path);

// Lines in the tests, the spec or the checks that existed before the PR and were changed or deleted, from
// `git diff --unified=0 --no-renames`. Added lines are fine; blank lines are ignored.
export function touchedLines(diff) {
  const touched = [];
  let file = null;
  let inHeader = false;
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) { file = null; inHeader = true; continue; }
    if (inHeader) {
      if (line.startsWith('--- ')) file = line === '--- /dev/null' ? null : line.slice(6);
      if (line.startsWith('@@')) inHeader = false;
      continue;
    }
    if (!file || !line.startsWith('-') || line.slice(1).trim() === '') continue;
    if (isTestFile(file) || isSpecFile(file) || isCheckFile(file)) touched.push({ file, text: line.slice(1).trim() });
  }
  return touched;
}

// The text after "Test change reason:" in the PR description, or ''.
export function reasonFrom(body) {
  const m = (body ?? '').replace(/\r/g, '').match(/^Test change reason:[ \t]*(.*)$/im);
  return m ? m[1].trim() : '';
}

// The event that added the label, if the label is still on. Events come oldest first.
export function lastLabelEvent(events) {
  const mine = events.filter((e) => (e.event === 'labeled' || e.event === 'unlabeled') && e.label?.name === LABEL);
  const last = mine.at(-1);
  return last?.event === 'labeled' ? last : null;
}

export const specIdsFrom = (spec) => new Set([...spec.matchAll(/^### ((?:R|P)\d+)\b/gm)].map((m) => m[1]));

// A label added before the latest push approved an older diff. pushedAt comes from
// GitHub's clock (when the head commit's first workflow run was created), not from
// the commit's own dates, which the author can set to anything.
export const labelPredatesPush = (labelEvent, pushedAt) =>
  Boolean(pushedAt) && new Date(labelEvent.created_at) <= new Date(pushedAt);

export function evaluate({ touched, labelEvent, reason, specIds, pushedAt }) {
  if (touched.length === 0) return [];
  const problems = [];
  const files = [...new Set(touched.map((t) => t.file))];

  if (!labelEvent) {
    problems.push(`This PR changes or deletes ${touched.length} existing line(s) in ${files.join(', ')}. A person must add the '${LABEL}' label.`);
  } else {
    const { actor, performed_via_github_app: app } = labelEvent;
    if (!actor || actor.type !== 'User' || actor.login.endsWith('[bot]')) {
      problems.push(`The '${LABEL}' label was added by ${actor?.login ?? 'an unknown account'}, not a person.`);
    } else if (app) {
      problems.push(`The '${LABEL}' label was added through ${app.name ? `the ${app.name} app` : 'a GitHub App'}, not by a person directly.`);
    } else if (labelPredatesPush(labelEvent, pushedAt)) {
      problems.push(`The '${LABEL}' label was added at ${labelEvent.created_at}, before the latest push at ${pushedAt}. A person must look at the new diff and add it again.`);
    }
  }

  const idNeeded = files.some(needsSpecId);
  if (!reason) {
    problems.push(idNeeded
      ? 'Add a line to the PR description: "Test change reason: R3 <why it had to change>", naming the rule or property it changes.'
      : 'Add a line to the PR description: "Test change reason: <why the check had to change>".');
  } else if (idNeeded) {
    const id = reason.match(/^(R\d+|P\d+)\b/)?.[1];
    if (!id) problems.push('The test change reason must start with the rule or property ID it changes, for example "R3 on-call asked for 10 minutes, not 5".');
    else if (!specIds.has(id)) problems.push(`The test change reason names ${id}, but the spec has no ${id}.`);
    else if (reason.slice(id.length).replace(/^[\s:-]+/, '').length < 10) problems.push(`Say why after ${id}, not just the ID.`);
  }
  return problems;
}
