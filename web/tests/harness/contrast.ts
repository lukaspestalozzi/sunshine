// Colours and contrast of an element (steps 136 and 137). Package 02 wrote the interface; package
// 12 owns the file.

import type { Target } from './params.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface Contrast extends WorldPart {
  /** The contrast ratio of the element's text against what lies behind it (WCAG 2). */
  ofText(target: Target): Promise<number>;
}

export function createContrast(_world: World): Contrast {
  return { ofText: unwritten('contrast', '12') };
}
