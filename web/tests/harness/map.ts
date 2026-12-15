// The map as the steps of openspec/STEPS.md 6.12 read it (4.6 items 3, 4, 9 and 11): the camera
// and the frames from the hook, the overlay and the map's other pixels from a screenshot (D5.5) with
// the opacity of `#overlay-layer` (D4.11), the sun line, the strip, the needle, the
// badge, the position dot and the location button from the readable states of 10.3, and the
// computations from the hook. Package 02 wrote the interface and the seed's switch; package 13
// owns the file.
//
// The arithmetic of a check is the harness's own (`geo.ts`, `params.ts` and the functions below):
// what an overlay pixel is, which pixels count, which step holds a time. The functions at the top
// are pure and have their unit tests in `map.test.ts`; `createMap` reads the page with them.

import { inflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import type { Instant, LatLon, LocalDate } from '../../src/core/types.ts';
import type { ComputationRecord, FrameRecord } from '../../src/testhook/contract.ts';
import { domLibrary } from './dom.ts';
import { longitudeDifference, type ScreenPoint } from './geo.ts';
import { type Colour, colour, instant, localOf, type Tolerance, type WallTime, wallInstant } from './params.ts';
import type { World, WorldPart } from './world.ts';

// --- colours (6.12, LOOK-1, OVL-5) -------------------------------------------------------------------

/** 3.8 and 6.12: a colour drawn through blending or antialiasing, per channel. */
export const CHANNEL_TOLERANCE = 8;
export const WHITE: Colour = colour('#FFFFFF');
/** LOOK-1, as 6.12 names them. */
export const SHADE: Colour = colour('#3A6496');
export const FOG: Colour = colour('#E1E6EB');
export const HATCH: Colour = colour('#66717D');

/** A colour drawn at an opacity over white, as the overlay shows it over the default white map tiles. */
export function overWhite(c: Colour, opacity: number): Colour {
  return { r: 255 + (c.r - 255) * opacity, g: 255 + (c.g - 255) * opacity, b: 255 + (c.b - 255) * opacity };
}

/** A pixel of the overlay canvas, unpremultiplied RGBA at full strength (D4.11), as the screen would show it over
 *  a white map tile with the layer at an opacity. */
export function canvasOverWhite(r: number, g: number, b: number, a: number, opacity: number): Colour {
  return overWhite({ r, g, b }, (a / 255) * opacity);
}

/** Within a tolerance in every channel, both ends included (3.8). */
export function near(p: Colour, q: Colour, tolerance = CHANNEL_TOLERANCE): boolean {
  return Math.abs(p.r - q.r) <= tolerance && Math.abs(p.g - q.g) <= tolerance && Math.abs(p.b - q.b) <= tolerance;
}

/** Whether a colour is, within a tolerance in every channel, some mix of two colours: a point of the line
 *  between them. Each channel allows an interval of the share; the colour is a mix when they meet. */
export function isMix(p: Colour, a: Colour, b: Colour, tolerance = CHANNEL_TOLERANCE): boolean {
  let lo = 0;
  let hi = 1;
  for (const k of ['r', 'g', 'b'] as const) {
    const span = b[k] - a[k];
    if (span === 0) {
      if (Math.abs(p[k] - a[k]) > tolerance) return false;
      continue;
    }
    const t1 = (p[k] - tolerance - a[k]) / span;
    const t2 = (p[k] + tolerance - a[k]) / span;
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
  }
  return lo <= hi + 1e-12;
}

export function hex(c: Colour): string {
  const two = (v: number): string => Math.round(v).toString(16).toUpperCase().padStart(2, '0');
  return `#${two(c.r)}${two(c.g)}${two(c.b)}`;
}

// --- overlay pixels (6.12) ---------------------------------------------------------------------------

export type OverlayClass = 'sun' | 'shade' | 'unknown';

/** The colours of 6.12 as the screen shows them over white at the layer's opacity. */
export interface OverlayPalette {
  readonly opacity: number;
  readonly sun: Colour;
  readonly shade: Colour;
  readonly fog: Colour;
  readonly hatch: Colour;
}

export function overlayPalette(opacity: number): OverlayPalette {
  return {
    opacity,
    sun: WHITE,
    shade: overWhite(SHADE, opacity),
    fog: overWhite(FOG, opacity),
    hatch: overWhite(HATCH, opacity),
  };
}

/** A pixel that counts (6.12), at its point of the window in pt. */
export interface CountedPixel {
  readonly x: number;
  readonly y: number;
  readonly c: Colour;
}

const where = (p: CountedPixel): string => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) pt`;

/**
 * 6.12: whether every counted pixel is of a class: sun within ±8 of white, shade within ±8 of Shade over white,
 * unknown each a mix of Fog and Hatch over white (±8) with at least one pixel within ±8 of each. Null when it
 * holds, else what was found. No counted pixel at all is a failure: a check that sees nothing shows nothing.
 */
export function overlayVerdict(
  pixels: readonly CountedPixel[],
  cls: OverlayClass,
  palette: OverlayPalette,
): string | null {
  if (pixels.length === 0) return 'no pixel of the overlay counts there (6.12 leaves out every one)';
  const is = (p: CountedPixel): boolean => {
    if (cls === 'sun') return near(p.c, palette.sun);
    if (cls === 'shade') return near(p.c, palette.shade);
    return isMix(p.c, palette.fog, palette.hatch);
  };
  const wrong = pixels.filter((p) => !is(p));
  const at = `at the opacity ${round(palette.opacity, 3)}`;
  if (wrong.length > 0) {
    const first = wrong[0]!;
    const kinds = summary(wrong.map((p) => p.c));
    return `${wrong.length} of ${pixels.length} counted pixels are not ${cls} ${at}; the first at ${where(first)} is ${hex(first.c)}; the colours not ${cls}: ${kinds}`;
  }
  if (cls === 'unknown') {
    const fog = pixels.some((p) => near(p.c, palette.fog));
    const hatch = pixels.some((p) => near(p.c, palette.hatch));
    if (!fog || !hatch) {
      return `the ${pixels.length} counted pixels are mixes of Fog and Hatch ${at}, but none is within ±8 of ${fog ? `Hatch (${hex(palette.hatch)})` : `Fog (${hex(palette.fog)})`}: no hatching`;
    }
  }
  return null;
}

/** Step 239: whether a colour of a frame's overlay is sun, shade, Fog or Hatch over white at the opacity (±8).
 *  A recorded colour is a pixel of the overlay canvas drawn over white at full strength. */
export function frameColourIsOverlay(recorded: Colour, palette: OverlayPalette): boolean {
  const shown = overWhite(recorded, palette.opacity);
  return [palette.sun, palette.shade, palette.fog, palette.hatch].some((c) => near(shown, c));
}

/** The most frequent colours of a list, for a message. */
function summary(colours: readonly Colour[], most = 5): string {
  const counts = new Map<string, number>();
  for (const c of colours) {
    const h = hex(c);
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, most)
    .map(([h, n]) => `${h} × ${n}`)
    .join(', ');
}

const round = (v: number, digits: number): number => Math.round(v * 10 ** digits) / 10 ** digits;

/** CFG-1: the values of `Overlay opacity`, 20 % to 90 % in steps of 10 %, as fractions. */
export const OVERLAY_OPACITIES: readonly number[] = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

/** The `Overlay opacity` chosen, as the CSS opacity of `#overlay-layer` gives it (D4.11), or why that opacity is
 *  none of CFG-1's values. A layer hidden by an opacity of 0 is not one: the checks of 6.12 need the opacity
 *  that the user chose, not the one at which the layer happens to be drawn. */
