// The comparisons of spec/cases/README.md section 2.7, once, for every kind. Trust-critical (QA-8).
//
// A kind computes a value with the app's code and hands it to one of the functions below with
// the name of the field in `[expected]`. The function reads the expected value and the tolerance
// from the case and from nowhere else (QA-4: "within the case's tolerance and no other"), and
// returns one finding per compared value. A field that the case does not expect gives no finding.

import type { CaseFile } from './case-file.ts';
import { MalformedCase } from './case-file.ts';
import { caseInstant, showInstant } from './case-time.ts';

/** One compared value. `value` names it as the report does: the field, with an index for an element of a list. */
export interface Finding {
  value: string;
  expected: unknown;
  actual: unknown;
  /** As the case gives it for the field; `"exact"` when it gives none. */
  tolerance: unknown;
  ok: boolean;
}

/** README 2.7: "Every numeric comparison allows a further 10⁻⁹ of the field's unit, for binary floating point only". */
export const FLOAT_SLACK = 1e-9;

/** Whether `[expected]` holds the field: a kind computes only what the case expects. */
export function expects(c: CaseFile, field: string): boolean {
  return Object.hasOwn(c.expected, field);
}

const show = (v: unknown): string => {
  const s = JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

/** A list as an array: arrays, typed arrays, sets and other iterables; anything else as it is. */
function listed(v: unknown): unknown {
  if (Array.isArray(v) || v === null || typeof v !== 'object') return v;
  if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return Array.from(v as unknown as ArrayLike<number>);
  if (v instanceof Set) return [...v];
  return v;
}

// --- tolerances ----------------------------------------------------------------------------------

type Tolerance =
  | { readonly form: 'exact'; readonly shown: unknown }
  | { readonly form: 'absolute'; readonly t: number; readonly shown: unknown }
  | { readonly form: 'asymmetric'; readonly below: number; readonly above: number; readonly shown: unknown }
  | { readonly form: 'percent'; readonly p: number; readonly shown: unknown };

function toleranceValue(c: CaseFile, key: string): number | undefined {
  if (!Object.hasOwn(c.tolerance, key)) return undefined;
  const v = c.tolerance[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new MalformedCase(`tolerance.${key} must be a number, 0 or more, found ${show(v)}`);
  return v;
}

/**
 * The tolerance of a numeric field (README 2.7): the entry of the same name; or `<name>_below`
 * and `<name>_above`; or `<name>_percent`; or none, which is exact. `name` is the field, or the
 * entry that the kind's definition names for it.
 */
function toleranceOf(c: CaseFile, name: string, field: string): Tolerance {
  const absolute = toleranceValue(c, name);
  const below = toleranceValue(c, `${name}_below`);
  const above = toleranceValue(c, `${name}_above`);
  const percent = toleranceValue(c, `${name}_percent`);
  const forms = [absolute !== undefined, below !== undefined || above !== undefined, percent !== undefined];
  if (forms.filter(Boolean).length > 1)
    throw new MalformedCase(`[tolerance] gives more than one form of tolerance for ${name}`);
  if (absolute !== undefined)
    return { form: 'absolute', t: absolute, shown: name === field ? absolute : { [name]: absolute } };
  if (below !== undefined || above !== undefined) {
    // A side that the case does not give is exact.
    const shown: Record<string, number> = {};
    if (below !== undefined) shown[`${name}_below`] = below;
    if (above !== undefined) shown[`${name}_above`] = above;
    return { form: 'asymmetric', below: below ?? 0, above: above ?? 0, shown };
  }
  if (percent !== undefined) return { form: 'percent', p: percent, shown: { [`${name}_percent`]: percent } };
  return { form: 'exact', shown: 'exact' };
}

/** computed - expected; for an azimuth the shorter way around the circle, in (-180, 180]. */
function difference(expected: number, actual: number, circular: boolean): number {
  if (!circular) return actual - expected;
  const d = (((actual - expected) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

function within(tolerance: Tolerance, expected: number, actual: unknown, circular: boolean): boolean {
  if (typeof actual !== 'number' || !Number.isFinite(actual)) return false;
  const d = difference(expected, actual, circular);
  switch (tolerance.form) {
    case 'exact':
      return Math.abs(d) <= FLOAT_SLACK;
    case 'absolute':
      return Math.abs(d) <= tolerance.t + FLOAT_SLACK;
    case 'asymmetric':
      return d >= -tolerance.below - FLOAT_SLACK && d <= tolerance.above + FLOAT_SLACK;
    case 'percent':
      return Math.abs(d) <= (Math.abs(expected) * tolerance.p) / 100 + FLOAT_SLACK;
  }
}

// --- lists ---------------------------------------------------------------------------------------

/**
 * README 2.7: "Lists: the same length, compared element by element in order, each element with
 * the field's tolerance". One finding per element, named `field[i]`; one for the whole list where
 * the lengths differ, where the computed value is no list, and for an empty list.
 */
function walk(
  at: string,
  expected: unknown,
  actual: unknown,
  tolerance: unknown,
  leaf: (at: string, expected: unknown, actual: unknown) => Finding,
): Finding[] {
  if (!Array.isArray(expected)) return [leaf(at, expected, actual)];
  const list = listed(actual);
  if (!Array.isArray(list) || list.length !== expected.length)
    return [{ value: at, expected, actual: list ?? null, tolerance, ok: false }];
  if (expected.length === 0) return [{ value: at, expected, actual: list, tolerance, ok: true }];
  return expected.flatMap((e, i) => walk(`${at}[${i}]`, e, list[i], tolerance, leaf));
}

// --- the comparisons -----------------------------------------------------------------------------

export interface NumberOptions {
  /** The entry of `[tolerance]` that the kind's definition names for the field, where it is not the field's own name. */
  readonly tolerance?: string;
  /** An azimuth: "the difference is taken around the circle". On by itself for a field named `azimuth_deg`. */
  readonly circular?: boolean;
}

/**
 * A number, or a list of numbers (also a list of lists, such as `positions`): absolute,
 * asymmetric or relative tolerance as the case gives it, else exact; always with the 10⁻⁹ of
 * binary floating point. A computed value that is no finite number fails.
 */
export function compareNumber(c: CaseFile, field: string, actual: unknown, options: NumberOptions = {}): Finding[] {
  if (!expects(c, field)) return [];
  const tolerance = toleranceOf(c, options.tolerance ?? field, field);
  const circular = options.circular ?? field === 'azimuth_deg';
  return walk(field, c.expected[field], actual, tolerance.shown, (at, expected, value) => {
    if (typeof expected !== 'number' || !Number.isFinite(expected))
      throw new MalformedCase(`expected.${at} must be a number, found ${show(expected)}`);
    const ok = within(tolerance, expected, value, circular);
    return { value: at, expected, actual: value ?? null, tolerance: tolerance.shown, ok };
  });
}

/**
 * Strings, booleans and integers, and lists of them: "exactly equal; strings code point by code
 * point". A computed value of another type than the expected one fails.
 */
export function compareExact(c: CaseFile, field: string, actual: unknown): Finding[] {
  if (!expects(c, field)) return [];
  return walk(field, c.expected[field], actual, 'exact', (at, expected, value) => {
    if (typeof expected !== 'string' && typeof expected !== 'boolean' && typeof expected !== 'number')
      throw new MalformedCase(`expected.${at} must be a string, a boolean or an integer, found ${show(expected)}`);
    return { value: at, expected, actual: value ?? null, tolerance: 'exact', ok: value === expected };
  });
}

function setFinding(at: string, expected: unknown, actual: unknown): Finding {
  if (!Array.isArray(expected) || !expected.every((e) => typeof e === 'string' || typeof e === 'number'))
    throw new MalformedCase(`expected.${at} must be a set of strings or numbers, found ${show(expected)}`);
  const list = listed(actual);
  const sorted = (items: readonly unknown[]): unknown[] =>
    [...new Set(items)].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));
  if (!Array.isArray(list))
    return { value: at, expected: sorted(expected), actual: list ?? null, tolerance: 'exact', ok: false };
  const want = new Set<unknown>(expected);
  const have = new Set<unknown>(list);
  const ok = want.size === have.size && [...want].every((e) => have.has(e));
  return { value: at, expected: sorted(expected), actual: sorted(list), tolerance: 'exact', ok };
}

/** A field that the kind calls a set, such as `tiles`: the same members, in any order. */
export function compareSet(c: CaseFile, field: string, actual: unknown): Finding[] {
  if (!expects(c, field)) return [];
  return [setFinding(field, c.expected[field], actual)];
}

/** A set-valued field of a case with `points`: one set per point, in the order of the points (README 2.7). */
export function compareSets(c: CaseFile, field: string, actual: unknown): Finding[] {
  if (!expects(c, field)) return [];
  const expected = c.expected[field];
  if (!Array.isArray(expected)) throw new MalformedCase(`expected.${field} must hold one set per point`);
  const list = listed(actual);
  if (!Array.isArray(list) || list.length !== expected.length)
    return [{ value: field, expected, actual: list ?? null, tolerance: 'exact', ok: false }];
  if (expected.length === 0) return [{ value: field, expected, actual: list, tolerance: 'exact', ok: true }];
  return expected.map((e, i) => setFinding(`${field}[${i}]`, e, list[i]));
}

const TIME_UNITS: readonly (readonly [string, number])[] = [
  ['_seconds', 1000],
  ['_minutes', 60_000],
  ['_hours', 3_600_000],
];

/** The tolerance of a time in milliseconds, from the one entry of `names` that the case holds: its name gives its unit. */
function timeTolerance(c: CaseFile, names: readonly string[]): { ms: number; shown: unknown } {
  const present = names.filter((n) => Object.hasOwn(c.tolerance, n));
  if (present.length === 0) return { ms: 0, shown: 'exact' };
  if (present.length > 1)
    throw new MalformedCase(`[tolerance] gives ${present.join(' and ')}: one of them is expected`);
  const name = present[0]!;
  const unit = TIME_UNITS.find(([suffix]) => name.endsWith(suffix));
  if (!unit) throw new Error(`the tolerance ${name} of a time must end in _seconds, _minutes or _hours`);
  return { ms: toleranceValue(c, name)! * unit[1], shown: { [name]: c.tolerance[name] } };
}

export interface TimeOptions {
  /** The entry or entries of `[tolerance]` that the kind's definition names: `event_minutes`; `boundary_minutes` or `boundary_seconds`. */
  readonly tolerance: string | readonly string[];
}

/**
 * A time, or a list of times (also `[start, end]` pairs): "as instants (2.3), with the tolerance
 * in the unit its name gives". `actual` holds the computed instants in milliseconds since the
 * Unix epoch, in the shape of the expected value. The expected times are read on the case's
 * `date` in its `zone`. A failed value shows the computed instant as the zone's clock reads it.
 */
export function compareTime(c: CaseFile, field: string, actual: unknown, options: TimeOptions): Finding[] {
  if (!expects(c, field)) return [];
  const date = c.input.string('date');
  const zone = c.input.string('zone');
  const names = typeof options.tolerance === 'string' ? [options.tolerance] : options.tolerance;
  const tolerance = timeTolerance(c, names);
  return walk(field, c.expected[field], actual, tolerance.shown, (at, expected, value) => {
    if (typeof expected !== 'string') throw new MalformedCase(`expected.${at} must be a time, found ${show(expected)}`);
    const instant = caseInstant(date, expected, zone);
    const known = typeof value === 'number' && Number.isFinite(value);
    // 10⁻⁹ of the tolerance's unit is far below a millisecond; a microsecond covers binary floating point.
    const ok = known && Math.abs(value - instant) <= tolerance.ms + 1e-3;
    return {
      value: at,
      expected,
      actual: known ? showInstant(value, zone) : (value ?? null),
      tolerance: tolerance.shown,
      ok,
    };
  });
}

/** `min_period_count`, `min_point_agreement_percent`: passes "when the computed value is at least the expected one". */
export function compareAtLeast(c: CaseFile, field: string, actual: unknown): Finding[] {
  if (!expects(c, field)) return [];
  const expected = c.expected[field];
  if (typeof expected !== 'number' || !Number.isFinite(expected))
    throw new MalformedCase(`expected.${field} must be a number, found ${show(expected)}`);
  const ok = typeof actual === 'number' && Number.isFinite(actual) && actual >= expected - FLOAT_SLACK;
  return [{ value: field, expected, actual: actual ?? null, tolerance: 'at least', ok }];
}

export interface OwnOptions {
  /** The value's name where it is an element of the field: `regions[1]`. Default: the field. */
  readonly at?: string;
  /** What to show as expected. Default: the field as the case writes it. */
  readonly expected?: unknown;
  /** The entries of `[tolerance]` that the kind's comparison used: shown as the case gives them. */
  readonly tolerance?: readonly string[];
}

/**
 * The finding of a comparison that a kind defines for a field of its own (README 2.7: "A kind's
 * own comparison for a field overrides these rules for that field"): the periods of `sun-periods`,
 * the windows and the order of `sun-events`, the regions of `overlay`. The kind decides `ok`;
 * expected value and tolerance are still the case's.
 */
export function ownFinding(
  c: CaseFile,
  field: string,
  ok: boolean,
  actual: unknown,
  options: OwnOptions = {},
): Finding {
  if (!expects(c, field)) throw new Error(`the case does not expect ${field}: ask expects() first`);
  const at = options.at ?? field;
  if (at !== field && !at.startsWith(`${field}[`)) throw new Error(`${at} is no value of the field ${field}`);
  const given: Record<string, unknown> = {};
  for (const name of options.tolerance ?? []) if (Object.hasOwn(c.tolerance, name)) given[name] = c.tolerance[name];
  return {
    value: at,
    expected: options.expected === undefined ? c.expected[field] : options.expected,
    actual: actual ?? null,
    tolerance: Object.keys(given).length > 0 ? given : 'exact',
    ok,
  };
}

/** The field of `[expected]` that a finding belongs to: its value's name up to the first index. */
export function fieldOf(finding: Finding): string {
  const i = finding.value.indexOf('[');
  return i < 0 ? finding.value : finding.value.slice(0, i);
}
