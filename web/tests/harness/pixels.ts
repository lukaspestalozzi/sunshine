// Pixels of the screen (steps 135, 140, 230; D5.5): a screenshot of a clip, decoded on the
// harness's blank page with `createImageBitmap` and a canvas. Package 02 wrote the interface;
// package 12 owns the file.
//
// A clip is read in the device's pixels: at 2 pixels per pt (step 210) a box of 1 × 1 pt is 2 × 2
// pixels. The clip is widened to whole pt and cut to the window. The screenshot is the screen as it
// is: animations run on, and the text caret is hidden (Playwright's defaults).
//
// Also here: the check of the unknown hatching (step 230, LOOK-3), which reads a pixmap.

import type { Box } from './boxes.ts';
import { colourWithin } from './compare.ts';
import type { Colour } from './params.ts';
import { ACTION_LIMIT_MS, type World, type WorldPart } from './world.ts';

/** The pixels of a clip, row by row, as RGBA bytes. */
export interface Pixmap {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
  /** Package 12: the box of the window that the pixels show, in pt (the clip as it was read). */
  readonly box?: Box;
  /** Package 12: pixels per pt. */
  readonly scale?: number;
}

export interface Pixels extends WorldPart {
  /** The pixels of a box of the window as the screen shows them now. */
  read(clip: Box): Promise<Pixmap>;
}

// --- reading pixmaps -------------------------------------------------------------------------------

/** The colour of the pixel in column `i` and row `j`. */
export function pixelAt(map: Pixmap, i: number, j: number): Colour {
  const at = (j * map.width + i) * 4;
  return { r: map.rgba[at]!, g: map.rgba[at + 1]!, b: map.rgba[at + 2]! };
}

/** The pixel that holds a point of the window, in pt; null where the pixmap does not show it. */
export function pixelOfPoint(map: Pixmap, x: number, y: number): { readonly i: number; readonly j: number } | null {
  const box = map.box ?? { x: 0, y: 0, width: map.width, height: map.height };
  const scale = map.scale ?? 1;
  const i = Math.floor((x - box.x) * scale);
  const j = Math.floor((y - box.y) * scale);
  return i >= 0 && j >= 0 && i < map.width && j < map.height ? { i, j } : null;
}

/** The centre of a pixel in pt of the window. */
export function pointOfPixel(map: Pixmap, i: number, j: number): { readonly x: number; readonly y: number } {
  const box = map.box ?? { x: 0, y: 0, width: map.width, height: map.height };
  const scale = map.scale ?? 1;
  return { x: box.x + (i + 0.5) / scale, y: box.y + (j + 0.5) / scale };
}

/** A colour as `#RRGGBB`. */
export function hex(c: Colour): string {
  const two = (v: number): string => Math.round(v).toString(16).toUpperCase().padStart(2, '0');
  return `#${two(c.r)}${two(c.g)}${two(c.b)}`;
}

/** Whether two pixmaps of one size differ by more than `perChannel` in some channel of some pixel. */
export function differ(a: Pixmap, b: Pixmap, perChannel: number): boolean {
  if (a.width !== b.width || a.height !== b.height) return true;
  for (let k = 0; k < a.rgba.length; k++) {
    if (k % 4 === 3) continue;
    if (Math.abs(a.rgba[k]! - b.rgba[k]!) > perChannel) return true;
  }
  return false;
}

// --- step 230: the unknown hatching ----------------------------------------------------------------

/** 6.11: a pixel of the hatching lies within ±8 per channel of a mix of the two colours. */
export const MIX_TOLERANCE = 8;

/** The largest difference in one channel between a colour and the nearest mix of two colours. */
export function mixDistance(c: Colour, stripe: Colour, ground: Colour): number {
  let best = Number.POSITIVE_INFINITY;
  for (let k = 0; k <= 255; k++) {
    const t = k / 255;
    const d = Math.max(
      Math.abs(c.r - (ground.r + t * (stripe.r - ground.r))),
      Math.abs(c.g - (ground.g + t * (stripe.g - ground.g))),
      Math.abs(c.b - (ground.b + t * (stripe.b - ground.b))),
    );
    if (d < best) best = d;
  }
  return best;
}

const euclid = (a: Colour, b: Colour): number => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