export function chosenOpacity(css: number): number | string {
  const found = OVERLAY_OPACITIES.find((v) => Math.abs(v - css) < 1e-6);
  return (
    found ??
    `\`#overlay-layer\` has the CSS opacity ${css}, which is no \`Overlay opacity\` of CFG-1 (20 % to 90 % in steps of 10 %, D4.11)`
  );
}

// --- which pixels count (6.12) --------------------------------------------------------------------------

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A line with the distance from it within which a pixel is left out. */
export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly r: number;
}

/** What 6.12 leaves out: the crosshair, the sun line with its symbol, the position dot and its circle, each with
 *  2 pt around it, and the floating elements. */
export interface Exclusions {
  readonly rects: readonly Rect[];
  readonly segments: readonly Segment[];
}

export function insideRect(x: number, y: number, r: Rect): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function segmentDistance(x: number, y: number, s: Segment): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / len2));
  return Math.hypot(x - (s.x1 + t * dx), y - (s.y1 + t * dy));
}

export function excluded(x: number, y: number, ex: Exclusions): boolean {
  return ex.rects.some((r) => insideRect(x, y, r)) || ex.segments.some((s) => segmentDistance(x, y, s) <= s.r);
}

/** A box widened to whole pt, so that a screenshot of it starts and ends on whole pixels. */
export function wholePt(r: Rect): Rect {
  const x = Math.floor(r.x);
  const y = Math.floor(r.y);
  return { x, y, w: Math.ceil(r.x + r.w) - x, h: Math.ceil(r.y + r.h) - y };
}

/** The pixels of an image of a box that count: inside `area` (the map, inside the window), not left out, and
 *  inside `square` where one is given. A pixel is at its centre; `scale` is pixels per pt. */
export function countedPixels(
  image: Pixmap,
  box: Rect,
  area: Rect,
  ex: Exclusions,
  square: Rect | null,
  colourAt: (i: number) => Colour,
): CountedPixel[] {
  const sx = image.width / box.w;
  const sy = image.height / box.h;
  const out: CountedPixel[] = [];
  for (let j = 0; j < image.height; j++) {
    const y = box.y + (j + 0.5) / sy;
    if (y < area.y || y >= area.y + area.h) continue;
    if (square !== null && (y < square.y || y >= square.y + square.h)) continue;
    for (let i = 0; i < image.width; i++) {
      const x = box.x + (i + 0.5) / sx;
      if (x < area.x || x >= area.x + area.w) continue;
      if (square !== null && (x < square.x || x >= square.x + square.w)) continue;
      if (excluded(x, y, ex)) continue;
      out.push({ x, y, c: colourAt(j * image.width + i) });
    }
  }
  return out;
}

export function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

// --- images ---------------------------------------------------------------------------------------------

