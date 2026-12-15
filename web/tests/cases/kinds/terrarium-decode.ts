// The kind `terrarium-decode` (spec/cases/README.md 3.5): the height of a Terrarium-encoded pixel
// (TERR-1). Input: `rgb`, colours `#RRGGBB`. Expected: `heights_m`, one per colour.

import { type CaseFile, parseColour } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

export async function check(c: CaseFile, ctx: CaseContext): Promise<Finding[]> {
  const heights = c.input.strings('rgb').map((colour) => ctx.calc.terrariumHeight(...parseColour(colour)));
  return compareNumber(c, 'heights_m', heights);
}
