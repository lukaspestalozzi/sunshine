// The coordinate formats (EARTH-5; D4.1). The parsing of FIND-6 is in coords-parse.ts.
//
// Rounding is decimal: a coordinate is rounded as the decimal number that it is written as (its
// shortest round-trip text, as `String(x)` gives it), half away from zero (SPEC 0.2), with exact
// integer arithmetic. So 0.00005° is 0.0001°, although the binary double nearest to it lies a hair
// below the half.

import { inLv95Area, wgs84ToLv95, wrapLongitude } from './earth.ts';
import type { LatLon } from './types.ts';

export type CoordinateFormat = 'decimal' | 'dms' | 'lv95';

/** A finite number x ≥ 0 as digits · 10^exp, from its shortest round-trip text. */
function decimalOf(x: number): { digits: bigint; exp: number } {
  const [mantissa = '0', e = '0'] = String(x).split('e');
  const [whole = '0', fraction = ''] = mantissa.split('.');
  return { digits: BigInt(whole + fraction), exp: Number(e) - fraction.length };
}

/** x · factor, rounded half away from zero, as a whole number, for a finite x ≥ 0. */
function roundTimes(x: number, factor: bigint): bigint {
  const { digits, exp } = decimalOf(x);
  if (exp >= 0) return digits * factor * 10n ** BigInt(exp);
  const denominator = 10n ** BigInt(-exp);
  return (2n * digits * factor + denominator) / (2n * denominator);
}

const pad = (n: bigint, width: number): string => n.toString().padStart(width, '0');

/** The hemisphere letter "follows the rounded value; a value that rounds to 0 gets N or E" (EARTH-5). */
const letter = (value: number, rounded: bigint, positive: string, negative: string): string =>
  rounded === 0n || value >= 0 ? positive : negative;

/** `46.6863° N`: 4 decimals. */
function decimalPart(value: number, positive: string, negative: string): string {
  const units = roundTimes(Math.abs(value), 10_000n);
  return `${units / 10_000n}.${pad(units % 10_000n, 4)}° ${letter(value, units, positive, negative)}`;
}

/** `46°49′05.5″ N`: tenths of an arcsecond, with carries into minutes and degrees. */
function dmsPart(value: number, positive: string, negative: string): string {
  const tenths = roundTimes(Math.abs(value), 36_000n);
  const degrees = tenths / 36_000n;
  const minutes = (tenths % 36_000n) / 600n;
  const seconds = tenths % 600n;
  return `${degrees}°${pad(minutes, 2)}′${pad(seconds / 10n, 2)}.${seconds % 10n}″ ${letter(value, tenths, positive, negative)}`;
}

/** `2'632'479`: whole metres with `'` as the thousands separator (SPEC 0.2). */
function grouped(metres: number): string {
  const digits = String(Math.abs(metres));
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= 3) groups.unshift(digits.slice(Math.max(0, end - 3), end));
  return `${metres < 0 ? '-' : ''}${groups.join("'")}`;
}

/**
 * EARTH-5: a position as the app shows it. `decimal`: `46.6863° N, 7.8632° E`; `dms`:
 * `46°49′05.5″ N, 8°13′39.0″ E`; `lv95`: `2'632'479, 1'170'652`, east and north in whole metres
 * rounded half up, and only within the area of use of LV95, elsewhere `decimal`. The longitude
 * is taken within ±180° (`wrapLongitude`).
 */
export function formatCoordinates(p: LatLon, format: CoordinateFormat): string {
  const position = { lat: p.lat, lon: wrapLongitude(p.lon) };
  if (format === 'lv95' && inLv95Area(position)) {
    const { e, n } = wgs84ToLv95(position);
    return `${grouped(Math.round(e))}, ${grouped(Math.round(n))}`;
  }
  if (format === 'dms') return `${dmsPart(position.lat, 'N', 'S')}, ${dmsPart(position.lon, 'E', 'W')}`;
  return `${decimalPart(position.lat, 'N', 'S')}, ${decimalPart(position.lon, 'E', 'W')}`;
}