/** The pixels of an image, row by row, as RGBA bytes. */
export interface Pixmap {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

/** Decodes a PNG of 8 bits per channel, RGB or RGBA, not interlaced: what a screenshot of the browser is. */
export function decodePng(bytes: Uint8Array): Pixmap {
  const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || SIGNATURE.some((v, i) => bytes[i] !== v)) throw new Error('decodePng: not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Uint8Array[] = [];
  for (let at = 8; at + 8 <= bytes.length; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const [depth, kind, , , interlace] = body.subarray(8, 13);
      if (depth !== 8 || (kind !== 2 && kind !== 6) || interlace !== 0) {
        throw new Error(
          `decodePng: a PNG of bit depth ${depth}, colour type ${kind}, interlace ${interlace} is not read`,
        );
      }
      channels = kind === 6 ? 4 : 3;
    } else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    at += 12 + length;
  }
  if (channels === 0) throw new Error('decodePng: no IHDR');
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('decodePng: the image data is too short');
  const rgba = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? out[i - channels]! : 0;
      const b = previous[i]!;
      const c = i >= channels ? previous[i - channels]! : 0;
      let v = line[i]!;
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`decodePng: unknown filter ${filter}`);
      out[i] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      rgba[o] = out[x * channels]!;
      rgba[o + 1] = out[x * channels + 1]!;
      rgba[o + 2] = out[x * channels + 2]!;
      rgba[o + 3] = channels === 4 ? out[x * channels + 3]! : 255;
    }
    previous = out;
  }
  return { width, height, rgba };
}

/** The colour of the i-th pixel of an image, without its alpha. */
export function rgbAt(image: Pixmap, i: number): Colour {
  return { r: image.rgba[i * 4]!, g: image.rgba[i * 4 + 1]!, b: image.rgba[i * 4 + 2]! };
}

// --- comparing (3.8) ------------------------------------------------------------------------------------

/** 3.8: a value within a tolerance of the expected one, both ends included; `%` is relative to the expected. */
export function withinTolerance(actual: number, expected: number, tolerance: number, relative = false): boolean {
  const allowed = relative ? (Math.abs(expected) * tolerance) / 100 : tolerance;
  return Math.abs(actual - expected) <= allowed + 1e-9;
}

/** A tolerance of a step in its unit, or the step's default; throws for a unit that the value has not. */
export function toleranceIn(
  t: Tolerance | null,
  fallback: { readonly value: number; readonly relative: boolean },
  units: readonly Tolerance['unit'][],
  what: string,
): { readonly value: number; readonly relative: boolean } {
  if (t === null) return fallback;
  if (!units.includes(t.unit))
    throw new Error(`a tolerance in ${t.unit || 'no unit'} is no tolerance of ${what} (3.2)`);
  return { value: t.value, relative: t.unit === '%' };
}

/** 3.8: a position within ±n° in latitude and in longitude (around the circle), or within n metres. */
export function positionHolds(
  actual: LatLon,
  expected: LatLon,
  t: { readonly degrees: number } | { readonly metres: number; readonly distance: (a: LatLon, b: LatLon) => number },
): boolean {
  if ('degrees' in t) {
    return (
      Math.abs(actual.lat - expected.lat) <= t.degrees + 1e-12 &&
      Math.abs(longitudeDifference(actual.lon, expected.lon)) <= t.degrees + 1e-12
    );
  }
  return t.distance(actual, expected) <= t.metres + 1e-9;
}

export function formatPosition(p: LatLon): string {
  return `${Math.abs(p.lat).toFixed(6)}° ${p.lat < 0 ? 'S' : 'N'}, ${Math.abs(p.lon).toFixed(6)}° ${p.lon < 0 ? 'W' : 'E'}`;
}

// --- the strip and the needle (10.3, CLOCK-3, CLOCK-4, INFO-5, INFO-6) -------------------------------------

export const STEP_STATES = ['sun', 'shade', 'night', 'unknown', 'not computed'] as const;
export type StepState = (typeof STEP_STATES)[number];

export interface StripStep {
  readonly start: Instant;
  readonly state: StepState;
}

/** An instant as a readable state writes it (ISO 8601 in UTC, D5.3 item 4). */
export function readInstant(written: unknown, what: string): Instant {
  const t =
    typeof written === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(written) ? Date.parse(written) : Number.NaN;
  if (!Number.isFinite(t)) throw new Error(`${what} ${JSON.stringify(written)} is no instant in ISO 8601 UTC (D5.3)`);
  return t;
}

/** The readable state `steps` of `#time-tape-strip` (10.3): a JSON list of `{ "start": ISO, "state" }`, in
 *  order. Throws, naming the fault, on any other form. */
export function parseSteps(json: string): StripStep[] {
  let list: unknown;
  try {
    list = JSON.parse(json);
  } catch {
    throw new Error(`the readable state \`steps\` is no JSON: ${json.slice(0, 80)}`);
  }
  if (!Array.isArray(list)) throw new Error('the readable state `steps` is no JSON list (10.3)');
  const steps = list.map((entry, i) => {
    const e = entry as { start?: unknown; state?: unknown };
    if (typeof e !== 'object' || e === null || !STEP_STATES.includes(e.state as StepState)) {
      throw new Error(`the step ${i + 1} of the strip has no state of 10.3: ${JSON.stringify(entry)}`);
    }
    return { start: readInstant(e.start, `the start of the step ${i + 1} of the strip`), state: e.state as StepState };
  });
  for (let i = 1; i < steps.length; i++) {
    if (steps[i]!.start <= steps[i - 1]!.start)
      throw new Error(`the steps of the strip are not in order at step ${i + 1}`);
  }
  return steps;
}

