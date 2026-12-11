/**
 * Colour comparisons of the pixel checks (STEPS.md 6.11, 6.12): per-channel tolerances, the overlay
 * classes sun, shade and unknown, the WCAG 2 contrast ratio, the most frequent colours of an area,
 * and the hatching of step 230. Pure functions on RGB triples; unit-tested.
 */
import type { Rgb } from './params';

/** The palette colours that 6.12 names. */
export const WHITE: Rgb = [255, 255, 255];
export const SHADE: Rgb = [0x3a, 0x64, 0x96];
export const HATCH: Rgb = [0x66, 0x71, 0x7d];

/** The tolerance of 6.12's classes and of antialiased pixels (DOM-35): ±8 per channel. */
export const CLASS_TOLERANCE = 8;

export const hex = (c: Rgb): string =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0').toUpperCase()).join('')}`;

export function within(a: Rgb, b: Rgb, perChannel: number): boolean {
  return (
    Math.abs(a[0] - b[0]) <= perChannel && Math.abs(a[1] - b[1]) <= perChannel && Math.abs(a[2] - b[2]) <= perChannel
  );
}

/** `top` drawn over `ground` at the opacity `alpha` (0–1), unrounded. */
export function over(top: Rgb, ground: Rgb, alpha: number): Rgb {
  return [0, 1, 2].map((c) => alpha * top[c]! + (1 - alpha) * ground[c]!) as Rgb;
}

/** Whether `p` is, within `tol` per channel, a mix (1 − t)·a + t·b for some t in [0, 1]. */
export function isMix(p: Rgb, a: Rgb, b: Rgb, tol: number): boolean {
  let lo = 0;
  let hi = 1;
  for (let c = 0; c < 3; c += 1) {
    const d = b[c]! - a[c]!;
    const off = p[c]! - a[c]!;
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(off) > tol) return false;
      continue;
    }
    const t1 = (off - tol) / d;
    const t2 = (off + tol) / d;
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
    if (lo > hi + 1e-12) return false;
  }
  return true;
}

export type OverlayClass = 'sun' | 'shade' | 'unknown';

/** The colours of 6.12's classes at an `Overlay opacity` (0–1), over the default white map. */
export function overlayColours(opacity: number): { sun: Rgb; shade: Rgb; hatch: Rgb } {
  return { sun: WHITE, shade: over(SHADE, WHITE, opacity), hatch: over(HATCH, WHITE, opacity) };
}

/** Whether one pixel may belong to an area of that class (6.12). For `unknown` the area must also
 *  hold a pixel near white and one near the hatch colour: see `classHolds`. */
export function pixelFits(p: Rgb, cls: OverlayClass, opacity: number): boolean {
  const c = overlayColours(opacity);
  if (cls === 'sun') return within(p, c.sun, CLASS_TOLERANCE);
  if (cls === 'shade') return within(p, c.shade, CLASS_TOLERANCE);
  return isMix(p, c.sun, c.hatch, CLASS_TOLERANCE);
}

/** 6.12: every counted pixel is of the class; for `unknown`, also at least one pixel within ±8 of
 *  white and one within ±8 of the hatch colour. Returns null when it holds, else why not. */
export function classHolds(pixels: Rgb[], cls: OverlayClass, opacity: number): string | null {
  if (pixels.length === 0) return 'no pixel is counted there';
  const bad = pixels.filter((p) => !pixelFits(p, cls, opacity));
  if (bad.length > 0) {
    const sample = [...new Set(bad.map(hex))].slice(0, 5).join(', ');
    return `${bad.length} of ${pixels.length} counted pixels are not ${cls} at opacity ${opacity}: ${sample}`;
  }
  if (cls === 'unknown') {
    const c = overlayColours(opacity);
    if (!pixels.some((p) => within(p, c.sun, CLASS_TOLERANCE))) return 'no pixel of the hatching is near white';
    if (!pixels.some((p) => within(p, c.hatch, CLASS_TOLERANCE))) {
      return `no pixel of the hatching is near the hatch colour ${hex(c.hatch)}`;
    }
  }
  return null;
}

/** Step 239: sun, shade, or a pixel of the unknown hatching (white, or Hatch over white, ±8). */
export function frameColourFits(p: Rgb, opacity: number): boolean {
  return pixelFits(p, 'sun', opacity) || pixelFits(p, 'shade', opacity) || pixelFits(p, 'unknown', opacity);
}

