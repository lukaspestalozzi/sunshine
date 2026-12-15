// The kind `point-state` (spec/cases/README.md 3.9): the sunshine state of a position at instants
// (LIGHT-1), by the app's `pointState`, against the horizon of the position (TERR-4, TERR-5) that
// the app's `computeHorizon` gives on the case's synthetic terrain or pinned tiles.
//
// The horizon is traced at the grid azimuths around the sun's azimuth at each instant, between which
// TERR-4 and TERR-5 interpolate: the state needs no other. A synthetic sun (README 2.6) is passed to
// `pointState` as its `sun` argument, with the upper edge that the case gives (`StatedSun`). Night
// is shade (LIGHT-1: "in shade ... where it is night").

import { type CaseFile, MalformedCase } from '../case-file.ts';
import { caseInstant } from '../case-time.ts';
import { compareExact, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/horizon.ts') &
  typeof import('../../../src/core/sun.ts') &
  typeof import('../../../src/core/sunshine.ts');

/** LIGHT-1's three states: night is shade. */
export const lightState = (s: string): string => (s === 'night' ? 'shade' : s);

/** The grid azimuths between which TERR-4 and TERR-5 interpolate an azimuth: one, or two. */
export function gridAround(azimuth: number, count: number): number[] {
  const step = 360 / count;
  const position = (((azimuth / step) % count) + count) % count;
  const i = Math.floor(position) % count;
  return position > Math.floor(position) ? [i, (i + 1) % count] : [i];
}

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const calc = ctx.calc;
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const synthetic = c.input.has('terrain');
  if (synthetic && c.dem.length > 0) throw new MalformedCase('a case on synthetic terrain has dem = [] (README 2.5)');
  const terrain = synthetic ? ctx.synthetic(p, c.input.table('terrain')) : ctx.terrain(c.dem);

  // The instants and suns: computed from date, times and zone, or the synthetic sun of the case.
  let suns: { t: number; sun?: import('../../../src/core/sunshine.ts').StatedSun }[];
  if (c.input.has('sun_azimuth_deg') || c.input.has('upper_edge_deg')) {
    if (c.input.has('times') || c.input.has('date'))
      throw new MalformedCase('a case has either a synthetic sun or a date, times and zone (README 2.6)');
    const azimuth = c.input.number('sun_azimuth_deg');
    const edges = c.input.numberOrNumbers('upper_edge_deg');
    suns = (Array.isArray(edges) ? edges : [edges]).map((edge) => ({
      t: 0,
      sun: { azimuth, elevation: edge - calc.SUN_SEMI_DIAMETER, upperEdge: edge },
    }));
  } else {
    const date = c.input.string('date');
    const zone = c.input.string('zone');
    suns = c.input.strings('times').map((time) => ({ t: caseInstant(date, time, zone) }));
  }

  const azimuths = suns.map(({ t, sun }) => (sun ?? calc.sunPosition(t, p)).azimuth);
  const indices = new Set(azimuths.flatMap((az) => gridAround(az, calc.HORIZON_AZIMUTHS)));
  const horizon = await calc.computeHorizon(terrain, p, { azimuthIndices: [...indices] });
  const states = suns.map(({ t, sun }) => lightState(calc.pointState(t, p, horizon, sun)));
  return compareExact(c, 'states', states);
}
