import { horizonAt } from './horizon';
import type { Position } from './map';
import { type Interval, sunAt, upperEdge } from './sun';
import type { Skyline } from './sunshine';

const PATH_MS = 5 * 60_000;

/** Where the sun's upper edge stands at an instant, in degrees. The picture ends at 0° (INFO-5). */
export interface PathPoint {
  readonly instant: number;
  readonly angle: number;
}

/** The sun's path over a stretch of time. */
export function pathOf({ start, end }: Interval, position: Position): PathPoint[] {
  const instants = [start];
  for (let instant = Math.floor(start / PATH_MS + 1) * PATH_MS; instant < end; instant += PATH_MS) instants.push(instant);
  instants.push(end);
  return instants.map((instant) => ({ instant, angle: edgeAt(instant, position) }));
}

export const edgeAt = (instant: number, position: Position) =>
  Math.max(0, upperEdge(sunAt(instant, position).elevation));

/** In place of the terrain's height in a direction where the sun stands at night only: nobody looks there. */
export const NOT_LOOKED_AT = -Infinity;

/** The terrain in the sun's direction, in degrees and not below 0, at each of the instants. `NaN` where it is unknown. */
export function ridgeOf(instants: readonly number[], position: Position, skyline: Skyline): Float64Array {
  if (skyline === 'no horizon') return new Float64Array(instants.length).fill(Number.NaN);
  return Float64Array.from(instants, (instant) => {
    const { lower, upper } = horizonAt(skyline, sunAt(instant, position).azimuth);
    if (Number.isNaN(lower)) return NOT_LOOKED_AT;
    return upper > lower ? Number.NaN : Math.max(0, lower);
  });
}
