/**
 * DOM-25's height bound H: the highest terrain that can exist around an observer. 4810 m (the Alps'
 * highest summit, rounded up) where the observer lies at 35° N to 72° N and 25° W to 35° E, bounds
 * included; 8849 m (Everest) elsewhere.
 */
export const EUROPE_HEIGHT_BOUND_M = 4810;
export const WORLD_HEIGHT_BOUND_M = 8849;

export function heightBound(lat: number, lon: number): number {
  return lat >= 35 && lat <= 72 && lon >= -25 && lon <= 35 ? EUROPE_HEIGHT_BOUND_M : WORLD_HEIGHT_BOUND_M;
}