/** WCAG 2 relative luminance of an sRGB colour. */
export function luminance(c: Rgb): number {
  const lin = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}

/** WCAG 2 contrast ratio, ≥ 1. */
export function contrast(a: Rgb, b: Rgb): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const key = (c: Rgb): number => (c[0] << 16) | (c[1] << 8) | c[2];
const unkey = (k: number): Rgb => [(k >> 16) & 255, (k >> 8) & 255, k & 255];

/** The colour of most pixels (the mode), and how many have it. */
export function modeColour(pixels: Rgb[]): { colour: Rgb; count: number } | null {
  const counts = new Map<number, number>();
  for (const p of pixels) counts.set(key(p), (counts.get(key(p)) ?? 0) + 1);
  let best: [number, number] | null = null;
  for (const e of counts) if (!best || e[1] > best[1]) best = e;
  return best ? { colour: unkey(best[0]), count: best[1] } : null;
}

/** Step 136: background = the colour of most pixels; foreground = the colour of most of the
 *  others (text, icons). Null foreground when every pixel has the background colour. */
export function backgroundAndForeground(pixels: Rgb[]): { background: Rgb; foreground: Rgb | null } {
  const bg = modeColour(pixels);
  if (!bg) throw new Error('the element has no pixels');
  const others = pixels.filter((p) => key(p) !== key(bg.colour));
  return { background: bg.colour, foreground: modeColour(others)?.colour ?? null };
}

/**
 * Step 136's foreground: the colour that the element's text or icons are drawn in, among the
 * pixels that are not its background. Antialiasing blends that colour into the background, and
 * subpixel antialiasing (LCD text) tints the blends, so the most common of the other pixels is
 * often a pale fringe, not the drawn colour (CI read #FFF9E2 for Slate text; measured in Chromium,
 * the most common colour was wrong for a third of the 11 to 16 px texts, with and without LCD).
 *
 * A blend never lies beyond the colour it blends, so in each channel the pixel farthest from the
 * background's value has the drawn colour's value, wherever a stem covers a pixel's subpixel
 * wholly (13 px and above). The foreground is made of these three channel values, taken over the
 * pixels that can be blends of the drawn colour: first the most common colour among the pixels
 * farthest from the background (at least 0.97 of the largest RGB distance) is the seed; then a
 * pixel counts when in every channel it lies on the seed's side of the background and not
 * more than `SLACK` beyond the seed (the seed of a thin text is paler than what was drawn). Other
 * colours in the element, such as a Paper edge on a Sun surface, are not blends and are left out.
 * Text in a wrong colour is found in that colour, not in Slate.
 */
export const FOREGROUND_CORE = 0.97;
const SLACK = 8;
export function foregroundOf(others: Rgb[], background: Rgb): Rgb | null {
  if (others.length === 0) return null;
  const dist = (p: Rgb): number => Math.hypot(p[0] - background[0], p[1] - background[1], p[2] - background[2]);
  const far = others.reduce((m, p) => Math.max(m, dist(p)), 0);
  const seed = modeColour(others.filter((p) => dist(p) >= far * FOREGROUND_CORE))!.colour;
  const blends = others.filter((p) =>
    [0, 1, 2].every((c) => {
      const toward = Math.sign(seed[c]! - background[c]!);
      const d = (p[c]! - background[c]!) * (toward === 0 ? 1 : toward);
      return d >= -SLACK / 4 && d <= Math.abs(seed[c]! - background[c]!) + SLACK;
    }),
  );
  const pool = blends.length > 0 ? blends : [seed];
  const channel = (c: 0 | 1 | 2): number => {
    let best = pool[0]![c];
    for (const p of pool) if (Math.abs(p[c] - background[c]) > Math.abs(best - background[c])) best = p[c];
    return best;
  };
  return [channel(0), channel(1), channel(2)];
}