/**
 * Step 230 on the counted pixels (`counted(i, j)`): null when they show diagonal stripes of the first colour
 * on the second, else why not.
 *
 * Every counted pixel is within ±8 per channel of a mix of the two colours; it is a stripe pixel when it is
 * nearer the stripes' colour. "Diagonal stripes, neither level nor upright" is read from the pairs of
 * neighbouring counted pixels: along a stripe the class stays the same, so the share of neighbours of the same
 * class is highest along one of the two diagonals; the definition asks that this share be at least 0.8 and
 * higher than along the rows and along the columns, so that level or upright stripes, a plain area and noise
 * all fail. At least one stripe pixel and one ground pixel are counted.
 */
export function hatchingDifference(
  map: Pixmap,
  counted: (i: number, j: number) => boolean,
  stripe: Colour,
  ground: Colour,
  tolerance: number | null,
): string | null {
  const cls = new Int8Array(map.width * map.height).fill(-1);
  let stripes = 0;
  let grounds = 0;
  for (let j = 0; j < map.height; j++) {
    for (let i = 0; i < map.width; i++) {
      if (!counted(i, j)) continue;
      const c = pixelAt(map, i, j);
      if (mixDistance(c, stripe, ground) > MIX_TOLERANCE) {
        return `the pixel ${hex(c)} at (${i}, ${j}) of the square is no mix of ${hex(stripe)} and ${hex(ground)} (±${MIX_TOLERANCE} per channel)`;
      }
      const isStripe = euclid(c, stripe) < euclid(c, ground);
      if (isStripe && tolerance !== null && !colourWithin(c, stripe, tolerance)) {
        return `the stripe pixel ${hex(c)} at (${i}, ${j}) of the square is not ${hex(stripe)} (±${tolerance} per channel)`;
      }
      cls[j * map.width + i] = isStripe ? 1 : 0;
      if (isStripe) stripes++;
      else grounds++;
    }
  }
  if (stripes + grounds === 0) return 'no pixel of the square is counted';
  if (stripes === 0) return `the square shows no stripe of ${hex(stripe)}`;
  if (grounds === 0) return `the square shows no gap of ${hex(ground)} between stripes`;
  const share = (di: number, dj: number): number => {
    let same = 0;
    let all = 0;
    for (let j = 0; j < map.height; j++) {
      for (let i = 0; i < map.width; i++) {
        const i2 = i + di;
        const j2 = j + dj;
        if (i2 < 0 || j2 < 0 || i2 >= map.width || j2 >= map.height) continue;
        const a = cls[j * map.width + i]!;
        const b = cls[j2 * map.width + i2]!;
        if (a < 0 || b < 0) continue;
        all++;
        if (a === b) same++;
      }
    }
    return all === 0 ? 0 : same / all;
  };
  const rows = share(1, 0);
  const columns = share(0, 1);
  const diagonal = Math.max(share(1, 1), share(1, -1));
  const r = (v: number): string => v.toFixed(2);
  if (diagonal < 0.8 || diagonal <= rows || diagonal <= columns) {
    return `the stripes are not diagonal: neighbours of the same class along a diagonal ${r(diagonal)}, along a row ${r(rows)}, along a column ${r(columns)}`;
  }
  return null;
}

// --- the screenshot --------------------------------------------------------------------------------

/** Decodes a PNG in the page: runs on the blank page of the origin, with nothing from outside its body. */
async function decodeInPage(png: string): Promise<{ width: number; height: number; rgba: string }> {
  const bytes = Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  context.drawImage(bitmap, 0, 0);
  const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
  let out = '';
  for (let at = 0; at < data.length; at += 0x8000) {
    out += String.fromCharCode(...data.subarray(at, at + 0x8000));
  }
  return { width: bitmap.width, height: bitmap.height, rgba: btoa(out) };
}

export function createPixels(world: World): Pixels {
  return {
    async read(clip) {
      const page = world.page;
      const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      const x0 = Math.max(0, Math.floor(clip.x));
      const y0 = Math.max(0, Math.floor(clip.y));
      const x1 = Math.min(size.width, Math.ceil(clip.x + clip.width));
      const y1 = Math.min(size.height, Math.ceil(clip.y + clip.height));
      if (x1 <= x0 || y1 <= y0) throw new Error('the box to read lies outside the window');
      const box = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      const png = await page.screenshot({ clip: box, scale: 'device', type: 'png', timeout: ACTION_LIMIT_MS });
      const blank = await world.blank();
      const decoded = await blank.evaluate(decodeInPage, png.toString('base64'));
      return {
        width: decoded.width,
        height: decoded.height,
        rgba: new Uint8Array(Buffer.from(decoded.rgba, 'base64')),
        box,
        scale: decoded.width / box.width,
      };
    },
  };
}
