// The kind `sun-periods` (spec/cases/README.md 3.4): the sun periods of the selected day at a
// position (LIGHT-2), by the app's `sunPeriods`, from the position's horizon (`computeHorizon` on the
// tiles of `dem`, all 1440 azimuths) or from a synthetic complete horizon (`completeHorizon`).
//
// `periods` is compared as README 3.4 says: without `sliver_minutes` period by period, each boundary
// within `boundary_minutes` or `boundary_seconds`; with it, the two lists also match when removing
// short periods and joining periods across short gaps, in either list, any number of times, makes
// them match that way. Every combination is tried. An unknown result (LIGHT-2) matches no list.

import { type CaseFile, MalformedCase } from '../case-file.ts';
import { caseInstant, showInstant } from '../case-time.ts';
import { compareAtLeast, compareTime, expects, type Finding, ownFinding } from '../compare.ts';
import type { CaseContext } from '../context.ts';
import { localDate } from './day-steps.ts';

type Core = typeof import('../../../src/core/horizon.ts') &
  typeof import('../../../src/core/sunshine.ts') &
  typeof import('../../../src/core/time.ts');

type Pair = readonly [number, number];

const UNITS: Readonly<Record<string, number>> = { boundary_minutes: 60_000, boundary_seconds: 1000 };

/** A tolerance entry of the case, in milliseconds; 0 where the case gives none. */
function toleranceMs(c: CaseFile, names: readonly string[], unit: (name: string) => number): number {
  const present = names.filter((n) => Object.hasOwn(c.tolerance, n));
  if (present.length > 1)
    throw new MalformedCase(`[tolerance] gives ${present.join(' and ')}: one of them is expected`);
  if (present.length === 0) return 0;
  const name = present[0] as string;
  const v = c.tolerance[name];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new MalformedCase(`tolerance.${name} must be a number, 0 or more, found ${JSON.stringify(v)}`);
  return v * unit(name);
}

/** Every list that steps (a) and (b) of README 3.4 make from a list, the list itself included. */
export function variants(list: readonly Pair[], sliverMs: number): Pair[][] {
  const seen = new Map<string, Pair[]>();
  const queue: Pair[][] = [[...list]];
  while (queue.length > 0) {
    const l = queue.pop() as Pair[];
    const key = JSON.stringify(l);
    if (seen.has(key)) continue;
    seen.set(key, l);
    for (let i = 0; i < l.length; i++) {
      const [s, e] = l[i] as Pair;
      // (a) a period shorter than s is removed
      if (e - s < sliverMs) queue.push([...l.slice(0, i), ...l.slice(i + 1)]);
      // (b) two consecutive periods across a gap shorter than s become one
      const next = l[i + 1];
      if (next !== undefined && next[0] - e < sliverMs) queue.push([...l.slice(0, i), [s, next[1]], ...l.slice(i + 2)]);
    }
  }
  return [...seen.values()];
}

const matches = (a: readonly Pair[], b: readonly Pair[], tolMs: number): boolean =>
  a.length === b.length &&
  a.every((p, i) => {
    const q = b[i] as Pair;
    return Math.abs(p[0] - q[0]) <= tolMs + 1e-3 && Math.abs(p[1] - q[1]) <= tolMs + 1e-3;
  });

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const calc = ctx.calc;
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const dateText = c.input.string('date');
  const zoneId = c.input.string('zone');
  let horizon: import('../../../src/core/horizon.ts').Horizon;
  if (c.input.has('horizon_deg')) {
    if (c.dem.length > 0) throw new MalformedCase('a case with horizon_deg has dem = [] (README 3.4)');
    horizon = calc.completeHorizon(c.input.number('horizon_deg'));
  } else horizon = await calc.computeHorizon(ctx.terrain(c.dem), p);

  const result = calc.sunPeriods(localDate(dateText), p, calc.zoneRules(zoneId), horizon);
  const computed: Pair[] = result.periods.map((q) => [q.start, q.end]);
  const shown = result.complete
    ? computed.map(([s, e]) => [showInstant(s, zoneId), showInstant(e, zoneId)])
    : 'unknown';

  const findings: Finding[] = [];
  if (expects(c, 'periods')) {
    const expectedValue = c.expected.periods;
    if (
      !Array.isArray(expectedValue) ||
      !expectedValue.every((q) => Array.isArray(q) && q.length === 2 && q.every((t) => typeof t === 'string'))
    )
      throw new MalformedCase('expected.periods must be a list of [start, end] time pairs');
    const expected: Pair[] = (expectedValue as string[][]).map(([s, e]) => [
      caseInstant(dateText, s as string, zoneId),
      caseInstant(dateText, e as string, zoneId),
    ]);
    const boundaries = ['boundary_minutes', 'boundary_seconds'];
    if (!result.complete) findings.push(ownFinding(c, 'periods', false, 'unknown', { tolerance: boundaries }));
    else if (!Object.hasOwn(c.tolerance, 'sliver_minutes'))
      findings.push(...compareTime(c, 'periods', computed, { tolerance: boundaries }));
    else {
      const tol = toleranceMs(c, boundaries, (n) => UNITS[n] as number);
      const sliver = toleranceMs(c, ['sliver_minutes'], () => 60_000);
      const mine = variants(computed, sliver);
      const theirs = variants(expected, sliver);
      const ok = mine.some((a) => theirs.some((b) => matches(a, b, tol)));
      findings.push(ownFinding(c, 'periods', ok, shown, { tolerance: [...boundaries, 'sliver_minutes'] }));
    }
  }
  findings.push(...compareAtLeast(c, 'min_period_count', result.complete ? computed.length : Number.NaN));
  return findings;
}