/** The index of the step that holds an instant (CLOCK-4): the last step that starts at or before it. -1 before
 *  the first step. */
export function stepHolding(steps: readonly StripStep[], t: Instant): number {
  let found = -1;
  for (let i = 0; i < steps.length && steps[i]!.start <= t; i++) found = i;
  return found;
}

/** The selected date (3.2 `{time}`): the date in the app's zone on which the selected day starts (CLOCK-3). */
export function dateOf(t: Instant, zone: string): LocalDate {
  const l = localOf(t, zone);
  return { y: l.y, m: l.m, d: l.d };
}

/** A `{time}` on a date, as an instant, which must lie on that date in the zone (the selected day, CLOCK-3). */
export function timeOnDay(day: LocalDate, at: WallTime, zone: string): Instant {
  const t = wallInstant(day, at, zone);
  const d = dateOf(t, zone);
  if (d.y !== day.y || d.m !== day.m || d.d !== day.d) {
    throw new Error(`${isoOf(t)} is not on the selected day ${day.y}-${pad(day.m)}-${pad(day.d)} in ${zone}`);
  }
  return t;
}

const pad = (n: number): string => String(n).padStart(2, '0');

export function isoOf(t: Instant): string {
  return Number.isFinite(t) ? new Date(t).toISOString().replace('.000Z', 'Z') : String(t);
}

// --- computations (3.3 `{computation}`, steps 241 and 242) --------------------------------------------------

export interface LoadComputations {
  /** The page load, from 1. */
  readonly load: number;
  readonly records: readonly ComputationRecord[];
}

/** The key of a step of a `Sun & shade` day: its resting area, date, resolution (OVL-8) and step. */
function stepKey(r: ComputationRecord): string | null {
  if (r.day === undefined || r.step === undefined) return null;
  const { area, date, cellPt, stepMin } = r.day;
  return JSON.stringify([
    area.centre.lat,
    area.centre.lon,
    area.zoom,
    area.widthPt,
    area.heightPt,
    date,
    cellPt,
    stepMin,
    r.step,
  ]);
}

/**
 * Step 242: within each launch, the steps of a `Sun & shade` day that were computed again after a computation
 * of them had ended. A computation ended when its record has an end; a later computation of the same step that
 * started at or after that end computes it twice. A computation without an end (abandoned, or still running)
 * does not count. A record of a `Sun & shade` computation without its day and step is an error of the record.
 */
export function computedTwice(loads: readonly LoadComputations[]): string[] {
  const found: string[] = [];
  for (const { load, records } of loads) {
    const ended = new Map<string, ComputationRecord>();
    const ordered = [...records].filter((r) => r.kind === 'Sun & shade').sort((a, b) => a.seq - b.seq);
    for (const r of ordered) {
      const key = stepKey(r);
      if (key === null)
        throw new Error(
          `the Sun & shade computation ${r.seq} of page load ${load} names no day and step (4.6 item 11)`,
        );
      const before = ended.get(key);
      if (before !== undefined && before.endedAt !== null && r.startedAt >= before.endedAt) {
        found.push(
          `page load ${load}: the step ${isoOf(r.step!)} of the day ${r.day!.date.y}-${pad(r.day!.date.m)}-${pad(r.day!.date.d)} ` +
            `at ${formatPosition(r.day!.area.centre)} was computed again (computation ${r.seq}, started ${isoOf(r.startedAt)}) ` +
            `after computation ${before.seq} had ended at ${isoOf(before.endedAt)}`,
        );
      }
      if (r.endedAt !== null && (before === undefined || before.endedAt === null)) ended.set(key, r);
    }
  }
  return found;
}

// --- the map part of the world --------------------------------------------------------------------------

/** The test ids of the pages of the website (VIEW-1, 10.2): a page that is shown is not the map screen. */
export const PAGE_IDS: readonly string[] = ['settings-page', 'custom-resolution-page', 'search-page'];

/** 6.11: the floating elements. */
export const FLOATING_IDS: readonly string[] = [
  'coordinates-label',
  'settings-button',
  'location-button',
  'attribution-button',
  'overlay-toggle',
  'overlay-status-card',
  'attribution',
  'first-run-hint',
  'debug-box',
  'sun-panel',
  'offline-notice',
  'slowed-notice',
];

/** 6.12: the margin around the crosshair, the sun line and its symbol, the dot and its circle. */
export const MARGIN_PT = 2;
/** Step 235: the radius around the dot's centre that must not change. */
export const DOT_RADIUS_PT = 48;

/** The map as the page lays it out now: the window, the map's box, the crosshair and what 6.12 leaves out. */
export interface Scene {
  readonly window: Rect;
  /** The map's box inside the window. */
  readonly map: Rect;
  /** The map's centre (VIEW-7, 3.5). */
  readonly crosshair: ScreenPoint;
  readonly exclusions: Exclusions;
}

