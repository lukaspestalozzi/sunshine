import { DIRECTIONS, type Horizon } from '../../src/core/horizon';

/** A horizon that stands equally high all around, or between two angles where heights are missing. */
export const flatHorizon = (lower: number, upper = lower): Horizon => ({
  lower: new Float32Array(DIRECTIONS).fill(lower),
  upper: new Float32Array(DIRECTIONS).fill(upper),
  eye: 500,
});

/** The same horizon with another angle between two azimuths. */
export function withWall(horizon: Horizon, from: number, to: number, lower: number, upper = lower): Horizon {
  const [first, last] = [from, to].map((azimuth) => (azimuth / 360) * DIRECTIONS) as [number, number];
  return { ...horizon, lower: horizon.lower.slice().fill(lower, first, last), upper: horizon.upper.slice().fill(upper, first, last) };
}
