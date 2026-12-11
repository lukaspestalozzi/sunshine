/**
 * Pixels of the screen for the drawing checks (STEPS.md 6.11, 6.12): device pixels read from a
 * screenshot (as the browser drew them, at the display's density), addressed by page points, and
 * 6.12's counted pixels of the map.
 *
 * A device pixel belongs to an area when its centre lies inside it. Pixels are RGB; screenshots of
 * the page are opaque.
 */
import type { Box } from './dom';
import type { Rgb } from './params';
import type { ScenarioWorld, XY } from './world';

/** A pixel with the page point of its centre. */
export interface Px {
  x: number;
  y: number;
  rgb: Rgb;
}

/** The device pixels of an area: `grid[row][col]`, null where `keep` drops a pixel; and their
 *  page points. Rows and columns are device pixels from the area's top left. */
export interface PixelArea {
  grid: (Rgb | null)[][];
  pixels: Px[];
  dpr: number;
}

/** Reads the device pixels whose centres lie in `area` (page points) and pass `keep`. */
export async function readArea(w: ScenarioWorld, area: Box, keep: (p: XY) => boolean = () => true): Promise<PixelArea> {
  const { image, dpr, origin } = await w.screenshot(area);
  const grid: (Rgb | null)[][] = [];
  const pixels: Px[] = [];
  // Device pixel (i, j) of the screenshot covers page x in [origin.x + i/dpr, origin.x + (i+1)/dpr].
  const i0 = Math.max(0, Math.ceil((area.x - origin.x) * dpr - 0.5));
  const j0 = Math.max(0, Math.ceil((area.y - origin.y) * dpr - 0.5));
  const i1 = Math.min(image.width, Math.floor((area.x + area.width - origin.x) * dpr - 0.5) + 1);
  const j1 = Math.min(image.height, Math.floor((area.y + area.height - origin.y) * dpr - 0.5) + 1);
  for (let j = j0; j < j1; j += 1) {
    const row: (Rgb | null)[] = [];
    for (let i = i0; i < i1; i += 1) {
      const x = origin.x + (i + 0.5) / dpr;
      const y = origin.y + (j + 0.5) / dpr;
      if (!keep({ x, y })) {
        row.push(null);
        continue;
      }
      const k = (j * image.width + i) * 4;
      const rgb: Rgb = [image.data[k]!, image.data[k + 1]!, image.data[k + 2]!];
      row.push(rgb);
      pixels.push({ x, y, rgb });
    }
    grid.push(row);
  }
  return { grid, pixels, dpr };
}

/** The device pixel that holds a page point (step 135). */
export async function pixelAt(w: ScenarioWorld, p: XY): Promise<Rgb> {
  if (p.x < 0 || p.y < 0 || p.x >= w.dev.width || p.y >= w.dev.height)
    throw new Error(`(${p.x}, ${p.y}) pt lies outside the window`);
  const x0 = Math.floor(p.x);
  const y0 = Math.floor(p.y);
  const { image, dpr } = await w.screenshot({ x: x0, y: y0, width: 1, height: 1 });
  const i = Math.min(image.width - 1, Math.floor((p.x - x0) * dpr));
  const j = Math.min(image.height - 1, Math.floor((p.y - y0) * dpr));
  const k = (j * image.width + i) * 4;
  return [image.data[k]!, image.data[k + 1]!, image.data[k + 2]!];
}

const inBox = (p: XY, b: Box, margin = 0): boolean =>
  p.x >= b.x - margin && p.x <= b.x + b.width + margin && p.y >= b.y - margin && p.y <= b.y + b.height + margin;

function distToSegment(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The left-out margin around the marks (6.12, UI-23). */
export const MARK_MARGIN_PT = 2;

/** The crosshair as the page reports it: its box and the strokes it paints. */
export interface CrosshairMarks {
  box: Box;
  strokes: { x1: number; y1: number; x2: number; y2: number; half: number }[];
}

/** Whether a point lies within 2 pt of what the crosshair draws: of its strokes, so that the
 *  32 × 32 pt box (UI-15) around the lines does not hide the pixels between them; of its box where
 *  it paints no stroke. */
export function nearCrosshair(p: XY, c: CrosshairMarks): boolean {
  if (c.strokes.length === 0) return inBox(p, c.box, MARK_MARGIN_PT);
  return c.strokes.some((s) => distToSegment(p, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }) <= s.half + MARK_MARGIN_PT);
}

/**
 * 6.12's counted pixels: on the map, not within 2 pt of the crosshair, the sun line, the position
 * dot or its accuracy circle, and not under a floating element (the box it paints, its shadow
 * included). Returns a test of a page point.
 */
export async function countedTest(w: ScenarioWorld): Promise<{ counted: (p: XY) => boolean; map: Box }> {
  const g = await w.requirePage().evaluate(() => window.__sunshineBddHelpers!.mapMarks());
  if (!g.map) throw new Error('#map is not shown');
  const map = g.map;
  const counted = (p: XY): boolean => {
    if (!inBox(p, map)) return false;
    if (g.crosshair && nearCrosshair(p, g.crosshair)) return false;
    if (g.dot && inBox(p, g.dot, MARK_MARGIN_PT)) return false;
    if (g.accuracy && Math.hypot(p.x - g.accuracy.cx, p.y - g.accuracy.cy) <= g.accuracy.r + MARK_MARGIN_PT)
      return false;
    if (g.sunLine) {
      const s = g.sunLine;
      if (distToSegment(p, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }) <= s.half + MARK_MARGIN_PT) return false;
    }
    return !g.floating.some((f) => inBox(p, f));
  };
  return { counted, map };
}

/** The 16 × 16 pt square centred on a point (steps 144, 230). */
export const square16 = (c: XY): Box => ({ x: c.x - 8, y: c.y - 8, width: 16, height: 16 });

/** Whether a point lies inside a box with rounded corners (radii: top left, top right, bottom
 *  right, bottom left). */
export function insideRounded(p: XY, b: Box, r: [number, number, number, number]): boolean {
  if (!inBox(p, b)) return false;
  const corners: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ] = [
    [b.x + r[0], b.y + r[0], r[0]],
    [b.x + b.width - r[1], b.y + r[1], r[1]],
    [b.x + b.width - r[2], b.y + b.height - r[2], r[2]],
    [b.x + r[3], b.y + b.height - r[3], r[3]],
  ];
  const [tl, tr, br, bl] = corners;
  if (p.x < tl[0] && p.y < tl[1]) return Math.hypot(p.x - tl[0], p.y - tl[1]) <= tl[2];
  if (p.x > tr[0] && p.y < tr[1]) return Math.hypot(p.x - tr[0], p.y - tr[1]) <= tr[2];
  if (p.x > br[0] && p.y > br[1]) return Math.hypot(p.x - br[0], p.y - br[1]) <= br[2];
  if (p.x < bl[0] && p.y > bl[1]) return Math.hypot(p.x - bl[0], p.y - bl[1]) <= bl[2];
  return true;
}

export { inBox };
