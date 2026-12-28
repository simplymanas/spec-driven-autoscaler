// R5 edge cases for each field. The rules themselves are tested in features/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, FIELDS } from '../src/validate.mjs';

const good = { demand: 12, headroom: 2, running: 8, pending: 0, step: 4, quota: 40, metricsAgeMinutes: 1 };

test('a complete, in-range reading is valid', () => {
  assert.deepEqual(validate(good), []);
});

test('each field is required', () => {
  for (const field of FIELDS) {
    const reading = { ...good };
    delete reading[field];
    assert.deepEqual(validate(reading), [`${field} is missing`], field);
  }
});

test('text, NaN and Infinity are not numbers', () => {
  for (const bad of ['12', NaN, Infinity, null, true]) {
    assert.deepEqual(validate({ ...good, demand: bad }), ['demand is not a number'], String(bad));
  }
});

test('ranges from the spec', () => {
  assert.deepEqual(validate({ ...good, step: 0 }), ['step is out of range']);
  assert.deepEqual(validate({ ...good, step: 2.5 }), ['step is out of range']);
  assert.deepEqual(validate({ ...good, pending: -1 }), ['pending is out of range']);
  assert.deepEqual(validate({ ...good, metricsAgeMinutes: -1 }), ['metricsAgeMinutes is out of range']);
});

test('a negative running count is valid input: R4 handles it, not R5 (design D4)', () => {
  assert.deepEqual(validate({ ...good, running: -1 }), []);
});

test('not an object', () => {
  assert.deepEqual(validate(null), ['reading is not an object']);
  assert.deepEqual(validate('search'), ['reading is not an object']);
});
