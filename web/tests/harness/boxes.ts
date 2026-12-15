// Boxes of elements in pt and their relations (openspec/STEPS.md 6.11). Package 02 wrote the
// interface; package 12 owns the file.

import type { Target } from './params.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

/** A box of the window in pt, from its top left corner. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Boxes extends WorldPart {
  /** The box of the one element of a target. */
  of(target: Target): Promise<Box>;
  /** The window, without the insets (step 45). */
  safeArea(): Promise<Box>;
}

export function createBoxes(_world: World): Boxes {
  const later = unwritten('boxes', '12');
  return { of: later, safeArea: later };
}
