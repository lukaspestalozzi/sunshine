const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/** `127° SE`: whole degrees, 360 shown as 0, and the nearest of eight points of the compass (INFO-9). */
export const directionText = (azimuth: number) =>
  `${Math.round(azimuth) % 360}° ${POINTS[Math.round(azimuth / 45) % 8]}`;

/** `23.4°` (INFO-9) */
export const elevationText = (degrees: number) => `${(Math.round(degrees * 10) / 10 || 0).toFixed(1)}°`;
