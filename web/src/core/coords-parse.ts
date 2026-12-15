// The coordinates that the search recognises (FIND-6; D4.1): decimal degrees with signs or with
// hemisphere letters, degrees-minutes-seconds with hemisphere letters, and Swiss LV95. A text that is
// none of them, or whose values are out of range, is searched as a name: `parseCoordinates` gives null.

import { MAX_LATITUDE } from './earth.ts';
import type { LatLon } from './types.ts';

/**
 * FIND-6. The position of a typed text, or null when the text is to be searched as a name.
 *
 * - Swiss LV95: two 7-digit numbers, in either order, each written whole (`2632479`) or with `'` or `’`
 *   between its groups (`2'632'479`), separated by a comma or white space. The easting is the one that
 *   starts with 2 and the northing the one that starts with 1 (the area of use, EARTH-5). A position
 *   outside the area of use of EARTH-5 is searched as a name.
 * - Decimal degrees: two numbers, each with an optional sign or an optional hemisphere letter (before or
 *   after it) and an optional `°`. Without letters the latitude comes first; with letters the letters say
 *   which is which, in either order.
 * - Degrees, minutes and seconds: `46°41′10.7″ N`; minutes marked with `′`, `'` or `’`, seconds with `″`,
 *   `"` or `”`; the seconds may be left out; a hemisphere letter is required and no sign is allowed.
 *   Minutes or seconds of 60 or more are searched as a name.
 *
 * The two values stand apart by a comma (or `;`), by white space, or by both. A latitude beyond the map's
 * limit (EARTH-2) or a longitude beyond ±180° is searched as a name.
 */
export function parseCoordinates(text: string): LatLon | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const lv95 = parseLv95(trimmed);
  if (lv95 !== undefined) return lv95;
  for (const [first, second] of splits(trimmed)) {
    const a = parseValue(first);
    if (a === null) continue;
    const b = parseValue(second);
    if (b === null) continue;
    return combine(a, b);
  }
  return null;
}

// --- Swiss LV95 ----------------------------------------------------------------------------------

/** One LV95 number: 7 digits, whole or grouped as d'ddd'ddd, with `'` or `’` (FIND-6). */
const LV95_NUMBER = String.raw`(\d(?:\d{6}|['’]\d{3}['’]\d{3}))`;
const LV95_TEXT = new RegExp(String.raw`^${LV95_NUMBER}\s*(?:[,;]\s*|\s+)${LV95_NUMBER}$`, 'u');

/** EARTH-5: LV95 is used only within 45.81–47.81° N and 5.95–10.50° E, the bounds included. */
const LV95_AREA = { south: 45.81, north: 47.81, west: 5.95, east: 10.5 } as const;