/**
 * Step 230 (STEPS.md 1.1): the pixels of a square, `grid[y][x]`, null where a pixel lies outside the
 * element or is left out (6.12) and is not counted.
 *  - Each counted pixel is within ±8 per channel of a mix of `stripe` and `ground`, and is a stripe
 *    pixel when it is nearer `stripe` (RGB distance), else a ground pixel.
 *  - The stripe pixels form stripes rising to the right (on screen, y down: from lower left to
 *    upper right). Read without assuming an angle: neighbours along the rising diagonal (x + 1,
 *    y − 1) share their class more often than neighbours along the falling diagonal, along a row
 *    and along a column; stripes that are horizontal, vertical or falling fail.
 *  - Each stripe is narrower than the gaps beside it: along each row, every run of stripe pixels
 *    bounded by ground on both sides is shorter than each whole ground run beside it (a run that
 *    touches the square's edge or a left-out pixel may be cut and is not compared). For parallel
 *    stripes the widths along a row are the true widths times the same factor.
 *  - At least one stripe pixel and one ground pixel.
 *  - With a tolerance (`crisp`), every stripe pixel is also within it of `stripe`.
 * Returns null when it holds, else why not.
 */
export function hatchingHolds(grid: (Rgb | null)[][], stripe: Rgb, ground: Rgb, crisp: number | null): string | null {
  const dist2 = (a: Rgb, b: Rgb): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const cls: ('S' | 'G' | null)[][] = [];
  let stripes = 0;
  let grounds = 0;
  for (let y = 0; y < grid.length; y += 1) {
    const row = grid[y]!;
    const out: ('S' | 'G' | null)[] = [];
    for (let x = 0; x < row.length; x += 1) {
      const p = row[x];
      if (!p) {
        out.push(null);
        continue;
      }
      if (!isMix(p, stripe, ground, CLASS_TOLERANCE)) {
        return `the pixel ${hex(p)} at (${x}, ${y}) is no mix of ${hex(stripe)} and ${hex(ground)} (±${CLASS_TOLERANCE})`;
      }
      const c = dist2(p, stripe) < dist2(p, ground) ? 'S' : 'G';
      if (c === 'S' && crisp !== null && !within(p, stripe, crisp)) {
        return `the stripe pixel ${hex(p)} at (${x}, ${y}) is not within ±${crisp} of ${hex(stripe)}: the stripes are not crisp`;
      }
      if (c === 'S') stripes += 1;
      else grounds += 1;
      out.push(c);
    }
    cls.push(out);
  }
  if (stripes + grounds === 0) return 'no pixel of the square is counted';
  if (stripes === 0) return 'no stripe';
  if (grounds === 0) return 'no gap between stripes';

  // Orientation: agreement of neighbours along four directions.
  const agreement = (dx: number, dy: number): number => {
    let same = 0;
    let pairs = 0;
    for (let y = 0; y < cls.length; y += 1) {
      for (let x = 0; x < cls[y]!.length; x += 1) {
        const a = cls[y]![x];
        const b = cls[y + dy]?.[x + dx];
        if (!a || !b) continue;
        pairs += 1;
        if (a === b) same += 1;
      }
    }
    return pairs === 0 ? 0 : same / pairs;
  };
  const rising = agreement(1, -1);
  const others = { falling: agreement(1, 1), row: agreement(1, 0), column: agreement(0, 1) };
  for (const [name, a] of Object.entries(others)) {
    if (!(rising > a)) {
      return `the stripes do not rise to the right: neighbours along the rising diagonal agree ${(rising * 100).toFixed(0)} %, along the ${name} ${(a * 100).toFixed(0)} %`;
    }
  }

  // Widths along each row.
  for (let y = 0; y < cls.length; y += 1) {
    const runs: { c: 'S' | 'G'; len: number; whole: boolean }[] = [];
    let x = 0;
    const row = cls[y]!;
    while (x < row.length) {
      const c = row[x];
      if (!c) {
        x += 1;
        continue;
      }
      let e = x;
      while (e < row.length && row[e] === c) e += 1;
      // Whole: bounded on both sides by a counted pixel of the other class.
      const whole = x > 0 && row[x - 1] !== null && e < row.length && row[e] !== null;
      runs.push({ c, len: e - x, whole });
      x = e;
    }
    for (let i = 0; i < runs.length; i += 1) {
      const r = runs[i]!;
      if (r.c !== 'S' || !r.whole) continue;
      for (const n of [runs[i - 1], runs[i + 1]]) {
        if (n && n.whole && n.len <= r.len) {
          return `in row ${y} a stripe ${r.len} px wide is not narrower than the gap of ${n.len} px beside it`;
        }
      }
    }
  }
  return null;
}
