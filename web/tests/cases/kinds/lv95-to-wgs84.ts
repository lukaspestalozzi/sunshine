// The kind `lv95-to-wgs84` (spec/cases/README.md 3.13): the WGS84 position of LV95 coordinates by
// swisstopo's approximate formulas (EARTH-5, FIND-6). Input: `e_m`, `n_m`.

import type { CaseFile } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/earth.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const p = ctx.calc.lv95ToWgs84(c.input.number('e_m'), c.input.number('n_m'));
  return [...compareNumber(c, 'lat', p.lat), ...compareNumber(c, 'lon', p.lon)];
}
