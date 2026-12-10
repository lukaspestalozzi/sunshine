/**
 * The terrain behind the crosshair's results (`PointTerrain` of ./point.ts). Until the terrain core
 * is wired in, nothing is ever determined: the altitude and the horizon stay being computed.
 */
import type { PointTerrain } from './point';

export function pendingTerrain(): PointTerrain<never> {
  const never = <T>(signal: AbortSignal): Promise<T> =>
    new Promise<T>((_, reject) =>
      signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }),
    );
  return {
    altitude: (_at, _epoch, signal) => never<number | 'unknown'>(signal),
    horizon: (_at, _epoch, signal) => never(signal),
    state: () => 'unknown',
    periods: () => 'unknown',
  };
}
