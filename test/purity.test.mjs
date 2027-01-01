// Design D1 rejected an HTTP service, and the spec's constraints say the decision is a
// pure function with no runtime dependencies. These tests turn that prose into checks,
// so a task that quietly brings the rejected option back fails CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const sources = readdirSync(new URL('src/', root))
  .filter((f) => f.endsWith('.mjs'))
  .map((f) => ({
    file: `src/${f}`,
    // Strip comments so a comment that mentions Date or fetch doesn't count.
    code: readFileSync(new URL(`src/${f}`, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''),
  }));

test('D1: src/ imports only its own modules (no HTTP, network, files or packages)', () => {
  for (const { file, code } of sources) {
    const specifiers = [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const s of specifiers) assert.ok(s.startsWith('./'), `${file} imports '${s}'`);
    assert.doesNotMatch(code, /\brequire\s*\(/, `${file} uses require()`);
  }
});

test('Constraint: no clock, randomness, timers, network or environment in src/', () => {
  const banned = /\b(Date|Math\.random|performance|process|fetch|setTimeout|setInterval|crypto|globalThis)\b/;
  for (const { file, code } of sources) {
    const hit = code.match(banned);
    assert.equal(hit, null, `${file} uses ${hit?.[0]}`);
  }
});

test('Constraint: no runtime dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  assert.deepEqual(Object.keys(pkg.dependencies ?? {}), []);
});
