// The kind `wgs84-to-lv95` (spec/cases/README.md 3.12): the Swiss grid LV95 coordinates of a
// position by swisstopo's approximate formulas (EARTH-5), and whether the position lies in the
// area of use of LV95, its bounds included. Input: `lat` and `lon`, or `lat_dms` and `lon_dms`
// (README 2.1), or `points` (README 2.2).

import { type CaseFile, MalformedCase } from '../case-file.ts';
import { compareExact, compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/earth.ts');

/** README 2.1: `[degrees, minutes, seconds]`, all non-negative: degrees + minutes / 60 + seconds / 3600. */
function fromDms(c: CaseFile, name: string): number {
  const [d = Number.NaN, m = Number.NaN, s = Number.NaN] = c.input.tuple(name, 3);
  if (!(d >= 0 && m >= 0 && s >= 0)) throw new MalformedCase(`input.${name} must hold non-negative numbers`);
  return d + m / 60 + s / 3600;
}

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const points = c.input.has('points');
  const positions = points
    ? c.input.tuples('points', 2).map(([lat = Number.NaN, lon = Number.NaN]) => ({ lat, lon }))
    : c.input.has('lat_dms') || c.input.has('lon_dms')
      ? [{ lat: fromDms(c, 'lat_dms'), lon: fromDms(c, 'lon_dms') }]
      : [{ lat: c.input.number('lat'), lon: c.input.number('lon') }];
  const grid = positions.map((p) => ctx.calc.wgs84ToLv95(p));
  const defined = positions.map((p) => ctx.calc.inLv95Area(p));
  const each = <T>(values: T[]): T | T[] => (points ? values : (values[0] as T));
  return [
    ...compareNumber(c, 'e_m', each(grid.map((g) => g.e))),
    ...compareNumber(c, 'n_m', each(grid.map((g) => g.n))),
    ...compareExact(c, 'defined', each(defined)),
  ];
}