/** What the harness notes of a page load at the end of each step (`stepEnded`). */
interface LoadNotes {
  readonly load: number;
  computations: readonly ComputationRecord[];
  /** The last frame's seq at the end of the last step that ended with a page shown; undefined: no page was shown
   *  at a step's end in this page load; null: a page was shown before the map drew any frame. */
  returnAfterSeq: number | null | undefined;
  /** Whether a page was shown at the end of the last step. */
  pageShown: boolean;
  /** The number of positions that the app had taken at the last step's end, and the last of them. */
  taken: number;
  lastTaken: LatLon | null;
  /** Step 235: the drawing around the dot at the end of the last step that reported a position. */
  dot: DotDrawing | null;
  /** Why the harness could not note the page load at a step's end, if it could not. */
  fault: string | null;
}

/** The pixels within 48 pt of the dot's centre, as a square image around it. */
export interface DotDrawing {
  readonly centre: ScreenPoint;
  readonly box: Rect;
  readonly image: Pixmap;
}

export interface MapPart extends WorldPart {
  /** For the world: whether the next page load records the overlay's colours of every frame (step 239). It is
   *  on for a scenario that has step 239, which the world reads from its steps; a scenario may also set it
   *  before its launch. */
  recordOverlayColours: boolean;
  /** The camera now (4.6 item 3). */
  camera(): Promise<{
    readonly centre: LatLon;
    readonly zoom: number;
    readonly bearing: number;
    readonly tilt: number;
  }>;
  /** The frames that the map drew since a frame, in order (4.6 item 9): those with a seq of at least `fromSeq`. */
  frames(fromSeq?: number): Promise<FrameRecord[]>;
  /** The computations that the app started in this page load (4.6 item 11). */
  computations(): Promise<ComputationRecord[]>;
  /** The computations of every page load of the scenario, the current one as it stands now (steps 241, 242). */
  allComputations(): Promise<LoadComputations[]>;
  /** The readable states of 10.3 of the one element of a test id: its `data-` attributes without `data-`. */
  states(id: string): Promise<Readonly<Record<string, string>>>;
  /** One readable state; throws, naming the element and the state, when the element does not expose it. */
  state(id: string, name: string): Promise<string>;
  /** The map as laid out now (6.12). */
  scene(): Promise<Scene>;
  /** The map's counted pixels as the screen shows them (6.12, a screenshot: what covers or hides the overlay
   *  counts), with the palette at the `Overlay opacity` chosen; inside `square` where one is given. */
  overlay(square: Rect | null): Promise<{ readonly pixels: CountedPixel[]; readonly palette: OverlayPalette }>;
  /** The `Overlay opacity` chosen: the CSS opacity of `#overlay-layer` (D4.11), which must be a value of CFG-1. */
  overlayOpacity(): Promise<number>;
  /** The pixels of a box of the window as the screen shows them now (D5.5: a screenshot). */
  screen(box: Rect): Promise<Pixmap>;
  /** The frames after the start of the map screen's last return from a page (step 238), or an error message. */
  framesSinceReturn(): Promise<FrameRecord[] | string>;
  /** Step 235: the drawing around the dot at the end of the last step that reported a position, or an error. */
  dotDrawing(): DotDrawing | string;
  /** The drawing within 48 pt of the dot's centre now (step 235), or null when the dot is not shown. */
  dotNow(): Promise<DotDrawing | null>;
  /** The selected day's strip (10.3). */
  strip(): Promise<StripStep[]>;
  /** The zone of the app's times (CLOCK-1): the device's zone when the app started. */
  zone(): string;
  /** The instant of an `{instant}` as a step writes it (3.2). */
  instantOf(raw: string): Instant;
}

/** Step 239 names a check that reads every frame's overlay colours: the world asks for them before the launch. */
const NEEDS_OVERLAY_COLOURS = /^every map frame drawn since .+ shows only sun, shade and unknown overlay pixels$/;

/** How far an element's outer shadows reach past its border box on each side, in px, from the computed
 *  `box-shadow`. 6.12 leaves out the pixels under a floating element: its shadow is drawn by it and lies under it,
 *  out to where the blur fades (three standard deviations, 1.5 × the blur radius, CSS Backgrounds 3) grown by the
 *  spread and moved by the offset. Inset shadows stay inside the box. Self-contained: sent into the page. */
export function shadowReach(boxShadow: string): { left: number; top: number; right: number; bottom: number } {
  const reach = { left: 0, top: 0, right: 0, bottom: 0 };
  if (boxShadow === '' || boxShadow === 'none') return reach;
  let flat = boxShadow;
  for (let before = ''; before !== flat; ) {
    before = flat;
    flat = flat.replace(/[\w-]*\([^()]*\)/g, ' ');
  }
  for (const shadow of flat.split(',')) {
    if (/\binset\b/.test(shadow)) continue;
    const lengths = [...shadow.matchAll(/(-?\d*\.?\d+(?:e-?\d+)?)px/g)].map((m) => Number(m[1]));
    if (lengths.length < 2) continue;
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    const out = Math.ceil(1.5 * Math.max(0, blur)) + spread;
    reach.left = Math.max(reach.left, out - x);
    reach.right = Math.max(reach.right, out + x);
    reach.top = Math.max(reach.top, out - y);
    reach.bottom = Math.max(reach.bottom, out + y);
  }
  return reach;
}

