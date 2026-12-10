/**
 * The sun events of the selected day (SUN-4) and the day length (SUN-5): crossings of the sun
 * centre's geometric elevation through −0.833° and −6° (DOM-23), for an observer at sea level
 * without terrain, searched only within the selected day (DOM-17), so that an event of another
 * day is never reported (Appendix C.1).
 */
import type { DayWindow } from '../time/day';
import { MINUTE_MS, type Instant } from '../time/instant';
import { crossings, monotonicPieces, type Crossing } from './crossings';
import { geometricElevationDeg, solarCoordinates } from './noaa';
import { CIVIL_TWILIGHT_GEOMETRIC_DEG, HORIZON_GEOMETRIC_DEG } from './thresholds';

/** The elevation's extrema lie about 12 h apart; samples 20 min apart never miss one. */
const SAMPLE_MS = 20 * MINUTE_MS;

export interface SunEvents {
  /** The first occurrence within the day of each event, or undefined when it does not occur. */
  readonly civilDawn: Instant | undefined;
  readonly sunrise: Instant | undefined;
  readonly sunset: Instant | undefined;
  readonly civilDusk: Instant | undefined;
  /** Time within the day during which the sun is above the horizon (DOM-23), every interval counted. */
  readonly dayLengthMs: number;
  /** When neither sunrise nor sunset occurs: whether the sun is above or below the horizon all day. */
  readonly wholeDay: 'above' | 'below' | undefined;
}

/** The sun events and day length of a day at latDeg, lonDeg (SUN-4, SUN-5). */
export function sunEvents(day: DayWindow, latDeg: number, lonDeg: number): SunEvents {
  const f = (t: Instant): number => geometricElevationDeg(solarCoordinates(t), latDeg, lonDeg);
  const pieces = monotonicPieces(f, day.start, day.end, SAMPLE_MS);
  const horizon = crossings(f, pieces, HORIZON_GEOMETRIC_DEG, day.end);
  const civil = crossings(f, pieces, CIVIL_TWILIGHT_GEOMETRIC_DEG, day.end);
  const first = (list: readonly Crossing[], rising: boolean): Instant | undefined =>
    list.find((c) => c.rising === rising)?.at;

  const aboveAtStart = (pieces.values[0] as number) >= HORIZON_GEOMETRIC_DEG;
  let dayLengthMs = 0;
  let above = aboveAtStart;
  let since = day.start;
  for (const c of horizon) {
    if (above) dayLengthMs += c.at - since;
    above = c.rising;
    since = c.at;
  }
  if (above) dayLengthMs += day.end - since;

  return {
    civilDawn: first(civil, true),
    sunrise: first(horizon, true),
    sunset: first(horizon, false),
    civilDusk: first(civil, false),
    dayLengthMs,
    wholeDay: horizon.length === 0 ? (aboveAtStart ? 'above' : 'below') : undefined,
  };
}
