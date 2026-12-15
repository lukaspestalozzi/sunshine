// Paints the overlay's cells into its canvas (OVL-3, OVL-5, LOOK-1, LOOK-3; D4.11, D8 decision 11).
//
// - The cells become a bitmap in the grid's own world pt at the zoom of its grid, one bitmap pixel per
//   device pixel: shade and night in Shade, sun clear, unknown in the hatching of `hatchAt` (Hatch stripes
//   on Fog, fixed to the world, so continuous across cells and steps), all at full strength; the layer's
//   CSS opacity is the setting `Overlay opacity`.
// - The bitmap is drawn where the camera shows the grid, moved and scaled with the map, without smoothing,
//   so that cell edges stay crisp and no pixel blends two colours (OVL-5, step 239). At the grid's own zoom
//   it is drawn on whole device pixels.

import { worldSize } from '../../core/earth.ts';
import { CELL_NIGHT, CELL_SHADE, CELL_UNKNOWN, hatchAt, type OverlayGrid } from '../../core/overlay.ts';
import { RGB } from '../look/tokens.ts';

/** The cells of one step, as the engine gives them. */
export interface PaintImage {
  readonly grid: OverlayGrid;
  readonly cells: Uint8Array;
}

/** RGBA pixels of a bitmap. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
}

/** The bitmap of the cells at `ratio` device pixels per pt, in the grid's world pt (its north-west first). */
export function overlayPixels(image: PaintImage, ratio: number): Pixels {
  const { grid, cells } = image;
  const cell = grid.cellPt;
  const width = Math.max(0, Math.round(grid.cols * cell * ratio));
  const height = Math.max(0, Math.round(grid.rows * cell * ratio));
  const data = new Uint8ClampedArray(width * height * 4);
  if (width === 0 || height === 0) return { width, height, data };
  const x0 = grid.c0 * cell;
  const y0 = grid.r0 * cell;
  // Each pixel's centre in world pt, and the cell it lies in.
  const wx = new Float64Array(width);
  const col = new Int32Array(width);
  for (let i = 0; i < width; i++) {
    const x = (i + 0.5) / ratio;
    wx[i] = x0 + x;
    col[i] = Math.min(grid.cols - 1, Math.floor(x / cell));
  }
  const [sr, sg, sb] = RGB.shade;
  const [fr, fg, fb] = RGB.fog;
  const [hr, hg, hb] = RGB.hatch;
  for (let j = 0; j < height; j++) {
    const y = (j + 0.5) / ratio;
    const wy = y0 + y;
    const rowAt = Math.min(grid.rows - 1, Math.floor(y / cell)) * grid.cols;
    let p = j * width * 4;
    for (let i = 0; i < width; i++, p += 4) {
      const v = cells[rowAt + (col[i] as number)];
      if (v === CELL_SHADE || v === CELL_NIGHT) {
        data[p] = sr;
        data[p + 1] = sg;
        data[p + 2] = sb;
        data[p + 3] = 255;
      } else if (v === CELL_UNKNOWN) {
        const stripe = hatchAt(wx[i] as number, wy);
        data[p] = stripe ? hr : fr;
        data[p + 1] = stripe ? hg : fg;
        data[p + 2] = stripe ? hb : fb;
        data[p + 3] = 255;
      }
      // sun: left clear
    }
  }
  return { width, height, data };
}

/** Where the camera shows a grid: its north-west corner in pt of the view and its scale. */
export function placement(
  grid: OverlayGrid,
  camera: { readonly centre: { readonly lat: number; readonly lon: number }; readonly zoom: number },
  view: { readonly widthPt: number; readonly heightPt: number },
  project: (p: { lat: number; lon: number }, zoom: number) => { x: number; y: number },
): { x: number; y: number; scale: number } {
  const scale = 2 ** (camera.zoom - grid.zoom);
  const c = project(camera.centre, camera.zoom);
  const world = worldSize(camera.zoom);
  let x = grid.c0 * grid.cellPt * scale - (c.x - view.widthPt / 2);
  const y = grid.r0 * grid.cellPt * scale - (c.y - view.heightPt / 2);
  // The world repeats east and west: the copy of the grid nearest the view.
  const w = grid.cols * grid.cellPt * scale;
  x -= Math.round((x + w / 2 - view.widthPt / 2) / world) * world;
  return { x, y, scale };
}
