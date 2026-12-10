/**
 * The sun periods of a day at the crosshair (PSUN-6, PSUN-7): every maximal interval of the day in
 * which the sunshine state is sun, from a horizon profile alone (HOR-10: no terrain is read).
 *
 * The day is scanned every 20 s, so that every period and every gap of a minute or more contains a
 * scanned instant, and each change of state is bisected to under a second (PSUN-6: 10 s).
 * Periods shorter than a minute are omitted. An unknown state at an instant with the upper edge
 * above 0° makes the day unknown; at or below 0° (night, DOM-23) it counts as no sun.
 */
import type { HorizonProfile } from '../horizon/profile';
import { pointSunshine, type SunDirection } from './state';

/** The sun at an instant (epoch ms), from the sun model (DOM-20 to DOM-22) or a synthetic sun. */
export type SunAt = (instant: number) => SunDirection;

/** [start, end) as epoch ms; a period that runs to the end of the day ends at the next midnight. */
export type Period = readonly [number, number];

const SCAN_MS = 20_000;
const PRECISION_MS = 500;
const MIN_PERIOD_MS = 60_000;

class UnknownDay extends Error {}

/** PSUN-6, PSUN-7: the periods of the day [dayStart, dayEnd), or 'unknown'. */
export function sunPeriods(
  profile: HorizonProfile | undefined,
  sunAt: SunAt,
  dayStart: number,
  dayEnd: number,
): Period[] | 'unknown' {
  if (profile === undefined) return 'unknown';
  const sunny = (t: number): boolean => {
    const sun = sunAt(t);
    const state = pointSunshine(profile, sun);
    if (state === 'unknown') {
      if (sun.upperEdgeDeg > 0) throw new UnknownDay();
      return false;
    }
    return state === 'sun';
  };
  try {
    const periods: Period[] = [];
    // The last instant scanned is the day's last millisecond, so a change just before midnight is seen.
    const times: number[] = [];
    for (let t = dayStart; t < dayEnd; t += SCAN_MS) times.push(t);
    if ((times[times.length - 1] as number) < dayEnd - 1) times.push(dayEnd - 1);
    let previous = sunny(times[0] as number);
    let start: number | undefined = previous ? dayStart : undefined;
    for (let i = 1; i < times.length; i++) {
      const t = times[i] as number;
      const now = sunny(t);
      if (now === previous) continue;
      const change = bisect(sunny, times[i - 1] as number, t, previous);
      if (now) start = change;
      else {
        periods.push([start as number, change]);
        start = undefined;
      }
      previous = now;
    }
    if (start !== undefined) periods.push([start, dayEnd]);
    return periods.filter(([s, e]) => e - s >= MIN_PERIOD_MS);
  } catch (e) {
    if (e instanceof UnknownDay) return 'unknown';
    throw e;
  }
}

/** The instant of the change between a (state `atA`) and b, to within PRECISION_MS. */
function bisect(sunny: (t: number) => boolean, a: number, b: number, atA: boolean): number {
  let lo = a;
  let hi = b;
  while (hi - lo > PRECISION_MS) {
    const mid = (lo + hi) / 2;
    if (sunny(mid) === atA) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
