// Colours and contrast of an element (steps 136 and 137). Package 02 wrote the interface; package
// 12 owns the file.
//
// The element's pixels are those of its visible bounds (6.11) as far as they lie inside the window,
// cut to whole device pixels inside the bounds, so that no pixel of a neighbour counts. The
// background and the foreground are read from them exactly as the row of step 136 says
// (`colours`); the ratio is the WCAG 2 contrast ratio of the two.

import type { Box } from './boxes.ts';
import type { Colour, Target } from './params.ts';
import { hex, type Pixmap } from './pixels.ts';
import type { World, WorldPart } from './world.ts';

export interface Contrast extends WorldPart {
  /** The contrast ratio of the element's text against what lies behind it (WCAG 2). */
  ofText(target: Target): Promise<number>;
  /** Package 12: the background and the foreground of step 136; the foreground is null where the element
   *  has no other pixels. */
  colours(target: Target): Promise<Colours>;
}

export interface Colours {
  readonly background: Colour;
  readonly foreground: Colour | null;
}

/** 6.11, step 136: a pixel is "other" when it is more than this far from the background in some channel. */
const OTHER = 8;

const key = (r: number, g: number, b: number): number => (r << 16) | (g << 8) | b;
const fromKey = (k: number): Colour => ({ r: (k >> 16) & 255, g: (k >> 8) & 255, b: k & 255 });

/** The most common colour among the keys; ties go to the colour met first. */
function mode(keys: Iterable<number>): number {
  const counts = new Map<number, number>();
  let best = -1;
  let most = 0;
  for (const k of keys) {
    const n = (counts.get(k) ?? 0) + 1;
    counts.set(k, n);
    if (n > most) {
      most = n;
      best = k;
    }
  }
  return best;
}

/**
 * Step 136. Background: the colour of most of the pixels. Foreground: from the other pixels (more than 8 from
 * the background in some channel), the seed is the most common colour among those whose RGB distance from the
 * background is at least 0.97 of the largest; the blends are the other pixels that in every channel, counted
 * from the background towards the seed (upwards where the two are equal), lie from 2 short of the background
 * to 8 beyond the seed; in each channel the foreground has the value of the blends that lies farthest from the
 * background's.
 */
export function colours(map: Pixmap): Colours {
  const n = map.width * map.height;
  if (n === 0) throw new Error('the element has no pixel inside the window');
  const keys = new Int32Array(n);
  for (let p = 0; p < n; p++) keys[p] = key(map.rgba[p * 4]!, map.rgba[p * 4 + 1]!, map.rgba[p * 4 + 2]!);
  const background = fromKey(mode(keys));
  const bg = [background.r, background.g, background.b];
  const channels = (k: number): number[] => [(k >> 16) & 255, (k >> 8) & 255, k & 255];
  const others: number[] = [];
  for (const k of keys) {
    const c = channels(k);
    if (c.some((v, i) => Math.abs(v - bg[i]!) > OTHER)) others.push(k);
  }
  if (others.length === 0) return { background, foreground: null };
  const dist = (k: number): number => Math.hypot(...channels(k).map((v, i) => v - bg[i]!));
  let largest = 0;
  for (const k of others) largest = Math.max(largest, dist(k));
  const seedKey = mode(others.filter((k) => dist(k) >= 0.97 * largest));
  const seed = channels(seedKey);
  const dir = seed.map((v, i) => (v < bg[i]! ? -1 : 1));
  const span = seed.map((v, i) => Math.abs(v - bg[i]!));
  const far = [0, 0, 0];
  for (const k of others) {
    const c = channels(k);
    const t = c.map((v, i) => (v - bg[i]!) * dir[i]!);
    if (!t.every((v, i) => v >= -2 && v <= span[i]! + 8)) continue;
    for (let i = 0; i < 3; i++) {
      const v = t[i]!;
      const kept = far[i]!;
      if (Math.abs(v) > Math.abs(kept) || (Math.abs(v) === Math.abs(kept) && v > kept)) far[i] = v;
    }
  }
  const value = (i: number): number => bg[i]! + dir[i]! * far[i]!;
  return { background, foreground: { r: value(0), g: value(1), b: value(2) } };
}

/** WCAG 2: the relative luminance of an sRGB colour. */
export function luminance(c: Colour): number {
  const lin = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

/** WCAG 2: the contrast ratio of two colours, from 1 to 21. */
export function contrastRatio(a: Colour, b: Colour): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The pixels inside a box: whole pt inward, so that no pixel of a neighbour counts where there are any. */
export function innerClip(b: Box): Box {
  const x0 = Math.ceil(b.x);
  const y0 = Math.ceil(b.y);
  const x1 = Math.floor(b.x + b.width);
  const y1 = Math.floor(b.y + b.height);
  if (x1 > x0 && y1 > y0) return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  return b;
}

export function createContrast(world: World): Contrast {
  const read = async (target: Target): Promise<Colours> => {
    const bounds = await world.boxes.of(target);
    return colours(await world.pixels.read(innerClip(bounds)));
  };
  return {
    colours: read,
    async ofText(target) {
      const { background, foreground } = await read(target);
      if (foreground === null) throw new Error(`it has no foreground: every pixel is ${hex(background)} (±${OTHER})`);
      return contrastRatio(foreground, background);
    },
  };
}