/** The position of an LV95 text; null for LV95 outside its area of use; undefined for a text that is no LV95. */
function parseLv95(text: string): LatLon | null | undefined {
  const match = LV95_TEXT.exec(text);
  if (match === null) return undefined;
  const digits = (group: string | undefined): number => Number((group ?? '').replace(/['’]/gu, ''));
  const [a, b] = [digits(match[1]), digits(match[2])];
  const lead = (n: number): number => Math.floor(n / 1_000_000);
  let e: number;
  let n: number;
  if (lead(a) === 2 && lead(b) === 1) [e, n] = [a, b];
  else if (lead(a) === 1 && lead(b) === 2) [e, n] = [b, a];
  else return undefined;
  const p = lv95ToWgs84(e, n);
  const inside =
    p.lat >= LV95_AREA.south && p.lat <= LV95_AREA.north && p.lon >= LV95_AREA.west && p.lon <= LV95_AREA.east;
  return inside ? p : null;
}

// --- degrees -------------------------------------------------------------------------------------

type Hemisphere = 'N' | 'S' | 'E' | 'W';

interface Value {
  /** degrees, not negative unless a sign made it so */
  readonly degrees: number;
  readonly hemisphere: Hemisphere | null;
}

const NUMBER = String.raw`\d+(?:\.\d+)?`;
/**
 * One value: an optional hemisphere letter, an optional sign, the degrees, then either an optional `°`
 * or `°`, minutes with their mark and optional seconds with theirs, then an optional hemisphere letter.
 * Groups: 1 letter before, 2 sign, 3 degrees, 4 minutes, 5 seconds, 6 letter after.
 */
const VALUE = new RegExp(
  String.raw`^(?:([NSEW])\s*)?([+\-−]\s*)?(${NUMBER})\s*(?:°\s*(?:(${NUMBER})\s*[′'’]\s*(?:(${NUMBER})\s*[″"”]\s*)?)?)?([NSEW])?$`,
  'iu',
);

function parseValue(text: string): Value | null {
  const match = VALUE.exec(text);
  if (match === null) return null;
  const [, before, sign, degrees = '', minutes, seconds, after] = match;
  if (before !== undefined && after !== undefined) return null;
  const letter = (before ?? after)?.toUpperCase() as Hemisphere | undefined;
  if (letter !== undefined && sign !== undefined) return null;
  if (minutes === undefined) {
    return { degrees: signed(sign, Number(degrees)), hemisphere: letter ?? null };
  }
  // Degrees, minutes and seconds: whole degrees, whole minutes when seconds follow, a hemisphere letter.
  if (letter === undefined || sign !== undefined) return null;
  if (degrees.includes('.') || (seconds !== undefined && minutes.includes('.'))) return null;
  const m = Number(minutes);
  const s = seconds === undefined ? 0 : Number(seconds);
  if (m >= 60 || s >= 60) return null;
  return { degrees: Number(degrees) + m / 60 + s / 3600, hemisphere: letter };
}

function signed(sign: string | undefined, value: number): number {
  return sign !== undefined && !sign.startsWith('+') ? -value : value;
}

function combine(a: Value, b: Value): LatLon | null {
  let lat: number;
  let lon: number;
  if (a.hemisphere === null && b.hemisphere === null) {
    [lat, lon] = [a.degrees, b.degrees];
  } else if (a.hemisphere !== null && b.hemisphere !== null) {
    const isLat = (h: Hemisphere): boolean => h === 'N' || h === 'S';
    if (isLat(a.hemisphere) === isLat(b.hemisphere)) return null;
    const [la, lo] = isLat(a.hemisphere) ? [a, b] : [b, a];
    lat = la.hemisphere === 'S' ? -la.degrees : la.degrees;
    lon = lo.hemisphere === 'W' ? -lo.degrees : lo.degrees;
  } else {
    return null;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > MAX_LATITUDE || Math.abs(lon) > 180) return null;
  return { lat: lat + 0, lon: lon + 0 };
}

/**
 * The ways to cut a text into two values: at a comma or semicolon when it holds exactly one, else at each
 * run of white space, from the left.
 */
function* splits(text: string): Generator<readonly [string, string]> {
  const separators = [...text.matchAll(/[,;]/gu)];
  if (separators.length > 1) return;
  if (separators.length === 1) {
    const at = separators[0]?.index ?? 0;
    yield [text.slice(0, at).trim(), text.slice(at + 1).trim()];
    return;
  }
  for (const space of text.matchAll(/\s+/gu)) {
    yield [text.slice(0, space.index), text.slice(space.index + space[0].length)];
  }
}

// --- swisstopo's approximate formulas ------------------------------------------------------------

/**
 * LV95 to WGS84 with swisstopo's approximate formulas (EARTH-5), as `lv95ToWgs84` of `earth.ts` defines it.
 * A private copy until package 14's `earth.ts` is merged; then this module imports that function.
 */
function lv95ToWgs84(e: number, n: number): LatLon {
  const y = (e - 2_600_000) / 1_000_000;
  const x = (n - 1_200_000) / 1_000_000;
  const lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
  return { lat: (lat * 100) / 36, lon: (lon * 100) / 36 };
}
