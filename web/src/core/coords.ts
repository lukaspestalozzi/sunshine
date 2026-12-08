// Coordinate formats (MAP-10), WGS84 ↔ LV95 with swisstopo's approximate formulas (MAP-10,
// SRCH-24) and LV95's area of use (DOM-1), and coordinates typed as search text (SRCH-22 to
// SRCH-25). Pure.

import { LAT_LIMIT } from './geo';
import { apostropheGroups, fixed, roundHalfAway, roundHalfUp } from './format';

/** LV95's area of use (DOM-1), bounds included. */
export function lv95Defined(lat: number, lon: number): boolean {
  return lat >= 45.81 && lat <= 47.81 && lon >= 5.95 && lon <= 10.5;
}

/** WGS84 → LV95 (MAP-10), easting E and northing N in metres, unrounded. */
export function wgs84ToLv95(lat: number, lon: number): { e: number; n: number } {
  const p = (3600 * lat - 169_028.66) / 10_000;
  const l = (3600 * lon - 26_782.5) / 10_000;
  const e = 2_600_072.37 + 211_455.93 * l - 10_938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3;
  const n = 1_200_147.07 + 308_807.95 * p + 3_745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3;
  return { e, n };
}

/** LV95 → WGS84 (SRCH-24), degrees. */
export function lv95ToWgs84(e: number, n: number): { lat: number; lon: number } {
  const y = (e - 2_600_000) / 1_000_000;
  const x = (n - 1_200_000) / 1_000_000;
  const l = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y ** 3;
  const p = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x ** 3;
  return { lat: (p * 100) / 36, lon: (l * 100) / 36 };
}

export type CoordinateFormat = 'Decimal' | 'Degrees, minutes, seconds' | 'Swiss grid LV95';

/** `Decimal` (MAP-10): |value| half away from zero to 4 decimals, `°`, a space, the hemisphere letter. */
export function decimalText(lat: number, lon: number): string {
  const one = (v: number, pos: string, neg: string) => {
    const r = roundHalfAway(v, 4);
    return `${fixed(Math.abs(r), 4)}° ${r < 0 ? neg : pos}`;
  };
  return `${one(lat, 'N', 'S')}, ${one(lon, 'E', 'W')}`;
}

/**
 * `Degrees, minutes, seconds` (MAP-10): rounded half away from zero to whole tenths of an
 * arcsecond in integer arithmetic, so that 59.96″ carries into the minutes and 60′ into the degrees.
 */
export function dmsText(lat: number, lon: number): string {
  const one = (v: number, pos: string, neg: string) => {
    const tenths = roundHalfAway(Math.abs(v) * 36_000);
    const deg = Math.floor(tenths / 36_000);
    const min = Math.floor((tenths % 36_000) / 600);
    const sec = tenths % 600;
    const ss = `${String(Math.floor(sec / 10)).padStart(2, '0')}.${sec % 10}`;
    const letter = tenths === 0 ? pos : v < 0 ? neg : pos;
    return `${deg}°${String(min).padStart(2, '0')}′${ss}″ ${letter}`;
  };
  return `${one(lat, 'N', 'S')}, ${one(lon, 'E', 'W')}`;
}

/** LV95 text of whole metres (MAP-10): `E, N`, rounded half up, `'` between groups. */
export function lv95Text(e: number, n: number): string {
  return `${apostropheGroups(roundHalfUp(e))}, ${apostropheGroups(roundHalfUp(n))}`;
}

/** The coordinates in a format of MAP-10; LV95 outside its area of use falls back to `Decimal`. */
export function coordinateText(lat: number, lon: number, format: CoordinateFormat): string {
  if (format === 'Degrees, minutes, seconds') return dmsText(lat, lon);
  if (format === 'Swiss grid LV95' && lv95Defined(lat, lon)) {
    const { e, n } = wgs84ToLv95(lat, lon);
    return lv95Text(e, n);
  }
  return decimalText(lat, lon);
}

/** Coordinates recognised in a search text (SRCH-22, SRCH-25). */
export interface TypedCoordinates {
  lat: number;
  lon: number;
  kind: 'decimal' | 'dms' | 'lv95';
  /** The entry's title (SRCH-25). */
  title: string;
}

