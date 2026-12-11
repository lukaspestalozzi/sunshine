/**
 * The coordinate texts of MAP-10, with the locale-independent rules of DOM-32 and the rounding
 * of DOM-33 on the decimal each value stands for (core/text/numbers).
 */
import { groupThousands, roundRatio, roundToDecimals, scaledText } from '../text/numbers';
import { inLv95Area, wgs84ToLv95 } from './lv95';

/** The values of the `Coordinates` setting (MAP-10). */
export type CoordinateFormat = 'decimal' | 'dms' | 'lv95';

/** `46.6863° N`: the absolute value rounded half away from zero to 4 decimals, the letter from the rounded value. */
function decimalPart(value: number, positive: string, negative: string): string {
  const units = roundToDecimals(value, 4, 'half away from zero');
  return `${scaledText(units < 0n ? -units : units, 4)}° ${units < 0n ? negative : positive}`;
}

/** `Decimal`: `46.6863° N, 7.8632° E` (MAP-10). */
export function decimalText(latDeg: number, lonDeg: number): string {
  return `${decimalPart(latDeg, 'N', 'S')}, ${decimalPart(lonDeg, 'E', 'W')}`;
}

const pad2 = (n: bigint): string => n.toString().padStart(2, '0');

/**
 * `46°41′10.7″ N` from a signed count of tenths of an arcsecond, in integer arithmetic, so that
 * 59.96″ carries into the minutes and 60′ into the degrees exactly.
 */
function dmsPart(tenths: bigint, positive: string, negative: string): string {
  const abs = tenths < 0n ? -tenths : tenths;
  const degrees = abs / 36_000n;
  const minutes = (abs % 36_000n) / 600n;
  const secondTenths = abs % 600n;
  const text = `${degrees.toString()}°${pad2(minutes)}′${pad2(secondTenths / 10n)}.${(secondTenths % 10n).toString()}″`;
  return `${text} ${tenths < 0n ? negative : positive}`;
}

/** Degrees rounded half away from zero to whole tenths of an arcsecond (MAP-10). */
export function dmsTenths(valueDeg: number): bigint {
  return roundRatio(valueDeg, 36_000n, 1n, 'half away from zero');
}

/**
 * `Degrees, minutes, seconds` from latitude and longitude in signed tenths of an arcsecond: for
 * values that are already rounded, such as typed seconds (SRCH-25).
 */
export function dmsTextOfTenths(latTenths: bigint, lonTenths: bigint): string {
  return `${dmsPart(latTenths, 'N', 'S')}, ${dmsPart(lonTenths, 'E', 'W')}`;
}

/** `Degrees, minutes, seconds`: `46°41′10.7″ N, 7°51′47.5″ E` (MAP-10, REF-77). */
export function dmsText(latDeg: number, lonDeg: number): string {
  return dmsTextOfTenths(dmsTenths(latDeg), dmsTenths(lonDeg));
}

/**
 * LV95 metres as `2'632'479, 1'170'652`: whole metres rounded half up, easting first (MAP-10).
 * Takes numbers or typed decimal texts (SRCH-25 writes the typed values, not a round trip).
 */
export function lv95Text(e: number | string, n: number | string): string {
  const metres = (v: number | string): string => groupThousands(roundRatio(v, 1n, 1n, 'half up'));
  return `${metres(e)}, ${metres(n)}`;
}

/**
 * The coordinates of a position in the chosen format (MAP-9, MAP-10). LV95 is shown only within
 * its area of use; outside it the `Decimal` format is shown (REF-76).
 */
export function coordinatesText(latDeg: number, lonDeg: number, format: CoordinateFormat): string {
  switch (format) {
    case 'decimal':
      return decimalText(latDeg, lonDeg);
    case 'dms':
      return dmsText(latDeg, lonDeg);
    case 'lv95': {
      if (!inLv95Area(latDeg, lonDeg)) return decimalText(latDeg, lonDeg);
      const p = wgs84ToLv95(latDeg, lonDeg);
      return lv95Text(p.e, p.n);
    }
  }
}
