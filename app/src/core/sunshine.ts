import { type Horizon, horizonAt } from './horizon';
import type { Position } from './map';
import { type Interval, lastBefore, sunAt, upperEdge } from './sun';

const MINUTE_MS = 60_000;
/** The boundary of a period is found this closely. LIGHT-2 allows 10 s. */
const FOUND_MS = 1000;

/** The state of a position at an instant (LIGHT-1). At night it is in shade. */
export type Sunshine = 'sun' | 'shade' | 'unknown';

/** The terrain around a position. There is no horizon where the height at the position itself is unknown (TERR-5). */
export type Skyline = Horizon | 'no horizon';

/** LIGHT-1, by the azimuth and the apparent elevation of the sun's upper edge (SKY-2). */
export function sunshine(azimuth: number, edge: number, skyline: Skyline): Sunshine {
  if (edge <= 0) return 'shade';
  if (skyline === 'no horizon') return 'unknown';
  const { lower, upper } = horizonAt(skyline, azimuth);
  if (edge > upper) return 'sun';
  return edge <= lower ? 'shade' : 'unknown';
}

export function sunshineAt(instant: number, position: Position, skyline: Skyline): Sunshine {
  const { azimuth, elevation } = sunAt(instant, position);
  return sunshine(azimuth, upperEdge(elevation), skyline);
}

/** When the crosshair is known to be in sun, and whether that is known for the whole day. */
export interface SunOfDay {
  readonly parts: readonly Interval[];
  readonly isKnown: boolean;
}

/** The sun periods of a day (LIGHT-2). They are unknown as soon as the state is unknown at some time of the day. */
export function sunPeriods(day: Interval, position: Position, skyline: Skyline): readonly Interval[] | 'unknown' {
  const { parts, isKnown } = sunOfDay(day, position, skyline);
  return isKnown ? parts : 'unknown';
}

export function sunOfDay(day: Interval, position: Position, skyline: Skyline): SunOfDay {
  const isSunAt = (instant: number) => sunshineAt(instant, position, skyline) === 'sun';
  const parts: Interval[] = [];
  let isKnown = true;
  let since: number | null = null;
  for (let instant = day.start; instant < day.end; instant += MINUTE_MS) {
    const state = sunshineAt(instant, position, skyline);
    if (state === 'unknown') isKnown = false;
    const isSun = state === 'sun';
    if (isSun === (since !== null)) continue;
    const boundary: number =
      instant === day.start ? instant : lastBefore(instant - MINUTE_MS, instant, FOUND_MS, (one) => isSunAt(one) !== isSun);
    if (since !== null) parts.push({ start: since, end: boundary });
    since = isSun ? boundary : null;
  }
  if (since !== null) parts.push({ start: since, end: day.end });
  return { parts, isKnown };
}

/** What the disc of the sun and its line show (INFO-10). */
export type SkyState = Sunshine | 'night' | 'loading';

/** What holds at the crosshair, and until when (INFO-7). */
export type Headline =
  | { readonly says: 'sun' | 'shade' | 'night until'; readonly until: number }
  | { readonly says: 'shade until sunset' | 'shade all day' | 'night' | 'unknown' | 'loading' };

/**
 * The rows of INFO-7. `up` are the day's times above the horizon. For a few minutes after sunrise and before sunset the
 * sun's upper edge is still at or below 0° (SKY-2): the state is night, but the headline says shade, as the details name
 * the sunrise that has passed.
 */
export function headlineAt(
  instant: number,
  state: SkyState,
  periods: readonly Interval[] | 'unknown',
  up: readonly Interval[],
): Headline {
  if (state === 'loading') return { says: 'loading' };
  if (state === 'night' && !up.some(({ start, end }) => start <= instant && instant < end)) {
    const until = up.find(({ start }) => start > instant)?.start;
    return until === undefined ? { says: 'night' } : { says: 'night until', until };
  }
  if (periods === 'unknown') return { says: 'unknown' };
  const next = periods.find(({ end }) => end > instant);
  if (next) return next.start <= instant ? { says: 'sun', until: next.end } : { says: 'shade', until: next.start };
  return { says: periods.length > 0 ? 'shade until sunset' : 'shade all day' };
}
