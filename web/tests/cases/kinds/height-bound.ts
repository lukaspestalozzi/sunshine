// The kind `height-bound` (spec/cases/README.md 3.8): the height bound H of TERR-5 at a position.
// Input: `lat`, `lon`, or `points`. Expected: `height_bound_m`, exact.

import type { CaseFile } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/horizon.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  if (c.input.has('points')) {
    const bounds = c.input
      .tuples('points', 2)
      .map(([lat, lon]) => ctx.calc.heightBound({ lat: lat ?? NaN, lon: lon ?? NaN }));
    return compareNumber(c, 'height_bound_m', bounds);
  }
  const p = { lat: c.input.number('lat'), lon: c.input.number('lon') };
  return compareNumber(c, 'height_bound_m', ctx.calc.heightBound(p));
}