/** In the page: the readable states and geometry that the map's steps read, in one round trip. The function is
 *  sent as its source with the harness's DOM library, so it uses nothing from outside its own body but
 *  `shadowReach`, which is sent with it. */
function sceneInPage(
  dom: { shown(element: Element): boolean },
  args: { floating: readonly string[]; margin: number },
  reachOf: typeof shadowReach,
): {
  window: { x: number; y: number; w: number; h: number };
  map: { x: number; y: number; w: number; h: number } | null;
  rects: { x: number; y: number; w: number; h: number }[];
  line: { x: number; y: number; w: number; h: number; azimuth: number; length: number; thickness: number } | null;
} {
  const one = (id: string): Element | null => {
    const found = [...document.querySelectorAll(`[data-testid="${id}"]`)].filter((e) => dom.shown(e));
    return found.length === 1 ? found[0]! : null;
  };
  const box = (e: Element, grow: number): { x: number; y: number; w: number; h: number } => {
    const r = e.getBoundingClientRect();
    return { x: r.left - grow, y: r.top - grow, w: r.width + 2 * grow, h: r.height + 2 * grow };
  };
  const rects: { x: number; y: number; w: number; h: number }[] = [];
  for (const id of ['crosshair', 'sun-symbol', 'position-dot', 'position-accuracy']) {
    for (const e of document.querySelectorAll(`[data-testid="${id}"]`))
      if (dom.shown(e)) rects.push(box(e, args.margin));
  }
  // A floating element and its shadows, and those of what it holds (6.12: the pixels under it).
  const covered = (e: Element): void => {
    rects.push(box(e, 0));
    for (const part of [e, ...e.querySelectorAll('*')]) {
      const reach = reachOf(getComputedStyle(part).boxShadow);
      if (reach.left + reach.top + reach.right + reach.bottom <= 0) continue;
      const r = part.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      rects.push({
        x: r.left - reach.left,
        y: r.top - reach.top,
        w: r.width + reach.left + reach.right,
        h: r.height + reach.top + reach.bottom,
      });
    }
  };
  for (const id of args.floating) {
    for (const e of document.querySelectorAll(`[data-testid="${id}"]`)) if (dom.shown(e)) covered(e);
  }
  const map = one('map');
  let line: { x: number; y: number; w: number; h: number; azimuth: number; length: number; thickness: number } | null =
    null;
  for (const e of document.querySelectorAll('[data-testid="sun-line"]')) {
    if (!dom.shown(e)) continue;
    const b = box(e, 0);
    const azimuth = Number(e.getAttribute('data-azimuth'));
    const length = Number(e.getAttribute('data-length'));
    const html = e as HTMLElement;
    // An SVG line is as wide as the widest stroke that it or a part of it draws: a halo under the line is part of
    // the line's drawing (6.12 leaves out what lies within 2 pt of it).
    let stroke = 0;
    for (const part of [e, ...e.querySelectorAll('*')]) {
      const style = getComputedStyle(part);
      if (style.stroke === 'none' || style.display === 'none' || style.visibility === 'hidden') continue;
      const width = Number.parseFloat(style.strokeWidth);
      if (Number.isFinite(width)) stroke = Math.max(stroke, width);
    }
    const thickness =
      typeof html.offsetWidth === 'number' && html.offsetWidth > 0
        ? Math.min(html.offsetWidth, html.offsetHeight)
        : stroke;
    if (
      e.hasAttribute('data-azimuth') &&
      e.hasAttribute('data-length') &&
      Number.isFinite(azimuth) &&
      Number.isFinite(length)
    ) {
      line = { ...b, azimuth, length, thickness };
    } else rects.push(box(e, args.margin));
  }
  return {
    window: { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight },
    map: map === null ? null : box(map, 0),
    rects,
    line,
  };
}

/** In the page: what the harness notes at a step's end (`LoadNotes`). Sent as its source with the DOM library. */
function notesInPage(
  dom: { shown(element: Element): boolean },
  args: { pages: readonly string[] },
): {
  pageShown: boolean;
  lastSeq: number | null;
  computations: ComputationRecord[];
  taken: number;
  lastTaken: LatLon | null;
  dot: { x: number; y: number } | null;
} | null {
  const hook = window.__sunshine;
  if (hook === undefined) return null;
  const pageShown = args.pages.some((id) =>
    [...document.querySelectorAll(`[data-testid="${id}"]`)].some((e) => dom.shown(e)),
  );
  const frames = hook.frames(0);
  const taken = hook.positions().taken;
  const dots = [...document.querySelectorAll('[data-testid="position-dot"]')].filter((e) => dom.shown(e));
  const r = dots.length === 1 ? dots[0]!.getBoundingClientRect() : null;
  return {
    pageShown,
    lastSeq: frames.length > 0 ? frames[frames.length - 1]!.seq : null,
    computations: hook.computations(),
    taken: taken.length,
    lastTaken: taken.length > 0 ? taken[taken.length - 1]!.position : null,
    dot: r === null ? null : { x: r.left + r.width / 2, y: r.top + r.height / 2 },
  };
}

