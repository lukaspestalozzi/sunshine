/**
 * The picture of one step of a `Sun & shade` day over its visible area (SHADE-8, UI-34, UI-35):
 * north-up, in the area's Web-Mercator pixels at one pixel per pt (DOM-5), opaque colours that the
 * map draws at the chosen `Overlay opacity`, so that a change of opacity needs no new picture.
 * Shade cells take Shade; unknown cells the Hatch stripes, clear between them; sun cells and cells
 * no layer computed stay clear.
 *
 * A step can be made of several layers (SHADE-14): the cells reused from earlier days, each within
 * its own computed area, and the cells computed for this area. Each pixel takes the first layer
 * whose area holds it, so reused and new parts meet without a gap or a doubled tint.
 *
 * The stripes rise to the right, 2 px wide every 6 px along a row, phased on global Mercator pixels
 * so that they continue across cells, layers and areas (UI-35).
 */
import { type GeoRect, type MapView, latitudeOfMercatorY, longitudeOfMercatorX, mercatorX, mercatorY } from '../geo';
import { layerLayout, type StepResult } from './day';
import { toFrame } from './frame';
import type { CellLayout } from './grid';
import { packedState } from './packed';
import { CELL_SHADE, CELL_UNKNOWN } from './step';

/** UI-33's Shade and Hatch, RGBA. */
export const SHADE_RGBA = [0x3a, 0x64, 0x96, 0xff] as const;
export const HATCH_RGBA = [0x66, 0x71, 0x7d, 0xff] as const;
export const HATCH_PERIOD_PX = 6;
export const HATCH_STRIPE_PX = 2;

export interface OverlayLayer {
  readonly layout: CellLayout;
  /** The cells' states, 2 bits each (./packed.ts), in layout order. */
  readonly packed: Uint8Array;
  /** The layer's own computed area: only pixels inside it take this layer; none for the last. */
  readonly clip?: GeoRect;
}

export interface OverlayImage {
  readonly width: number;
  readonly height: number;
  /** Row by row from the north-west corner, 4 bytes per pixel. */
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
}

/** Pixels between the exact frame positions; in between s and v are interpolated linearly. */
const BLOCK = 8;

export function renderOverlay(view: MapView, layers: readonly OverlayLayer[]): OverlayImage {
  const width = Math.max(1, Math.round(view.widthPt));
  const height = Math.max(1, Math.round(view.heightPt));
  const rgba = new Uint8ClampedArray(width * height * 4);
  const world = 512 * 2 ** view.zoom;
  const left = mercatorX(view.lon) * world - width / 2;
  const top = mercatorY(view.lat) * world - height / 2;
  // Exact per row and per column: Mercator separates latitude and longitude.
  const lats = new Float64Array(height);
  const lons = new Float64Array(width);
  for (let y = 0; y < height; y++) lats[y] = latitudeOfMercatorY((top + y + 0.5) / world);
  for (let x = 0; x < width; x++) lons[x] = longitudeOfMercatorX((left + x + 0.5) / world);

  // Per pixel, the index of the layer it takes; 255 for none.
  const owner = new Uint8Array(width * height).fill(255);
  layers.forEach((layer, index) => {
    const clip = layer.clip;
    for (let y = 0; y < height; y++) {
      const lat = lats[y] as number;
      if (clip !== undefined && (lat < clip.south || lat > clip.north)) continue;
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        if (owner[p] !== 255) continue;
        const lon = lons[x] as number;
        if (clip !== undefined && (lon < clip.west || lon > clip.east)) continue;
        owner[p] = index;
      }
    }
  });

  const cols = Math.ceil((width - 1) / BLOCK) + 1;
  const rows = Math.ceil((height - 1) / BLOCK) + 1;
  const gridS = new Float64Array(cols * rows);
  const gridV = new Float64Array(cols * rows);
  // Whole pixels at once, in the platform's byte order (the bytes stay R, G, B, A).
  const words = new Uint32Array(rgba.buffer);
  const shadeWord = word(SHADE_RGBA);
  const hatchWord = word(HATCH_RGBA);
  layers.forEach((layer, index) => {
    const { frame, cellM, firstLine, lineCount, kMin, kMax, offset } = layer.layout;
    const perCell = 1 / cellM;
    for (let r = 0; r < rows; r++) {
      const y = Math.min(r * BLOCK, height - 1);
      for (let c = 0; c < cols; c++) {
        const x = Math.min(c * BLOCK, width - 1);
        const f = toFrame(frame, lats[y] as number, lons[x] as number);
        gridS[r * cols + c] = f.s * perCell;
        gridV[r * cols + c] = f.v * perCell;
      }
    }
    const lastBlock = cols - 2 < 0 ? 0 : cols - 2;
    for (let y = 0; y < height; y++) {
      const r0 = Math.min(Math.floor(y / BLOCK), rows - 2 < 0 ? 0 : rows - 2);
      const r1 = Math.min(r0 + 1, rows - 1);
      const y0 = Math.min(r0 * BLOCK, height - 1);
      const y1 = Math.min(r1 * BLOCK, height - 1);
      const fy = y1 > y0 ? (y - y0) / (y1 - y0) : 0;
      const gy = Math.floor(top + y);
      const row = y * width;
      // Per block of columns: s and v (in cells) are linear in x between its two exact columns.
      for (let c0 = 0; c0 <= lastBlock; c0++) {
        const c1 = Math.min(c0 + 1, cols - 1);
        const x0 = Math.min(c0 * BLOCK, width - 1);
        const x1 = Math.min(c1 * BLOCK, width - 1);
        const xEnd = c0 === lastBlock ? width : x1;
        const i0 = r0 * cols;
        const i1 = r1 * cols;
        const sA = (gridS[i0 + c0] as number) * (1 - fy) + (gridS[i1 + c0] as number) * fy;
        const sB = (gridS[i0 + c1] as number) * (1 - fy) + (gridS[i1 + c1] as number) * fy;
        const vA = (gridV[i0 + c0] as number) * (1 - fy) + (gridV[i1 + c0] as number) * fy;
        const vB = (gridV[i0 + c1] as number) * (1 - fy) + (gridV[i1 + c1] as number) * fy;
        const perPx = 1 / (x1 > x0 ? x1 - x0 : 1);
        const dS = (sB - sA) * perPx;
        const dV = (vB - vA) * perPx;
        for (let x = x0; x < xEnd; x++) {
          const p = row + x;
          if (owner[p] !== index) continue;
          const l = Math.round(vA + dV * (x - x0)) - firstLine;
          if (l < 0 || l >= lineCount) continue;
          const k = Math.round(sA + dS * (x - x0));
          const k0 = kMin[l] as number;
          if (k < k0 || k > (kMax[l] as number)) continue;
          const state = packedState(layer.packed, (offset[l] as number) + k - k0);
          if (state === CELL_SHADE) words[p] = shadeWord;
          else if (state === CELL_UNKNOWN && stripe(Math.floor(left + x), gy)) words[p] = hatchWord;
        }
      }
    }
  });
  return { width, height, rgba };
}

