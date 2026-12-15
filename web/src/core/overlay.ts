// The overlay's grid and the cells of one step (OVL-3, OVL-4; D4.3). A typed stub: package 19
// writes the bodies.
// biome-ignore-all lint/correctness/noUnusedFunctionParameters: a stub names its parameters as D4 does

import type { SunPosition } from './sun.ts';
import type { Terrain } from './terrain.ts';
import type { Instant, ViewArea } from './types.ts';

/** Cells are squares of cellPt on a lattice fixed to the world at `zoom`: cell (c, r) covers the world pt
 *  [c * cellPt, (c + 1) * cellPt) x [r * cellPt, (r + 1) * cellPt). The lattice does not move with the view,
 *  so cells of two views of one zoom and cell size coincide (OVL-8). */
export interface OverlayGrid {
  readonly zoom: number;
  readonly cellPt: number;
  readonly c0: number;
  readonly r0: number;
  readonly cols: number;
  readonly rows: number;
}

/** The cells that the resting view shows, with at most the cells that its edge cuts (OVL-3). */
export function overlayGrid(view: ViewArea, cellPt: number): OverlayGrid {
  throw new Error('not implemented: overlayGrid');
}

export const CELL_SUN = 0,
  CELL_SHADE = 1,
  CELL_UNKNOWN = 2,
  CELL_NIGHT = 3;

/** One byte per cell, row by row from the north-west. At night every cell is CELL_NIGHT and no tile is read (SKY-4). */
export function computeOverlayStep(
  terrain: Terrain,
  grid: OverlayGrid,
  t: Instant,
  opts?: { sun?: SunPosition; signal?: AbortSignal },
): Promise<Uint8Array> {
  throw new Error('not implemented: computeOverlayStep');
}

/** The hatching of LOOK-3 in world pt, fixed to the terrain: true where a Hatch stripe lies. */
export function hatchAt(worldXPt: number, worldYPt: number): boolean {
  throw new Error('not implemented: hatchAt');
}
