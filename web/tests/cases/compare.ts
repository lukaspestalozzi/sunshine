// The comparison of a case's expected values with the computed ones, exactly as
// spec/cases/README.md 2.7 and section 3 define it, with the tolerances of the case and no other
// (TEST-4, TEST-7). Part of the case runner. Trust-critical (PROJ-3).

import { caseInstant, describe, MalformedCase } from './times';

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export interface CaseData {
  ref: string;
  description: string;
  rules: string[];
  kind: string;
  dem: string[];
  platforms?: string[];
  input: Record<string, any>;
  expected: Record<string, any>;
  tolerance?: Record<string, any>;
}

/** A computed result as the harness returns it. Times are epoch milliseconds or null (absent). */
export type Result = Record<string, any>;

const FP = 1e-9; // README 2.7: a further 1e-9 of the field's unit for binary floating point.

export interface Failure {
  field: string;
  expected: unknown;
  computed: unknown;
  note?: string;
}

function numTol(tol: Record<string, any>, name: string) {
  return {
    abs: typeof tol[name] === 'number' ? tol[name] : 0,
    below: tol[`${name}_below`],
    above: tol[`${name}_above`],
    percent: tol[`${name}_percent`],
  };
}

function numberPasses(name: string, expected: number, computed: unknown, tol: Record<string, any>): boolean {
  if (typeof computed !== 'number' || !Number.isFinite(computed)) return false;
  const t = numTol(tol, name);
  if (typeof t.below === 'number' || typeof t.above === 'number') {
    return expected - (t.below ?? 0) - FP <= computed && computed <= expected + (t.above ?? 0) + FP;
  }
  if (typeof t.percent === 'number') return Math.abs(computed - expected) <= Math.abs(expected) * t.percent / 100 + FP;
  let diff = Math.abs(computed - expected);
  if (name === 'azimuth_deg') diff = Math.min(diff, 360 - diff);
  return diff <= t.abs + FP;
}

/** Generic comparison of README 2.7: numbers, booleans, strings, lists element by element. */
export function valuePasses(name: string, expected: unknown, computed: unknown, tol: Record<string, any>): boolean {
  if (Array.isArray(expected)) {
    return (
      Array.isArray(computed) &&
      computed.length === expected.length &&
      expected.every((e, i) => valuePasses(name, e, computed[i], tol))
    );
  }
  if (typeof expected === 'number') return numberPasses(name, expected, computed, tol);
  return expected === computed;
}

const minuteRound = (ms: number) => Math.floor((ms + 30000) / 60000) * 60000;

type Period = [number, number];

/** README 3.4: sliver steps on one list: (a) remove a period shorter than s; (b) join two
 * consecutive periods whose gap of shade is shorter than s. Every list reachable from `list`. */
function sliverVariants(list: Period[], s: number): Period[][] {
  const seen = new Map<string, Period[]>();
  const stack = [list];
  while (stack.length) {
    const cur = stack.pop()!;
    const key = JSON.stringify(cur);
    if (seen.has(key)) continue;
    seen.set(key, cur);
    cur.forEach((p, i) => {
      if (p[1] - p[0] < s) stack.push([...cur.slice(0, i), ...cur.slice(i + 1)]);
      if (i + 1 < cur.length && cur[i + 1][0] - p[1] < s) {
        stack.push([...cur.slice(0, i), [p[0], cur[i + 1][1]], ...cur.slice(i + 2)]);
      }
    });
  }
  return [...seen.values()];
}

function periodsMatch(a: Period[], b: Period[], boundaryMs: number): boolean {
  return (
    a.length === b.length &&
    a.every((p, i) => Math.abs(p[0] - b[i][0]) <= boundaryMs + FP && Math.abs(p[1] - b[i][1]) <= boundaryMs + FP)
  );
}

export function periodListsMatch(expected: Period[], computed: Period[], boundaryMs: number, sliverMs: number | null): boolean {
  if (sliverMs === null) return periodsMatch(expected, computed, boundaryMs);
  const ev = sliverVariants(expected, sliverMs);
  const cv = sliverVariants(computed, sliverMs);
  return ev.some((e) => cv.some((c) => periodsMatch(e, c, boundaryMs)));
}

const EVENTS = ['civil_dawn', 'sunrise', 'sunset', 'civil_dusk'];

