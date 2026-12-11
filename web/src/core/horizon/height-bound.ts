/**
 * DOM-25's height bound H: the highest terrain that can exist around an observer. 4810 m (the Alps'
 * highest summit, rounded up) where the observer lies at 35° N to 72° N and 25° W to 35° E, bounds
 * included; 8849 m (Everest) elsewhere.
 */
export const EUROPE_HEIGHT_BOUND_M = 4810;
export const WORLD_HEIGHT_BOUND_M = 8849;

/**
 * `lon` may be counted continuously (the camera's, DOM-13) and is wrapped first: after a pan over a
 * world's width the Alps are still in the box. A longitude within −180° … 180° is used unchanged.
 */
export function heightBound(lat: number, lon: number): number {
  const wrapped = lon >= -180 && lon <= 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180;
  return lat >= 35 && lat <= 72 && wrapped >= -25 && wrapped <= 35 ? EUROPE_HEIGHT_BOUND_M : WORLD_HEIGHT_BOUND_M;
}