/** UI-35: whether a global Mercator pixel lies on a stripe rising to the right. */
export function stripe(gx: number, gy: number): boolean {
  const m = (gx + gy) % HATCH_PERIOD_PX;
  return (m < 0 ? m + HATCH_PERIOD_PX : m) < HATCH_STRIPE_PX;
}

/** A colour as one pixel of a Uint32Array over RGBA bytes, in the platform's byte order. */
function word(colour: readonly [number, number, number, number]): number {
  return new Uint32Array(Uint8ClampedArray.from(colour).buffer)[0] as number;
}

/** Layouts of layers by their identity, so that a step's layers are laid out once. */
export class LayoutCache {
  private readonly layouts = new Map<string, CellLayout>();

  constructor(private readonly capacity = 32) {}

  of(view: MapView, cellPt: number, sunAzimuthDeg: number): CellLayout {
    const key = `${view.lat},${view.lon},${view.zoom},${view.widthPt}x${view.heightPt},${cellPt},${sunAzimuthDeg}`;
    let layout = this.layouts.get(key);
    if (layout === undefined) {
      layout = layerLayout(view, cellPt, sunAzimuthDeg);
      if (this.layouts.size >= this.capacity) this.layouts.delete(this.layouts.keys().next().value as string);
    } else this.layouts.delete(key);
    this.layouts.set(key, layout);
    return layout;
  }
}

/** The picture of a step of a day over the day's own area. */
export function renderStep(view: MapView, result: StepResult, layouts: LayoutCache): OverlayImage {
  return renderOverlay(
    view,
    result.layers.map((layer) => ({
      layout: layouts.of(layer.view, layer.cellPt, layer.sunAzimuthDeg),
      packed: layer.packed,
      clip: layer.clip,
    })),
  );
}

/** A cell of a step at a position: the layer that holds it, its line and index, its state. */
export interface CellAt {
  readonly layer: number;
  readonly layout: CellLayout;
  readonly l: number;
  readonly k: number;
  readonly state: number;
}

/**
 * The cell at a position, from the first layer whose area holds it, as the picture shows it;
 * undefined where that layer has no cell there.
 */
export function cellAt(result: StepResult, lat: number, lon: number, layouts: LayoutCache): CellAt | undefined {
  for (let i = 0; i < result.layers.length; i++) {
    const layer = result.layers[i] as StepResult['layers'][number];
    const c = layer.clip;
    if (lat < c.south || lat > c.north || lon < c.west || lon > c.east) continue;
    const layout = layouts.of(layer.view, layer.cellPt, layer.sunAzimuthDeg);
    const p = toFrame(layout.frame, lat, lon);
    const l = Math.round(p.v / layout.cellM) - layout.firstLine;
    if (l < 0 || l >= layout.lineCount) return undefined;
    const k = Math.round(p.s / layout.cellM);
    const k0 = layout.kMin[l] as number;
    if (k < k0 || k > (layout.kMax[l] as number)) return undefined;
    return { layer: i, layout, l, k, state: packedState(layer.packed, (layout.offset[l] as number) + k - k0) };
  }
  return undefined;
}

/**
 * The state of the cell at a position (TIME-15: the cell under the crosshair), from the first
 * layer whose area holds it; 0 where no layer computed one.
 */
export function stateAt(result: StepResult, lat: number, lon: number, layouts: LayoutCache): number {
  return cellAt(result, lat, lon, layouts)?.state ?? 0;
}
