/**
 * The comparison of computed and expected values (spec/cases/README.md 2.7 and section 3).
 *
 * Every rule uses the case's own tolerance and no other (TEST-4, TEST-7). The only allowance is
 * README 2.7's further 1e-9 of the field's unit, for binary floating point.
 */
import type { LoadedCase } from './case-file';
import { KINDS, STATES, type ExpectedType } from './kinds';
import { dayWindow, formatInstant, parseCaseTime, roundToNearestMinute, type Instant } from './times';

/** README 2.7: "a further 10⁻⁹ of the field's unit". */
export const FLOAT_ALLOWANCE = 1e-9;
const MINUTE = 60_000;

export interface FieldResult {
  readonly field: string;
  readonly passed: boolean;
  /** As the case writes it. */
  readonly expected: unknown;
  /** As the adapter returned it, with instants written as times of the case's zone. */
  readonly computed: unknown;
  /** The tolerance entries the comparison used. */
  readonly tolerance: Readonly<Record<string, number>>;
  /** Why it failed. */
  readonly message?: string;
}

/** Compares one field of `[expected]` with the computed values of the case. */
export function compareField(c: LoadedCase, field: string, computed: Readonly<Record<string, unknown>>): FieldResult {
  const spec = KINDS[c.kind];
  const type = spec.expected[field] as ExpectedType;
  const sources = spec.derived[field] ?? [field];
  const source = sources[0] as string;
  const zone = typeof c.input['zone'] === 'string' ? c.input['zone'] : 'UTC';
  const tolerance = toleranceEntries(c, field, type);
  const expected = c.expected[field];
  const value = type === 'event-order' ? undefined : computed[source];
  const result = (passed: boolean, message?: string): FieldResult => ({
    field,
    passed,
    expected,
    computed:
      type === 'event-order'
        ? Object.fromEntries(sources.filter((s) => s in computed).map((s) => [s, render(computed[s], type, zone)]))
        : render(value, type, zone),
    tolerance,
    ...(message === undefined ? {} : { message }),
  });

  if (type !== 'event-order' && value === undefined) return result(false, `the runner did not compute ${source}`);
  const each = c.elements !== undefined && !spec.perElement?.except.includes(field);
  if (!each) {
    const why = compareValue(c, field, type, expected, type === 'event-order' ? computed : value, zone);
    return result(why === undefined, why);
  }
  // One value per element of `points` (2.2) or of `azimuth_deg` (3.7).
  if (!Array.isArray(value) || value.length !== c.elements) {
    return result(false, `expected one computed value per element (${c.elements})`);
  }
  const failures = (expected as unknown[])
    .map((e, i) => [i, compareValue(c, field, type, e, value[i], zone)] as const)
    .filter(([, why]) => why !== undefined)
    .map(([i, why]) => `element ${i}: ${why}`);
  return result(failures.length === 0, failures.length === 0 ? undefined : failures.join('; '));
}

/** Compares one value; returns why it fails, or undefined when it passes. */
function compareValue(
  c: LoadedCase,
  field: string,
  type: ExpectedType,
  e: unknown,
  v: unknown,
  zone: string,
): string | undefined {
  const t = c.tolerance;
  const date = c.input['date'] as string;
  const at = (text: string): Instant => parseCaseTime(text, date, zone);
  switch (type) {
    case 'number':
      return numberCheck(v, e as number, numberTolerance(t, field), false);
    case 'azimuth':
      if (typeof v === 'number' && !(v >= 0 && v < 360)) return `azimuth ${v} is not in [0, 360)`;
      return numberCheck(v, e as number, numberTolerance(t, field), true);
    case 'integer':
      return Number.isInteger(v) && v === e ? undefined : 'not the same integer';
    case 'boolean':
    case 'string':
    case 'state':
    case 'whole-day':
      return v === e ? undefined : 'not equal';
    case 'event':
      return eventCheck(v, e as string, at, eventToleranceMs(t), dayWindow(date, zone));
    case 'event-window': {
      const [from, to] = (e as string[]).map(at) as [Instant, Instant];
      return windowCheck(v, from, to, eventToleranceMs(t), zone, dayWindow(date, zone));
    }
    case 'event-order':
      return orderCheck(v as Readonly<Record<string, unknown>>, e as string[], dayWindow(date, zone));
    case 'periods': {
      const expected = (e as string[][]).map(([s, f]) => [at(s as string), at(f as string)] as const);
      const sliver = t['sliver_minutes'];
      return periodsCheck(v, expected, boundaryToleranceMs(t), sliver === undefined ? undefined : sliver * MINUTE);
    }
    case 'min-period-count':
      if (!isPeriodList(v)) return 'the periods are not known';
      return v.length >= (e as number) ? undefined : `${v.length} periods, fewer than ${String(e)}`;
    case 'number-list':
      return listCheck(v, e as unknown[], (ve, ee) => numberCheck(ve, ee as number, numberTolerance(t, field), false));
    case 'integer-list':
    case 'state-list':
      return listCheck(v, e as unknown[], (ve, ee) =>
        ve === ee && (typeof ve !== 'number' || Number.isInteger(ve)) ? undefined : 'not equal',
      );
    case 'position-list': {
      const tol = numberTolerance(t, field);
      return listCheck(v, e as unknown[], (ve, ee) => {
        if (!Array.isArray(ve) || ve.length !== 2) return 'not recognised as a position';
        const [lat, lon] = ee as [number, number];
        return numberCheck(ve[0], lat, tol, false) ?? numberCheck(ve[1], lon, tol, false);
      });
    }
    case 'tile-set':
      return setCheck(v, e as string[]);
    case 'every-cell':
      return everyCellCheck(v, e as string);
    case 'regions':
      return regionsCheck(v, e as Region[], t['edge_cells'] ?? 0);
    case 'min-percent':
      return typeof v === 'number' && v >= (e as number) - FLOAT_ALLOWANCE ? undefined : `less than ${String(e)}`;
  }
}

