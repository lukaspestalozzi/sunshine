/** Kind `terrarium-decode` (README 3.5): the app's Terrarium decoding of each colour (DOM-8, ELEV-2). */
import { heightOf } from '../../../src/core/elevation/terrarium';
import type { KindAdapter } from '../engine/adapter';
import { rgbOf } from './terrain-common';

export const terrariumDecode: KindAdapter<'terrarium-decode'> = (input) =>
  Promise.resolve({ heights_m: (input.rgb ?? []).map((c) => heightOf(...rgbOf(c))) });
