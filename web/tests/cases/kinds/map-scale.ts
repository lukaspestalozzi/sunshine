// The kind `map-scale` (spec/cases/README.md 3.11): the scale of the map (EARTH-4) at the centre of
// a view and the view's width on the ground. Input: `lat`, `lon`, `zoom`, `width_pt`, `height_pt`.

import type { CaseFile } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/earth.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const lat = c.input.number('lat');
  c.input.number('lon'); // the scale depends on the latitude only
  const zoom = c.input.number('zoom');
  const widthPt = c.input.number('width_pt');
  c.input.number('height_pt'); // the width on the ground does not depend on the height
  const mPerPt = ctx.calc.metresPerPt(lat, zoom);
  return [...compareNumber(c, 'm_per_pt', mPerPt), ...compareNumber(c, 'width_km', (widthPt * mPerPt) / 1000)];
}
