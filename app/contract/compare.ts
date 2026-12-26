import type { Fields } from './kinds';

/** Allowed on top of every tolerance, for binary floating point only (README 2.7). */
const FLOATING_POINT = 1e-9;

/** The fields whose order doesn't matter (README 3). */
const SETS = ['tiles'];

/** What differs between the computed and the expected fields beyond the tolerance (README 2.7). */
export function compare(computed: Fields, expected: Fields, tolerance: Record<string, number>): string[] {
  const unused = new Set(Object.keys(tolerance));
  const allowed = (name: string) => {
    unused.delete(name);
    return tolerance[name] ?? 0;
  };
  const wrong = Object.entries(expected).flatMap(([field, value]) => {
    if (!(field in computed)) return [`${field} can't be computed`];
    const limits = {
      below: allowed(field) + allowed(`${field}_below`),
      above: allowed(field) + allowed(`${field}_above`),
      percent: allowed(`${field}_percent`),
    };
    const matches = (actual: unknown, wanted: unknown): boolean => {
      if (Array.isArray(wanted)) {
        if (!Array.isArray(actual) || actual.length !== wanted.length) return false;
        if (SETS.includes(field) && wanted.every((item) => typeof item === 'string')) {
          return wanted.every((item) => actual.includes(item));
        }
        return wanted.every((item, i) => matches(actual[i], item));
      }
      if (typeof wanted !== 'number' || typeof actual !== 'number') return actual === wanted;
      const relative = (Math.abs(wanted) * limits.percent) / 100 + FLOATING_POINT;
      return actual >= wanted - limits.below - relative && actual <= wanted + limits.above + relative;
    };
    const texts = [computed[field], value, limits].map((part) => JSON.stringify(part));
    return matches(computed[field], value) ? [] : [`${field}: ${texts[0]} in place of ${texts[1]} within ${texts[2]}`];
  });
  return [...wrong, ...[...unused].map((name) => `The tolerance ${name} belongs to no field`)];
}
