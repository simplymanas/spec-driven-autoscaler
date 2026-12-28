// R5: field presence, type and range. No business rules here (design D4):
// a negative `running` is valid input and is handled by R4 in decide.mjs.

const RULES = {
  demand: (v) => v >= 0,
  headroom: (v) => v >= 0,
  running: () => true,
  pending: (v) => v >= 0,
  step: (v) => Number.isInteger(v) && v >= 1,
  quota: (v) => v >= 0,
  metricsAgeMinutes: (v) => v >= 0,
};

export const FIELDS = Object.keys(RULES);

/** Returns a list of problems; an empty list means the reading is valid. */
export function validate(reading) {
  if (reading === null || typeof reading !== 'object') return ['reading is not an object'];
  const problems = [];
  for (const [field, inRange] of Object.entries(RULES)) {
    const value = reading[field];
    if (value === undefined) problems.push(`${field} is missing`);
    else if (typeof value !== 'number' || !Number.isFinite(value)) problems.push(`${field} is not a number`);
    else if (!inRange(value)) problems.push(`${field} is out of range`);
  }
  return problems;
}
