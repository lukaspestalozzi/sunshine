/** Kind `height-bound` (README 3.8): DOM-25's height bound H at each position. */
import { heightBound as appHeightBound } from '../../../src/core/horizon/height-bound';
import type { KindAdapter } from '../engine/adapter';
import { positionsOf, shaped } from './terrain-common';

export const heightBound: KindAdapter<'height-bound'> = (input) => {
  const { positions, many } = positionsOf(input);
  return Promise.resolve({
    height_bound_m: shaped(
      positions.map(([lat, lon]) => appHeightBound(lat, lon)),
      many,
    ),
  });
};
