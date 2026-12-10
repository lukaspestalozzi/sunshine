/**
 * The kind adapters of the sun and the day (README 3.1 to 3.3), calling `src/core/sun` and
 * `src/core/time`: the code the app uses (TEST-4). The case's zone reaches the app's code as an
 * explicit parameter, never through the process's zone.
 */
import { isAboveHorizon, sunEvents, sunPosition } from '../../../src/core/sun';
import { HOUR_MS, MINUTE_MS, dayWindow, parseIsoDate, stepCount, type DayWindow } from '../../../src/core/time';
import type { KindAdapter } from '../engine/adapter';
import { required } from './required';

/** The selected day (DOM-17) of the case's date in its zone, by the app's code. */
function selectedDay(date: string | undefined, zone: string | undefined): DayWindow {
  const d = parseIsoDate(required(date, 'date'));
  if (d === undefined) throw new Error(`date ${String(date)} is not a calendar date`);
  return dayWindow(d, required(zone, 'zone'));
}

/** 3.1: the sun position of DOM-20, the apparent elevation of DOM-21 and DOM-23's threshold. */
export const sunPositionAdapter: KindAdapter<'sun-position'> = (input, ctx) => {
  const at = ctx.instant(required(input.time, 'time'));
  const p = sunPosition(at, required(input.lat, 'lat'), required(input.lon, 'lon'));
  return Promise.resolve({
    azimuth_deg: p.azimuthDeg,
    elevation_deg: p.apparentElevationDeg,
    geometric_elevation_deg: p.geometricElevationDeg,
    refraction_deg: p.apparentElevationDeg - p.geometricElevationDeg,
    elevation_below_zero: p.apparentElevationDeg < 0,
    above_horizon: isAboveHorizon(p.geometricElevationDeg),
  });
};

/** 3.2: the first events within the selected day (SUN-4), the day length (SUN-5), the whole-day class. */
export const sunEventsAdapter: KindAdapter<'sun-events'> = (input) => {
  const day = selectedDay(input.date, input.zone);
  const e = sunEvents(day, required(input.lat, 'lat'), required(input.lon, 'lon'));
  return Promise.resolve({
    civil_dawn: e.civilDawn ?? 'absent',
    sunrise: e.sunrise ?? 'absent',
    sunset: e.sunset ?? 'absent',
    civil_dusk: e.civilDusk ?? 'absent',
    day_length_minutes: e.dayLengthMs / MINUTE_MS,
    whole_day: e.wholeDay ?? 'neither',
  });
};

/** 3.3: the selected day's length (DOM-17) and its number of steps per step size (DOM-19). */
export const dayStepsAdapter: KindAdapter<'day-steps'> = (input) => {
  const day = selectedDay(input.date, input.zone);
  return Promise.resolve({
    day_length_hours: (day.end - day.start) / HOUR_MS,
    step_counts: required(input.step_minutes, 'step_minutes').map((s) => stepCount(day, s)),
  });
};
