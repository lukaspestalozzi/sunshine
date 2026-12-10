/**
 * The detail texts of the sun (SUN-8), without their labels, by DOM-32 and DOM-33.
 */
import { roundToDecimals, scaledText } from '../text/numbers';
import { MINUTE_MS, SECOND_MS, type Instant } from '../time/instant';
import { clockText, formatUtcOffset, roundToNearestMinute } from '../time/text';
import { offsetAt } from '../time/zone';

const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/** `174° S`: whole degrees half up, 360 shown as 0, and the 8-point direction of the rounded value. */
export function azimuthText(azimuthDeg: number): string {
  const rounded = Number(roundToDecimals(azimuthDeg, 0, 'half up')) % 360;
  // 338–359 and 0–22 are N, 23–67 NE, …: sectors of 45° centred on the directions.
  const direction = DIRECTIONS[Math.floor(((rounded + 22) % 360) / 45)] ?? 'N';
  return `${rounded}° ${direction}`;
}

/** `19.7°`: the apparent elevation with one decimal, half away from zero, never `-0.0`. */
export function elevationText(apparentDeg: number): string {
  return `${scaledText(roundToDecimals(apparentDeg, 1, 'half away from zero'), 1)}°`;
}

/**
 * An event's time: `HH:mm` of the nearest minute, followed by its offset when the rounded event's
 * offset differs from the selected time's; `none this day` when the event is absent.
 */
export function eventText(zone: string, event: Instant | undefined, selected: Instant): string {
  if (event === undefined) return 'none this day';
  const shown = roundToNearestMinute(zone, event);
  const offset = offsetAt(zone, shown);
  const text = clockText(zone, shown);
  return offset === offsetAt(zone, selected) ? text : `${text} ${formatUtcOffset(offset)}`;
}

/** `8 h 33 min`: the day length rounded to the nearest minute (30 s and more up). */
export function dayLengthText(dayLengthMs: number): string {
  const minutes = Math.floor((dayLengthMs + 30 * SECOND_MS) / MINUTE_MS);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** The whole-day text (SUN-4), only when the sun is on one side of the horizon all day. */
export function wholeDayText(wholeDay: 'above' | 'below' | undefined): string | undefined {
  if (wholeDay === undefined) return undefined;
  return `Sun ${wholeDay} the horizon all day`;
}