// --- numbers ------------------------------------------------------------------------------------

export type NumberTolerance =
  | { readonly form: 'absolute'; readonly value: number }
  | { readonly form: 'asymmetric'; readonly below: number; readonly above: number }
  | { readonly form: 'percent'; readonly percent: number };

/** The tolerance of a number field: `<f>`, `<f>_below`/`<f>_above`, `<f>_percent`, or exact. */
export function numberTolerance(t: Readonly<Record<string, number>>, field: string): NumberTolerance {
  const below = t[`${field}_below`];
  const above = t[`${field}_above`];
  const percent = t[`${field}_percent`];
  if (below !== undefined || above !== undefined) return { form: 'asymmetric', below: below ?? 0, above: above ?? 0 };
  if (percent !== undefined) return { form: 'percent', percent };
  return { form: 'absolute', value: t[field] ?? 0 };
}

/** README 2.7 for one number; `circle` takes the difference around the circle (azimuths). */
export function numberCheck(v: unknown, e: number, tol: NumberTolerance, circle: boolean): string | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'not a finite number';
  const diff = circle ? ((((v - e) % 360) + 540) % 360) - 180 : v - e;
  const ok =
    tol.form === 'absolute'
      ? Math.abs(diff) <= tol.value + FLOAT_ALLOWANCE
      : tol.form === 'asymmetric'
        ? -tol.below - FLOAT_ALLOWANCE <= diff && diff <= tol.above + FLOAT_ALLOWANCE
        : Math.abs(diff) <= (Math.abs(e) * tol.percent) / 100 + FLOAT_ALLOWANCE;
  return ok ? undefined : `off by ${diff}`;
}

// --- times --------------------------------------------------------------------------------------

/** `event_minutes` of sun-events, in ms, with the float allowance of its unit. */
function eventToleranceMs(t: Readonly<Record<string, number>>): number {
  return ((t['event_minutes'] ?? 0) + FLOAT_ALLOWANCE) * MINUTE;
}

/** `boundary_minutes` or `boundary_seconds` of sun-periods, in ms. */
function boundaryToleranceMs(t: Readonly<Record<string, number>>): number {
  if (t['boundary_seconds'] !== undefined) return (t['boundary_seconds'] + FLOAT_ALLOWANCE) * 1000;
  return ((t['boundary_minutes'] ?? 0) + FLOAT_ALLOWANCE) * MINUTE;
}

const isInstant = (v: unknown): v is Instant => typeof v === 'number' && Number.isFinite(v);
const inDay = (v: Instant, day: { start: Instant; end: Instant }): boolean => day.start <= v && v < day.end;

/** 3.2: a time within event_minutes, "present" (occurs within the day) or "absent". */
export function eventCheck(
  v: unknown,
  e: string,
  at: (text: string) => Instant,
  toleranceMs: number,
  day: { start: Instant; end: Instant },
): string | undefined {
  if (e === 'absent') return v === 'absent' ? undefined : 'the event occurs, expected absent';
  if (!isInstant(v)) return v === 'absent' ? 'the event is absent' : 'not an instant';
  if (!inDay(v, day)) return 'the event lies outside the selected day';
  if (e === 'present') return undefined;
  const diff = v - at(e);
  return Math.abs(diff) <= toleranceMs ? undefined : `off by ${(diff / MINUTE).toFixed(3)} min`;
}

