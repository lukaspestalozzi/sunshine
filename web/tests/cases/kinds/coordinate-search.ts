// The kind `coordinate-search` (spec/cases/README.md 3.15): search texts recognised as coordinates
// (FIND-6), LV95 converted with swisstopo's approximate formulas (EARTH-5). Input: `texts`, as typed.
// Expected: `positions`, one `[lat, lon]` per text. A text that the app searches as a name has no
// position: its element is null, and the comparison fails it.

import type { CaseFile } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/coords-parse.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const positions = c.input.strings('texts').map((text) => {
    const p = ctx.calc.parseCoordinates(text);
    return p === null ? null : [p.lat, p.lon];
  });
  return compareNumber(c, 'positions', positions);
}