/** Compares a case; returns its failures (empty: the case passes). */
export function compareCase(c: CaseData, r: Result): Failure[] {
  const tol = c.tolerance ?? {};
  const exp = c.expected;
  const failures: Failure[] = [];
  const fail = (field: string, expected: unknown, computed: unknown, note?: string) =>
    failures.push({ field, expected, computed, note });
  const zone: string = c.input.zone;
  const instant = (t: string) => caseInstant(t, c.input.date, zone);

  for (const [field, expected] of Object.entries(exp)) {
    switch (c.kind) {
      case 'sun-events': {
        if (EVENTS.includes(field)) {
          const got: number | null = r[field] ?? null;
          if (expected === 'absent') {
            if (got !== null) fail(field, 'absent', describe(got, zone));
          } else if (expected === 'present') {
            if (got === null) fail(field, 'present', 'absent');
          } else {
            const want = instant(expected);
            const t = (tol.event_minutes ?? 0) * 60000;
            if (got === null || Math.abs(got - want) > t + FP) fail(field, describe(want, zone), describe(got, zone));
          }
          continue;
        }
        const bm = /^(civil_dawn|sunrise|sunset|civil_dusk)_between$/.exec(field);
        if (bm) {
          const got: number | null = r[bm[1]] ?? null;
          const [a, b] = (expected as string[]).map(instant);
          const t = (tol.event_minutes ?? 0) * 60000;
          if (got === null) fail(field, expected, 'absent');
          else {
            const shown = minuteRound(got);
            if (!(a - t <= shown && shown <= b + t)) fail(field, expected, describe(got, zone), `shown as ${describe(shown, zone)}`);
          }
          continue;
        }
        if (field === 'order') {
          const names = expected as string[];
          const times = names.map((n) => r[n] ?? null);
          const ok = times.every((t) => t !== null) && times.every((t, i) => i === 0 || t > times[i - 1]);
          if (!ok) fail(field, names, names.map((n, i) => `${n}=${describe(times[i], zone)}`));
          continue;
        }
        if (field === 'day_length_minutes') {
          if (!numberPasses(field, expected, r[field], tol)) fail(field, expected, r[field]);
          continue;
        }
        break;
      }
      case 'sun-periods': {
        if (field === 'periods') {
          if (r.known !== true) {
            fail(field, expected, 'unknown');
            continue;
          }
          const want: Period[] = (expected as string[][]).map(([s, e]) => [instant(s), instant(e)]);
          const got: Period[] = r.periods;
          const boundary =
            tol.boundary_minutes !== undefined ? tol.boundary_minutes * 60000 : (tol.boundary_seconds ?? 0) * 1000;
          const sliver = tol.sliver_minutes !== undefined ? tol.sliver_minutes * 60000 : null;
          if (!periodListsMatch(want, got, boundary, sliver)) {
            fail(field, want.map((p) => p.map((t) => describe(t, zone))), got.map((p) => p.map((t) => describe(t, zone))));
          }
          continue;
        }
        if (field === 'min_period_count') {
          if (r.known !== true || !(r.periods.length >= expected)) fail(field, `>= ${expected}`, r.known ? r.periods.length : 'unknown');
          continue;
        }
        break;
      }
      case 'overlay': {
        if (field === 'centre_cell') {
          const states: string[] = r.centre_cells;
          if (!states.length || !states.every((s) => s === expected)) fail(field, expected, states);
          continue;
        }
        if (field === 'all_cells' || field === 'known_cells') {
          const cells: { state: string; known: boolean }[] = r.cells;
          const scope = field === 'all_cells' ? cells : cells.filter((x) => x.known);
          const bad = scope.filter((x) => x.state !== expected);
          if (!scope.length || bad.length) fail(field, expected, `${bad.length} of ${scope.length} cells differ (${[...new Set(bad.map((b) => b.state))].join(', ')})`);
          continue;
        }
        if (field === 'regions') {
          const cells: { state: string; n_m: number }[] = r.cells;
          const edge = (tol.edge_cells ?? 0) * r.cell_side_m;
          for (const reg of expected as { north_from_m?: number; north_to_m?: number; state: string }[]) {
            const lo = reg.north_from_m ?? -Infinity;
            const hi = reg.north_to_m ?? Infinity;
            const inside = cells.filter((x) => x.n_m >= lo && x.n_m < hi);
            const checked = inside.filter((x) => Math.abs(x.n_m - lo) > edge && Math.abs(x.n_m - hi) > edge);
            const bad = checked.filter((x) => x.state !== reg.state);
            if (!checked.length || bad.length) fail(`${field} [${lo}, ${hi})`, reg.state, `${bad.length} of ${checked.length} checked cells differ`);
          }
          continue;
        }
        if (field === 'min_point_agreement_percent') {
          const cells: { state: string; point_state: string }[] = r.cells;
          const agree = cells.filter((x) => x.state === x.point_state).length;
          const pct = (agree * 100) / cells.length;
          if (!(cells.length > 0 && pct >= expected)) fail(field, `>= ${expected}`, `${pct.toFixed(3)} (${agree} of ${cells.length})`);
          continue;
        }
        if (field === 'shade5_tiles_only') {
          const outside: string[] = r.tiles_outside_shade5;
          const got = outside.length === 0;
          if (got !== expected) fail(field, expected, got, outside.length ? `read outside: ${outside.slice(0, 10).join(' ')}` : undefined);
          continue;
        }
        break;
      }
      case 'horizon': {
        if (Array.isArray(c.input.azimuth_deg) && field !== 'eye_m') {
          const got = (r.azimuths as Result[]).map((x) => x[field]);
          if (!valuePasses(field, expected, got, tol)) fail(field, expected, got);
          continue;
        }
        break;
      }
      case 'coordinate-search': {
        if (field === 'positions') {
          const got = r.positions;
          if (!valuePasses('positions', expected, got, tol)) fail(field, expected, got);
          continue;
        }
        break;
      }
      default:
        break;
    }
    // Generic field (README 2.7), with points (2.2): one value per point.
    if (Array.isArray(c.input.points) && !['tiles'].includes(field) && c.kind !== 'distance') {
      const got = (r.points as Result[]).map((x) => x[field]);
      if (!got.every((g) => g !== undefined)) fail(field, expected, got, 'not computed');
      else if (!valuePasses(field, expected, got, tol)) fail(field, expected, got);
      continue;
    }
    if (Array.isArray(c.input.points) && field === 'tiles') {
      const got = (r.points as Result[]).map((x) => [...x.tiles].sort());
      const want = (expected as string[][]).map((s) => [...s].sort());
      if (JSON.stringify(got) !== JSON.stringify(want)) fail(field, want, got);
      continue;
    }
    if (field === 'tiles') {
      // A set (README 3.6).
      const got = [...(r.tiles ?? [])].sort();
      const want = [...(expected as string[])].sort();
      if (JSON.stringify(got) !== JSON.stringify(want)) fail(field, want, got);
      continue;
    }
    if (!(field in r)) {
      fail(field, expected, undefined, 'the runner cannot compute this field');
      continue;
    }
    if (!valuePasses(field, expected, r[field], tol)) fail(field, expected, r[field]);
  }
  return failures;
}

export { MalformedCase };
