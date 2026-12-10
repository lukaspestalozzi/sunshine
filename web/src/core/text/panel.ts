/**
 * The information panel's texts that come from the crosshair's terrain: the sunshine headline
 * (PSUN-9) and the altitude (ELEV-7). The sun's detail texts are in `core/sun` (SUN-8).
 */
import type { DayWindow, Instant } from '../time';
import { clockText, formatUtcOffset, offsetAt, roundToNearestMinute } from '../time';
import { formatFixed } from './numbers';

/** A sun period (PSUN-6): from `start` up to `end` on the real timeline. */
export interface SunPeriod {
  readonly start: Instant;
  readonly end: Instant;
}

/** The headline's source: periods, unknown periods (PSUN-7) or a horizon being computed. */
export type Headline = { readonly periods: readonly SunPeriod[] } | 'unknown' | 'computing';

/** PSUN-9: `HH:mm` of the nearest minute, with its offset where it differs from the selected time's. */
function periodTime(zone: string, at: Instant, selectedOffset: number): string {
  const shown = roundToNearestMinute(zone, at);
  const offset = offsetAt(zone, shown);
  const text = clockText(zone, shown);
  return offset === selectedOffset ? text : `${text} ${formatUtcOffset(offset)}`;
}

/** PSUN-9: `Sunshine` and the periods, `all day`, `none this day`, `…` or `unknown`. */
export function headlineText(headline: Headline, day: DayWindow, zone: string, selected: Instant): string {
  if (headline === 'computing') return 'Sunshine …';
  if (headline === 'unknown') return 'Sunshine unknown';
  const { periods } = headline;
  if (periods.length === 0) return 'Sunshine none this day';
  const first = periods[0] as SunPeriod;
  if (periods.length === 1 && first.start <= day.start && first.end >= day.end) return 'Sunshine all day';
  const offset = offsetAt(zone, selected);
  // A period that ends with the day ends at its 00:00, the next date's midnight (PSUN-9).
  const parts = periods.map((p) => `${periodTime(zone, p.start, offset)}–${periodTime(zone, p.end, offset)}`);
  return `Sunshine ${parts.join(', ')}`;
}

/** The altitude cell (ELEV-7): known, being determined, or unknown. */
export type Altitude = { readonly metres: number } | 'computing' | 'unknown';

/** ELEV-7: whole metres, half away from zero, never `-0`, no thousands separator (DOM-32). */
export function altitudeText(altitude: Altitude): string {
  if (altitude === 'computing') return 'Altitude …';
  if (altitude === 'unknown') return 'Altitude unknown';
  return `Altitude ${formatFixed(altitude.metres, 0, 'half away from zero')} m`;
}