const inRange = (lat: number, lon: number) =>
  lat >= -LAT_LIMIT && lat <= LAT_LIMIT && lon >= -180 && lon <= 180;

const SEP = String.raw`(?:\s*,\s*|\s+)`;
const NUM = String.raw`([+-]?\d+(?:\.\d+)?)`;
const DEC_VALUE = String.raw`${NUM}\s*(°)?\s*([NSEWnsew])?`;
const DECIMAL = new RegExp(String.raw`^${DEC_VALUE}${SEP}${DEC_VALUE}$`);
const DMS_VALUE = String.raw`(\d{1,3})\s*°\s*(\d{1,2})\s*[′'’‘]\s*(\d{1,2}(?:\.\d+)?)\s*[″"”“]\s*([NSEWnsew])`;
const DMS = new RegExp(String.raw`^${DMS_VALUE}\s*,?\s*${DMS_VALUE}$`);
const LV_NUM = String.raw`(\d{7}(?:\.\d+)?|\d['’]\d{3}['’]\d{3}(?:\.\d+)?)`;
const LV95 = new RegExp(String.raw`^${LV_NUM}${SEP}${LV_NUM}$`);

function hemisphere(letter: string | undefined): 'lat' | 'lon' | null {
  if (!letter) return null;
  return /[NSns]/.test(letter) ? 'lat' : 'lon';
}

function signOf(letter: string): number {
  return /[SWsw]/.test(letter) ? -1 : 1;
}

function parseDecimal(text: string): TypedCoordinates | null {
  const m = DECIMAL.exec(text);
  if (!m) return null;
  const [, n1, , l1, n2, , l2] = m;
  let lat: number;
  let lon: number;
  if (l1 && l2) {
    if (n1.startsWith('-') || n2.startsWith('-')) return null;
    const h1 = hemisphere(l1);
    const h2 = hemisphere(l2);
    if (h1 === h2) return null;
    const v1 = Number(n1) * signOf(l1);
    const v2 = Number(n2) * signOf(l2);
    [lat, lon] = h1 === 'lat' ? [v1, v2] : [v2, v1];
  } else if (!l1 && !l2) {
    lat = Number(n1);
    lon = Number(n2);
  } else return null;
  if (!inRange(lat, lon)) return null;
  return { lat, lon, kind: 'decimal', title: decimalText(lat, lon) };
}

function parseDms(text: string): TypedCoordinates | null {
  const m = DMS.exec(text);
  if (!m) return null;
  const values: { v: number; h: 'lat' | 'lon' }[] = [];
  for (const o of [1, 5]) {
    const d = Number(m[o]);
    const mi = Number(m[o + 1]);
    const s = Number(m[o + 2]);
    if (mi >= 60 || s >= 60) return null;
    values.push({ v: (d + mi / 60 + s / 3600) * signOf(m[o + 3]), h: hemisphere(m[o + 3])! });
  }
  if (values[0].h === values[1].h) return null;
  const [lat, lon] = values[0].h === 'lat' ? [values[0].v, values[1].v] : [values[1].v, values[0].v];
  if (!inRange(lat, lon)) return null;
  return { lat, lon, kind: 'dms', title: dmsText(lat, lon) };
}

function parseLv95(text: string): TypedCoordinates | null {
  const m = LV95.exec(text);
  if (!m) return null;
  const a = Number(m[1].replace(/['’]/g, ''));
  const b = Number(m[2].replace(/['’]/g, ''));
  const first = (s: string) => s[0];
  let e: number;
  let n: number;
  if (first(m[1]) === '2' && first(m[2]) === '1') [e, n] = [a, b];
  else if (first(m[1]) === '1' && first(m[2]) === '2') [e, n] = [b, a];
  else return null;
  const { lat, lon } = lv95ToWgs84(e, n);
  if (!lv95Defined(lat, lon)) return null;
  return { lat, lon, kind: 'lv95', title: lv95Text(e, n) };
}

/**
 * Recognises coordinates in a search text (SRCH-22, SRCH-23): decimal degrees, degrees minutes
 * seconds, or LV95; leading and trailing spaces ignored. Null when the text is to be searched as a
 * name.
 */
export function parseCoordinates(text: string): TypedCoordinates | null {
  const t = text.trim();
  if (!t) return null;
  return parseDecimal(t) ?? parseDms(t) ?? parseLv95(t);
}
