// The image of a `Sun & shade` step (SHADE-8, UI-34, UI-35): one north-up image of an area at one
// pixel per pt of its map zoom, each pixel the state of the cell under its centre, drawn opaque
// (the map layer applies `Overlay opacity`). Shade is Shade #3A6496; unknown is the hatching of
// UI-35, Hatch #66717D where (⌊x⌋ + ⌊y⌋) mod 8 < 2 with x, y in pt from the image's top-left
// (north-west) corner, clear between the stripes; sun is clear. A step combined from several grids
// (SHADE-14) takes, at each pixel, the first layer whose bounds hold the pixel's centre and whose
// grid has a cell there. The frame is projected once per row and once per column. One grid and
// several take the same operations (a layer without bounds has unbounded ones, and a clear pixel
// is always marked decided), so that a step combined after a pan, drawn after steps of one grid,
// does not make the engine recompile the drawing (PERF-8). Pure.

import { CODE_SHADE, CODE_SUN, gridGeometry, viewMerc, type GridGeometry, type OverlayView } from './overlay-grid';

const D2R = Math.PI / 180;

export interface RasterLayer {
  geometry: GridGeometry;
  /** Packed 2-bit codes (overlay-grid.ts). */
  codes: Uint8Array;
  bounds: { x0: number; x1: number; y0: number; y1: number } | null;
}

/** Shade #3A6496 and Hatch #66717D, opaque, as little-endian RGBA words. */
const SHADE_WORD = 0xff96643a;
const HATCH_WORD = 0xff7d7166;
/** A pixel decided clear; cleared at the end. */
const DECIDED = 1;
const UNBOUNDED = { x0: -Infinity, x1: Infinity, y0: -Infinity, y1: Infinity };

export function imageSize(view: OverlayView): { width: number; height: number } {
  return { width: Math.max(1, Math.round(view.width)), height: Math.max(1, Math.round(view.height)) };
}

/** Draws the layers into an RGBA image of the view's area (`out` is reused when it fits). */
export function rasterize(view: OverlayView, layers: RasterLayer[], out?: Uint8ClampedArray): { rgba: Uint8ClampedArray; width: number; height: number } {
  const { width, height } = imageSize(view);
  const rgba = out && out.length === width * height * 4 ? out : new Uint8ClampedArray(width * height * 4);
  const words = new Uint32Array(rgba.buffer, rgba.byteOffset, width * height);
  words.fill(0);
  const m = viewMerc(view);
  const world = 512 * 2 ** view.zoom;
  // Per column: the longitude; per layer, sin and cos of its difference to the layer's centre.
  const cols = layers.map((l) => {
    const s = new Float64Array(width);
    const c = new Float64Array(width);
    for (let i = 0; i < width; i++) {
      const mx = m.x0 + (i + 0.5) / world;
      const dl = (mx * 360 - 180 - l.geometry.lon0) * D2R;
      s[i] = Math.sin(dl);
      c[i] = Math.cos(dl);
    }
    return { s, c };
  });
  const colMx = new Float64Array(width);
  for (let i = 0; i < width; i++) colMx[i] = m.x0 + (i + 0.5) / world;
  const nl = layers.length;
  const bounds = layers.map((l) => l.bounds ?? UNBOUNDED);
  // Per layer, the columns inside its bounds.
  const colRange = bounds.map((b): [number, number] => {
    let i0 = 0;
    while (i0 < width && colMx[i0] < b.x0) i0++;
    let i1 = width;
    while (i1 > i0 && colMx[i1 - 1] > b.x1) i1--;
    return [i0, i1];
  });
  for (let j = 0; j < height; j++) {
    const my = m.y0 + (j + 0.5) / world;
    const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * my)));
    const sp = Math.sin(lat);
    const cp = Math.cos(lat);
    const row = j * width;
    for (let li = 0; li < nl; li++) {
      const L = layers[li];
      const b = bounds[li];
      if (my < b.y0 || my > b.y1) continue;
      const g = L.geometry;
      const nA = g.cosLat0 * sp;
      const nB = g.sinLat0 * cp;
      const wA = g.sinLat0 * sp;
      const wB = g.cosLat0 * cp;
      const sinA = g.sinA;
      const cosA = g.cosA;
      const inv = 1 / g.cs;
      const kMin = g.kMin;
      const nLines = g.nLines;
      const j0 = g.j0;
      const count = g.count;
      const offset = g.offset;
      const codes = L.codes;
      const { s: sdl, c: cdl } = cols[li];
      const [i0, i1] = colRange[li];
      for (let i = i0; i < i1; i++) {
        const idx = row + i;
        if (words[idx] !== 0) continue; // decided by an earlier layer
        const e = cp * sdl[i];
        const n = nA - nB * cdl[i];
        const w = wA + wB * cdl[i];
        const u = (e * cosA - n * sinA) / w;
        const v = (e * sinA + n * cosA) / w;
        const line = Math.floor(u * inv + 0.5) - kMin;
        if (line < 0 || line >= nLines) continue;
        const jj = Math.floor(v * inv + 0.5) - j0[line];
        if (jj < 0 || jj >= count[line]) continue;
        const c = offset[line] + jj;
        const code = (codes[c >> 2] >> ((c & 3) << 1)) & 3;
        // Sun is clear, but decided: later layers must not draw here.
        if (code === CODE_SUN) words[idx] = DECIDED;
        else if (code === CODE_SHADE) words[idx] = SHADE_WORD;
        else words[idx] = ((i + j) & 7) < 2 ? HATCH_WORD : DECIDED;
      }
    }
  }
  // Decided clear becomes clear.
  for (let k = 0; k < words.length; k++) if (words[k] === DECIDED) words[k] = 0;
  return { rgba, width, height };
}

/** A layer of a grid computed for `view` with cells of `cellPt` aligned with `azimuth`. */
export function layerOf(view: OverlayView, cellPt: number, azimuth: number, codes: Uint8Array, bounds: RasterLayer['bounds']): RasterLayer {
  return { geometry: gridGeometry(view, cellPt, azimuth), codes, bounds };
}
