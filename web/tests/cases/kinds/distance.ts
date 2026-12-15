// The kind `distance` (spec/cases/README.md 3.16): the great-circle distance of EARTH-6 on the
// sphere of EARTH-3. Input: `from` ([lat, lon]), `to` (a list of [lat, lon]).

import type { CaseFile } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/earth.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const [fromLat = Number.NaN, fromLon = Number.NaN] = c.input.tuple('from', 2);
  const from = { lat: fromLat, lon: fromLon };
  const distances = c.input
    .tuples('to', 2)
    .map(([lat = Number.NaN, lon = Number.NaN]) => ctx.calc.distanceMetres(from, { lat, lon }));
  return compareNumber(c, 'distances_m', distances);
}
