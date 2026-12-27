import type { Position } from './map';

/** The formats of positions, by their names in the settings (EARTH-5, CFG-1). */
export const COORDINATE_FORMATS = ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95'] as const;
export type CoordinateFormat = (typeof COORDINATE_FORMATS)[number];

/** EARTH-5 */
export function formatPosition(position: Position, format: CoordinateFormat): string {
  const { lat, lon } = position;
  if (format === 'Swiss grid LV95') {
    const grid = toSwissGrid(position);
    if (grid) return `${metres(grid.east)}, ${metres(grid.north)}`;
  }
  const angle = format === 'Degrees, minutes, seconds' ? sexagesimal : decimal;
  return `${angle(lat, 'N', 'S')}, ${angle(lon, 'E', 'W')}`;
}

/** `46.6863° N` */
const decimal = (value: number, positive: string, negative: string) => {
  const rounded = Math.abs(value).toFixed(4);
  return `${rounded}° ${letter(value, Number(rounded), positive, negative)}`;
};

/** `46°49′05.5″ N` */
const sexagesimal = (value: number, positive: string, negative: string) => {
  const tenths = Math.round(Math.abs(value) * 36_000);
  const degrees = Math.floor(tenths / 36_000);
  const minutes = Math.floor((tenths % 36_000) / 600);
  const seconds = (tenths % 600) / 10;
  const text = `${degrees}°${String(minutes).padStart(2, '0')}′${seconds.toFixed(1).padStart(4, '0')}″`;
  return `${text} ${letter(value, tenths, positive, negative)}`;
};

/** The letter follows the rounded value; what rounds to 0 gets the positive letter. */
const letter = (value: number, rounded: number, positive: string, negative: string) =>
  value < 0 && rounded !== 0 ? negative : positive;

/** `2'632'479` */
const metres = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, "'");

/**
 * The position in the Swiss grid LV95 in metres, or nothing outside its area. The formulas are swisstopo's approximate
 * ones ("Approximate formulas for the transformation between Swiss projection coordinates and WGS84"): the latitude and
 * the longitude are the differences from Bern in units of 10 000″.
 */
export function toSwissGrid({ lat, lon }: Position): { readonly east: number; readonly north: number } | null {
  if (lat < 45.81 || lat > 47.81 || lon < 5.95 || lon > 10.5) return null;
  const p = (lat * 3600 - 169_028.66) / 10_000;
  const l = (lon * 3600 - 26_782.5) / 10_000;
  return {
    east: 2_600_072.37 + 211_455.93 * l - 10_938.51 * l * p - 0.36 * l * p ** 2 - 44.54 * l ** 3,
    north: 1_200_147.07 + 308_807.95 * p + 3_745.25 * l ** 2 + 76.63 * p ** 2 - 194.56 * l ** 2 * p + 119.79 * p ** 3,
  };
}