/** 3.2 `…_between`: the event, rounded to the nearest minute (DOM-33), inside the widened window. */
export function windowCheck(
  v: unknown,
  from: Instant,
  to: Instant,
  toleranceMs: number,
  zone: string,
  day: { start: Instant; end: Instant },
): string | undefined {
  if (!isInstant(v)) return v === 'absent' ? 'the event is absent' : 'not an instant';
  if (!inDay(v, day)) return 'the event lies outside the selected day';
  const shown = roundToNearestMinute(zone, v);
  return from - toleranceMs <= shown && shown <= to + toleranceMs ? undefined : 'outside the window';
}

/** 3.2 `order`: the events occur within the day, in this chronological order. */
function orderCheck(
  computed: Readonly<Record<string, unknown>>,
  names: string[],
  day: { start: Instant; end: Instant },
): string | undefined {
  const times = names.map((n) => computed[n]);
  const missing = names.filter((_, i) => !isInstant(times[i]) || !inDay(times[i] as Instant, day));
  if (missing.length > 0) return `${missing.join(', ')} not within the day`;
  for (let i = 1; i < times.length; i++) {
    if (!((times[i - 1] as Instant) < (times[i] as Instant))) return `${names[i - 1]} is not before ${names[i]}`;
  }
  return undefined;
}

// --- sun periods (3.4) --------------------------------------------------------------------------

export type Period = readonly [Instant, Instant];

const isPeriodList = (v: unknown): v is Period[] =>
  Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && isInstant(p[0]) && isInstant(p[1]));

/** At most this many variants of one list are tried; a list with more slivers fails. */
export const MAX_VARIANTS = 20_000;

/**
 * 3.4: the lists match when they have as many periods and each boundary lies within the
 * tolerance. With `sliverMs` = s they also match when that holds after applying to either list,
 * any number of times: (a) remove a period shorter than s; (b) join two consecutive periods whose
 * gap is shorter than s (PSUN-8). Every combination is tried.
 */
export function periodsCheck(
  v: unknown,
  expected: readonly Period[],
  toleranceMs: number,
  sliverMs?: number,
): string | undefined {
  if (v === 'unknown') return 'the result is unknown (PSUN-7)';
  if (!isPeriodList(v)) return 'not a list of [start, end] instants';
  const same = (a: readonly Period[], b: readonly Period[]): boolean =>
    a.length === b.length &&
    a.every(
      (p, i) =>
        Math.abs(p[0] - (b[i] as Period)[0]) <= toleranceMs && Math.abs(p[1] - (b[i] as Period)[1]) <= toleranceMs,
    );
  if (same(v, expected)) return undefined;
  if (sliverMs === undefined) return 'the periods differ';
  const mine = variants(v, sliverMs);
  const theirs = variants(expected, sliverMs);
  if (mine === undefined || theirs === undefined) return `more than ${MAX_VARIANTS} ways to drop slivers; not tried`;
  return mine.some((a) => theirs.some((b) => same(a, b))) ? undefined : 'the periods differ, also without slivers';
}

/** Every list reachable from `list` by steps (a) and (b) of 3.4, `list` itself included. */
export function variants(list: readonly Period[], sliverMs: number): Period[][] | undefined {
  const seen = new Map<string, Period[]>([[JSON.stringify(list), [...list]]]);
  const todo: Period[][] = [[...list]];
  while (todo.length > 0) {
    const cur = todo.pop() as Period[];
    const next: Period[][] = [];
    cur.forEach((p, i) => {
      if (p[1] - p[0] < sliverMs) next.push([...cur.slice(0, i), ...cur.slice(i + 1)]); // (a)
      const q = cur[i + 1];
      if (q !== undefined && q[0] - p[1] < sliverMs) next.push([...cur.slice(0, i), [p[0], q[1]], ...cur.slice(i + 2)]); // (b)
    });
    for (const n of next) {
      const key = JSON.stringify(n);
      if (seen.has(key)) continue;
      seen.set(key, n);
      todo.push(n);
      if (seen.size > MAX_VARIANTS) return undefined;
    }
  }
  return [...seen.values()];
}

// --- lists and sets -----------------------------------------------------------------------------

function listCheck(
  v: unknown,
  e: readonly unknown[],
  each: (ve: unknown, ee: unknown) => string | undefined,
): string | undefined {
  if (!Array.isArray(v)) return 'not a list';
  if (v.length !== e.length) return `${v.length} values, expected ${e.length}`;
  const failures = e.map((ee, i) => [i, each(v[i], ee)] as const).filter(([, why]) => why !== undefined);
  return failures.length === 0 ? undefined : failures.map(([i, why]) => `[${i}] ${why}`).join(', ');
}

