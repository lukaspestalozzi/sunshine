// Pixels of the screen (steps 135, 146 and 230; D5.5): a screenshot of a clip, decoded on the
// harness's blank page. Package 02 wrote the interface; package 12 owns the file.

import type { Box } from './boxes.ts';
import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

/** The pixels of a clip, row by row, as RGBA bytes. */
export interface Pixmap {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

export interface Pixels extends WorldPart {
  /** The pixels of a box of the window as the screen shows them now. */
  read(clip: Box): Promise<Pixmap>;
}

export function createPixels(_world: World): Pixels {
  return { read: unwritten('pixels', '12') };
}
