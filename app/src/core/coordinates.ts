import type { Position } from './map';

/** `46.6863° N, 7.8632° E` (EARTH-5, format `Decimal`). */
export function formatDecimal({ lat, lon }: Position): string {
  return `${degrees(lat, 'N', 'S')}, ${degrees(lon, 'E', 'W')}`;
}

/** The letter follows the rounded value; what rounds to 0 gets the positive letter. */
function degrees(value: number, positive: string, negative: string): string {
  const rounded = Math.abs(value).toFixed(4);
  return `${rounded}° ${value < 0 && Number(rounded) !== 0 ? negative : positive}`;
}
