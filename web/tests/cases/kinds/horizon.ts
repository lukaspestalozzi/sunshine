// The kind `horizon` (spec/cases/README.md 3.7): the horizon of a position (TERR-4, TERR-5) at one or
// more azimuths, and the height from which it is seen.
//
// The app's `computeHorizon` traces the grid azimuths around each of the case's azimuths (one, or
// the two between which TERR-4 and TERR-5 interpolate), on the case's synthetic terrain or the
// pinned tiles of `dem`; `horizonBounds` gives the direction's angle, bounds and completeness by the
// app's own interpolation.

import type { CaseFile } from '../case-file.ts';
import { MalformedCase } from '../case-file.ts';
import { compareExact, compareNumber, expects, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/horizon.ts') & typeof import('../../../src/core/terrain.ts');

/** The fields that hold one value per azimuth. */
const PER_AZIMUTH = ['angle_deg', 'complete', 'lower_deg', 'upper_deg'] as const;

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const calc = ctx.calc;
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const terrain = c.input.has('terrain') ? ctx.synthetic(p, c.input.table('terrain')) : ctx.terrain(c.dem);
  if (c.input.has('terrain') && c.dem.length > 0)
    throw new MalformedCase('a case on synthetic terrain has dem = [] (README 2.5)');

  const given = c.input.has('azimuth_deg') ? c.input.numberOrNumbers('azimuth_deg') : null;
  const azimuths = given === null ? [] : Array.isArray(given) ? given : [given];
  if (given === null && PER_AZIMUTH.some((f) => expects(c, f)))
    throw new MalformedCase('input.azimuth_deg is needed for every expected field but eye_m');

  const step = 360 / calc.HORIZON_AZIMUTHS;
  const indices = new Set<number>();
  for (const az of azimuths) {
    const position = (((az / step) % calc.HORIZON_AZIMUTHS) + calc.HORIZON_AZIMUTHS) % calc.HORIZON_AZIMUTHS;
    const i = Math.floor(position);
    indices.add(i % calc.HORIZON_AZIMUTHS);
    if (position > i) indices.add((i + 1) % calc.HORIZON_AZIMUTHS);
  }
  const horizon = await calc.computeHorizon(terrain, p, { azimuthIndices: [...indices] });
  const bounds = azimuths.map((az) => calc.horizonBounds(horizon, az));
  // Without azimuths no per-azimuth field is expected (checked above): the helpers then return no finding.
  const none = { lower: Number.NaN, upper: Number.NaN, complete: false };
  const each = <T>(f: (b: (typeof bounds)[number]) => T): T | T[] =>
    Array.isArray(given) ? bounds.map(f) : f(bounds[0] ?? none);

  return [
    ...compareNumber(
      c,
      'angle_deg',
      each((b) => b.lower),
    ),
    ...compareExact(
      c,
      'complete',
      each((b) => b.complete),
    ),
    ...compareNumber(
      c,
      'lower_deg',
      each((b) => b.lower),
    ),
    ...compareNumber(
      c,
      'upper_deg',
      each((b) => b.upper),
    ),
    ...compareNumber(c, 'eye_m', horizon.eye ?? Number.NaN),
  ];
}