/** In the page: the CSS opacity of `#overlay-layer` (D4.11), the canvas over the map. */
function overlayInPage(): { error?: string; opacity?: number } {
  const found = document.querySelectorAll('[data-testid="overlay-layer"]');
  if (found.length !== 1) return { error: `\`#overlay-layer\` is on the screen ${found.length} times` };
  const canvas = found[0]!;
  if (!(canvas instanceof HTMLCanvasElement)) return { error: '`#overlay-layer` is no canvas (D4.11)' };
  return { opacity: Number(getComputedStyle(canvas).opacity) };
}

const withDom = (fn: (...args: never[]) => unknown, args: unknown): string =>
  `(${fn.toString()})((${domLibrary.toString()})(), ${JSON.stringify(args)})`;

export function createMap(world: World): MapPart {
  const notes: LoadNotes[] = [];
  const current = (): LoadNotes | null => {
    const last = notes[notes.length - 1];
    return last !== undefined && last.load === world.load ? last : null;
  };
  const page = (): Page => world.page;

  const part: MapPart = {
    recordOverlayColours: (world.scenario.steps ?? []).some((text) => NEEDS_OVERLAY_COLOURS.test(text)),

    async camera() {
      const { centre, zoom, bearing, tilt } = await world.hook.camera();
      return { centre, zoom, bearing, tilt };
    },

    async frames(fromSeq = 0) {
      // Whether the hook gives the frame `fromSeq` itself or those after it, these are those from it on.
      const all = await world.hook.frames(Math.max(0, fromSeq - 1));
      return all.filter((f) => f.seq >= fromSeq);
    },

    computations: () => world.hook.computations(),

    async allComputations() {
      const out: LoadComputations[] = [];
      for (const n of notes)
        if (n.load !== world.load || !world.running) out.push({ load: n.load, records: n.computations });
      if (world.running) out.push({ load: world.load, records: await world.hook.computations() });
      return out;
    },

    async states(id) {
      const locator = await world.one({ kind: 'id', id });
      return locator.evaluate((element) => {
        const out: Record<string, string> = {};
        for (const a of element.attributes) {
          if (a.name.startsWith('data-') && a.name !== 'data-testid') out[a.name.slice(5)] = a.value;
        }
        return out;
      });
    },

    async state(id, name) {
      const states = await part.states(id);
      const value = states[name];
      if (value === undefined) {
        const has = Object.keys(states);
        throw new Error(
          `\`#${id}\` exposes no readable state \`${name}\` (10.3, the attribute data-${name})${has.length > 0 ? `; it exposes ${has.join(', ')}` : ''}`,
        );
      }
      return value;
    },

    async scene() {
      const found = (await page().evaluate(
        `(${sceneInPage.toString()})((${domLibrary.toString()})(), ${JSON.stringify({ floating: FLOATING_IDS, margin: MARGIN_PT })}, (${shadowReach.toString()}))`,
      )) as ReturnType<typeof sceneInPage>;
      if (found.map === null) throw new Error('`#map` is not shown once on the screen');
      const map = intersect(found.map, found.window);
      if (map === null) throw new Error('`#map` has no part inside the window');
      const crosshair = { x: found.map.x + found.map.w / 2, y: found.map.y + found.map.h / 2 };
      const segments: Segment[] = [];
      if (found.line !== null) {
        const a = (found.line.azimuth * Math.PI) / 180;
        segments.push({
          x1: crosshair.x,
          y1: crosshair.y,
          x2: crosshair.x + Math.sin(a) * found.line.length,
          y2: crosshair.y - Math.cos(a) * found.line.length,
          r: found.line.thickness / 2 + MARGIN_PT,
        });
      }
      return { window: found.window, map, crosshair, exclusions: { rects: found.rects, segments } };
    },

    async overlayOpacity() {
      const read = (await page().evaluate(overlayInPage)) as ReturnType<typeof overlayInPage>;
      if (read.error !== undefined) throw new Error(read.error);
      const opacity = chosenOpacity(read.opacity!);
      if (typeof opacity === 'string') throw new Error(opacity);
      return opacity;
    },

    async overlay(square) {
      const scene = await part.scene();
      const palette = overlayPalette(await part.overlayOpacity());
      // 6.12 classifies the map's pixels as the screen shows them: the overlay as drawn between the map tiles and
      // what lies above it, hidden or covered as it may be. The screenshot holds the square, or the map's box, in
      // whole pt.
      const wanted = square === null ? scene.map : intersect(square, scene.map);
      const box = wanted === null ? null : intersect(wholePt(wanted), scene.window);
      if (box === null) return { pixels: [], palette };
      const image = await part.screen(box);
      const pixels = countedPixels(image, box, scene.map, scene.exclusions, square, (i) => rgbAt(image, i));
      return { pixels, palette };
    },

    async screen(box) {
      const png = await page().screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
      return decodePng(new Uint8Array(png));
    },

    async framesSinceReturn() {
      const n = current();
      if (n === null || n.returnAfterSeq === undefined) {
        return 'the map screen has not returned from a page in this page load: no step ended with a page shown (VIEW-1)';
      }
      if (n.pageShown) return 'a page is still shown: the map screen has not returned from it';
      return part.frames(n.returnAfterSeq === null ? 0 : n.returnAfterSeq + 1);
    },

    dotDrawing() {
      const n = current();
      if (n?.fault) return `the harness could not note the page at a step's end: ${n.fault}`;
      if (n?.dot == null) {
        return 'no step of this page load ended with a new position taken by the app and the position dot shown (step 27)';
      }
      return n.dot;
    },

    async dotNow() {
      const at = (await page().evaluate(withDom(notesInPage as never, { pages: PAGE_IDS }))) as ReturnType<
        typeof notesInPage
      >;
      if (at === null || at.dot === null) return null;
      const drawing = await drawingAround(at.dot);
      if (drawing === null) throw new Error('the position dot lies outside the window');
      return drawing;
    },

    async strip() {
      return parseSteps(await part.state('time-tape-strip', 'steps'));
    },

    zone: () => world.device.appZone ?? world.device.zone,

    instantOf(raw) {
      const spec = instant(raw);
      if (spec.kind === 'elapsed') return world.clock.startOfScenario() + spec.ms;
      if (spec.kind === 'datetime') return wallInstant(spec.at.date, spec.at.time, world.device.zone);
      const sent = world.requests.find(spec.request)?.sentAt;
      if (sent === undefined) throw new Error(`the app has not sent ${raw.slice(raw.indexOf(' after ') + 7)}`);
      return sent + spec.ms;
    },

    async stepEnded() {
      if (!world.running) return;
      let n = current();
      if (n === null) {
        n = {
          load: world.load,
          computations: [],
          returnAfterSeq: undefined,
          pageShown: false,
          taken: 0,
          lastTaken: null,
          dot: null,
          fault: null,
        };
        notes.push(n);
      }
      let at: ReturnType<typeof notesInPage>;
      try {
        at = (await page().evaluate(withDom(notesInPage as never, { pages: PAGE_IDS }))) as ReturnType<
          typeof notesInPage
        >;
      } catch (error) {
        // The page is going away or is not the app's: what it held is what the last step's end noted.
        n.fault = error instanceof Error ? error.message : String(error);
        return;
      }
      // A page without the hook is no longer the app's own (VIEW-2 left it).
      if (at === null) return;
      n.fault = null;
      n.computations = at.computations;
      n.pageShown = at.pageShown;
      if (at.pageShown) n.returnAfterSeq = at.lastSeq;
      const moved =
        n.lastTaken === null ||
        at.lastTaken === null ||
        at.lastTaken.lat !== n.lastTaken.lat ||
        at.lastTaken.lon !== n.lastTaken.lon;
      // A position off the screen leaves no drawing to compare with (step 235); it fails no step here.
      if (at.taken > n.taken && moved && at.dot !== null) n.dot = await drawingAround(at.dot);
      n.taken = at.taken;
      n.lastTaken = at.lastTaken;
    },
  };

  /** The square of the window within 48 pt of a centre, as a screenshot; null when it lies outside the window. */
  async function drawingAround(centre: ScreenPoint): Promise<DotDrawing | null> {
    const size = await page().evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }));
    const square = {
      x: centre.x - DOT_RADIUS_PT,
      y: centre.y - DOT_RADIUS_PT,
      w: 2 * DOT_RADIUS_PT,
      h: 2 * DOT_RADIUS_PT,
    };
    const box = intersect(square, { x: 0, y: 0, w: size.w, h: size.h });
    if (box === null) return null;
    return { centre, box, image: await part.screen(box) };
  }

  return part;
}