/** A set: the same members, order free; a computed set never holds a member twice. */
export function setCheck(v: unknown, e: readonly string[]): string | undefined {
  if (!Array.isArray(v) || !v.every((m) => typeof m === 'string')) return 'not a list of strings';
  if (new Set(v).size !== v.length) return 'a member occurs twice';
  const extra = v.filter((m) => !e.includes(m));
  const missing = e.filter((m) => !v.includes(m));
  if (extra.length === 0 && missing.length === 0) return undefined;
  return [missing.length > 0 ? `missing ${missing.join(' ')}` : '', extra.length > 0 ? `extra ${extra.join(' ')}` : '']
    .filter((s) => s !== '')
    .join('; ');
}

// --- overlay (3.10) -----------------------------------------------------------------------------

/** `centre_cell`, `all_cells`, `known_cells`: every cell concerned has the state. */
export function everyCellCheck(v: unknown, e: string): string | undefined {
  if (!Array.isArray(v) || !v.every((s) => STATES.includes(s as never))) return 'not a list of cell states';
  // An empty list would pass vacuously; the views of Appendix B always have such cells.
  if (v.length === 0) return 'no cell';
  const other = v.filter((s) => s !== e).length;
  return other === 0 ? undefined : `${other} of ${v.length} cells are not ${e}`;
}

export interface Region {
  readonly north_from_m?: number;
  readonly north_to_m?: number;
  readonly state: string;
}

/**
 * `regions`: every cell whose sample point lies north_from_m ≤ n < north_to_m has the region's
 * state, except cells within `edgeCells` cell sides of a bound. Each region must hold at least
 * one checked cell.
 */
export function regionsCheck(v: unknown, regions: readonly Region[], edgeCells: number): string | undefined {
  const r = v as { cells?: unknown; cell_side_m?: unknown } | null;
  if (
    r === null ||
    typeof r !== 'object' ||
    !Array.isArray(r.cells) ||
    typeof r.cell_side_m !== 'number' ||
    !(r.cell_side_m > 0)
  ) {
    return 'not { cells: [{ north_m, state }], cell_side_m }';
  }
  const cells = r.cells as { north_m?: unknown; state?: unknown }[];
  if (
    !cells.every(
      (cell) =>
        typeof cell.north_m === 'number' && Number.isFinite(cell.north_m) && STATES.includes(cell.state as never),
    )
  ) {
    return 'a cell is not { north_m, state }';
  }
  const margin = edgeCells * r.cell_side_m;
  const problems: string[] = [];
  regions.forEach((region, i) => {
    const from = region.north_from_m ?? -Infinity;
    const to = region.north_to_m ?? Infinity;
    const checked = cells.filter((cell) => {
      const n = cell.north_m as number;
      return from <= n && n < to && !(Math.abs(n - from) <= margin) && !(Math.abs(n - to) <= margin);
    });
    const wrong = checked.filter((cell) => cell.state !== region.state);
    if (checked.length === 0) problems.push(`region ${i}: no cell to check`);
    else if (wrong.length > 0) {
      const at = wrong.slice(0, 5).map((cell) => `${String(cell.state)} at n = ${String(cell.north_m)} m`);
      problems.push(`region ${i}: ${wrong.length} of ${checked.length} cells not ${region.state} (${at.join(', ')})`);
    }
  });
  return problems.length === 0 ? undefined : problems.join('; ');
}

// --- report values ------------------------------------------------------------------------------

const TIME_TYPES: readonly ExpectedType[] = ['event', 'event-window', 'event-order', 'periods', 'min-period-count'];

/**
 * A computed value as the report shows it, JSON-safe: in the time fields, instants as times of
 * the case's zone followed by their epoch milliseconds.
 */
function render(v: unknown, type: ExpectedType, zone: string): unknown {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return String(v);
    return TIME_TYPES.includes(type) ? `${formatInstant(zone, v)} (${v})` : v;
  }
  if (Array.isArray(v)) return v.map((e) => render(e, type, zone));
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    // An overlay's cells are many: the report shows their count, not each one.
    if (Array.isArray(o['cells']) && o['cells'].length > 20) return { ...o, cells: `${o['cells'].length} cells` };
    return Object.fromEntries(Object.entries(o).map(([k, e]) => [k, render(e, type, zone)]));
  }
  return v;
}

/** The tolerance entries a field's comparison reads, for the report. */
function toleranceEntries(c: LoadedCase, field: string, type: ExpectedType): Record<string, number> {
  const names =
    type === 'event' || type === 'event-window'
      ? ['event_minutes']
      : type === 'periods'
        ? ['boundary_minutes', 'boundary_seconds', 'sliver_minutes']
        : type === 'regions'
          ? ['edge_cells']
          : [field, `${field}_below`, `${field}_above`, `${field}_percent`];
  return Object.fromEntries(names.filter((n) => n in c.tolerance).map((n) => [n, c.tolerance[n] as number]));
}
