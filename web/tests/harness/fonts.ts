// Typefaces, sizes and the glyphs of the bundled fonts (steps 138 and 232). Package 02 wrote the
// interface; package 12 owns the file.

import type { Target } from './params.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface Fonts extends WorldPart {
  /** The typeface that the element's text is drawn in, and its size in pt. */
  of(target: Target): Promise<{ readonly family: string; readonly sizePt: number }>;
}

export function createFonts(_world: World): Fonts {
  return { of: unwritten('fonts', '12') };
}