/**
 * Step 235: the pixels within 48 pt of the dot's centre that differ by more than ±8 in a channel between two
 * drawings, each compared at the same offset from its centre. Null when none does; else a message.
 */
export function dotDifference(before: DotDrawing, now: DotDrawing): string | null {
  const scale = before.image.width / before.box.w;
  let differ = 0;
  let compared = 0;
  let first = '';
  for (let j = 0; j < before.image.height; j++) {
    for (let i = 0; i < before.image.width; i++) {
      const dx = before.box.x + (i + 0.5) / scale - before.centre.x;
      const dy = before.box.y + (j + 0.5) / scale - before.centre.y;
      if (Math.hypot(dx, dy) > DOT_RADIUS_PT) continue;
      const sx = now.image.width / now.box.w;
      const ni = Math.floor((now.centre.x + dx - now.box.x) * sx);
      const nj = Math.floor((now.centre.y + dy - now.box.y) * sx);
      if (ni < 0 || nj < 0 || ni >= now.image.width || nj >= now.image.height) continue;
      compared++;
      const a = rgbAt(before.image, j * before.image.width + i);
      const b = rgbAt(now.image, nj * now.image.width + ni);
      if (!near(a, b)) {
        if (differ === 0)
          first = `at (${dx.toFixed(1)}, ${dy.toFixed(1)}) pt from the dot's centre ${hex(a)} became ${hex(b)}`;
        differ++;
      }
    }
  }
  if (compared === 0) return 'no pixel within 48 pt of the dot could be compared';
  return differ === 0
    ? null
    : `${differ} of ${compared} pixels within 48 pt of the dot changed by more than ±8: ${first}`;
}
