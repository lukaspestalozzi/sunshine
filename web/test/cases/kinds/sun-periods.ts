/**
 * Kind `sun-periods` (README 3.4): the sun periods of the selected day (PSUN-6, PSUN-7) from the
 * position's whole horizon profile on the pinned tiles (with HOR-5's early stop, as the app traces
 * it for its own sun), or from a synthetic complete profile of one angle (TEST-4), with the app's
 * sun model and the selected day of DOM-17 in the case's zone.
 */
import { uniformProfile } from '../../../src/core/horizon/profile';
import { solarCoordinates, sunPositionFrom } from '../../../src/core/sun';
import { sunPeriods } from '../../../src/core/sunshine/periods';
import { dayWindow, parseIsoDate } from '../../../src/core/time';
import type { KindAdapter } from '../engine/adapter';
import { caseEngine } from './terrain-common';

export const sunPeriodsAdapter: KindAdapter<'sun-periods'> = async (input, ctx) => {
  const lat = input.lat as number;
  const lon = input.lon as number;
  const date = parseIsoDate(input.date as string);
  if (date === undefined) throw new Error(`not a date: ${String(input.date)}`);
  const day = dayWindow(date, input.zone as string);
  const profile =
    input.horizon_deg !== undefined
      ? uniformProfile(input.horizon_deg)
      : await (
          await caseEngine(ctx, { lat, lon }, undefined)
        ).engine.horizon({ lat, lon }, { yearClamp: true, signal: ctx.signal });
  const periods = sunPeriods(profile, (t) => sunPositionFrom(solarCoordinates(t), lat, lon), day.start, day.end);
  return { periods };
};
