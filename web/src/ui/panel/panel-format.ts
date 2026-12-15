// The texts of the information panel that need no DOM: the time chip, the details and the date dialog's
// month (INFO-4, INFO-9; D4.11, D8 decision 8). Plain code, so that the unit tests run it.

import { apparentElevation } from '../../core/sun.ts';
import { dayWindow, formatClock, formatOffset, type ZoneRules } from '../../core/time.ts';
import type { Instant, LocalDate } from '../../core/types.ts';

/** Whether the zone's offset changes within the selected day of a date (INFO-4). */
export function offsetChanges(date: LocalDate, z: ZoneRules): boolean {
  const { start, end } = dayWindow(date, z);
  return z.offsetAt(start) !== z.offsetAt(end - 1);
}

/** INFO-4: `HH:mm`, followed by the UTC offset on a day whose offset changes. */
export function timeChipText(t: Instant, date: LocalDate, z: ZoneRules): string {
  const clock = formatClock(t, z);
  return offsetChanges(date, z) ? `${clock} ${formatOffset(t, z)}` : clock;
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/** INFO-9: whole degrees, 360 shown as 0, with the 8-point compass direction of the degrees shown:
 *  `127° SE`. */
export function azimuthText(azimuth: number): string {
  const degrees = Math.floor((((azimuth % 360) + 360) % 360) + 0.5) % 360;
  return `${degrees}° ${COMPASS[Math.floor(degrees / 45 + 0.5) % 8]}`;
}

/** One decimal, rounded half up (SPEC 0.2), with `-` for a negative value and no `-0.0`. */
function oneDecimal(x: number): string {
  const tenths = Math.floor(x * 10 + 0.5 + 1e-9);
  const text = (Math.abs(tenths) / 10).toFixed(1);
  return tenths < 0 ? `-${text}` : text;
}

/** INFO-9: the apparent elevation of the sun's centre (SKY-2), one decimal: `23.4°`. */
export function elevationText(geometricElevation: number): string {
  return `${oneDecimal(apparentElevation(geometricElevation))}°`;
}

/** INFO-1, INFO-9: the altitude's value: `568 m`, `…` while it is determined, `unknown`. */
export function altitudeText(
  altitude: { readonly is: 'pending' } | { readonly is: 'ready'; readonly value: number } | { readonly is: 'unknown' },
): string {
  if (altitude.is === 'pending') return '…';
  if (altitude.is === 'unknown') return 'unknown';
  return `${Math.floor(altitude.value + 0.5)} m`;
}

/** INFO-9: an event's time `HH:mm`, with its UTC offset where it differs from the selected time's, or
 *  `none this day`. */
export function eventText(t: Instant | null, selected: Instant, z: ZoneRules): string {
  if (t === null) return 'none this day';
  const clock = formatClock(t, z);
  // The offset of the minute that is shown.
  const shown = Math.floor(t / 60_000 + 0.5) * 60_000;
  return z.offsetAt(shown) === z.offsetAt(selected) ? clock : `${clock} ${formatOffset(shown, z)}`;
}

// --- the date dialog ---------------------------------------------------------------------------------

/** D8 decision 8: the dates that the date dialog offers (INFO-4: at least 2000-01-01 to 2100-12-31). */
export const FIRST_DATE: LocalDate = { y: 2000, m: 1, d: 1 };
export const LAST_DATE: LocalDate = { y: 2100, m: 12, d: 31 };

/** `YYYY-MM-DD`. */
export function isoDate(d: LocalDate): string {
  return `${String(d.y).padStart(4, '0')}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
}

/** Whether the dialog offers a date. */
export function offered(d: LocalDate): boolean {
  const iso = isoDate(d);
  return iso >= isoDate(FIRST_DATE) && iso <= isoDate(LAST_DATE);
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** A month: its year and its number from 1. */
export interface Month {
  readonly y: number;
  readonly m: number;
}

/** The month n months later (earlier for a negative n). */
export function addMonths(month: Month, n: number): Month {
  const k = month.y * 12 + (month.m - 1) + n;
  return { y: Math.floor(k / 12), m: (k % 12) + 1 };
}

/** The number of days of a month. */
export function daysIn(month: Month): number {
  return new Date(Date.UTC(month.y, month.m, 0)).getUTCDate();
}

/** The grid of a month: six weeks from Monday, so that the dialog keeps its size from month to month; null
 *  for the cells before its first day and after its last. */
export function monthGrid(month: Month): (LocalDate | null)[][] {
  const first = new Date(Date.UTC(month.y, month.m - 1, 1)).getUTCDay();
  const lead = (first + 6) % 7;
  const cells: (LocalDate | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysIn(month); d++) cells.push({ y: month.y, m: month.m, d });
  while (cells.length < 42) cells.push(null);
  const weeks: (LocalDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
