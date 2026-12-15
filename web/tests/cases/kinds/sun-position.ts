// The kind `sun-position` (spec/cases/README.md 3.1): for a position and an instant, the sun
// position of SKY-1, the apparent elevation of SKY-2 and the threshold "above the horizon" of SKY-3.
// Input: `lat`, `lon`, `date`, `time`, `zone`.

import type { CaseFile } from '../case-file.ts';
import { caseInstant } from '../case-time.ts';
import { compareExact, compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/sun.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  const t = caseInstant(c.input.string('date'), c.input.string('time'), c.input.string('zone'));
  const { azimuth, elevation } = ctx.calc.sunPosition(t, p);
  const apparent = ctx.calc.apparentElevation(elevation);
  return [
    ...compareNumber(c, 'azimuth_deg', azimuth),
    ...compareNumber(c, 'elevation_deg', apparent),
    ...compareNumber(c, 'geometric_elevation_deg', elevation),
    ...compareNumber(c, 'refraction_deg', apparent - elevation),
    ...compareExact(c, 'elevation_below_zero', apparent < 0),
    ...compareExact(c, 'above_horizon', elevation >= ctx.calc.SUNRISE_ELEVATION),
  ];
}
