/**
 * The map's scale (DOM-5): at map zoom z the world is 512 · 2^z pt wide, so at latitude φ one pt
 * is 2π · R · cos φ / (512 · 2^z) metres on the ground (REF-57). SHADE-1 measures cells with it,
 * at the centre of the area.
 */
import { EARTH_RADIUS_M } from './sphere';

/** The width of the world map at map zoom 0, in pt (DOM-5). */
export const WORLD_PT_AT_ZOOM_0 = 512;

/** Metres on the ground per pt along the parallel at latitude latDeg, at map zoom z. */
export function metresPerPt(latDeg: number, zoom: number): number {
  return (2 * Math.PI * EARTH_RADIUS_M * Math.cos((latDeg * Math.PI) / 180)) / (WORLD_PT_AT_ZOOM_0 * 2 ** zoom);
}

/** Degrees of longitude per pt at map zoom z (DOM-5). */
export function degreesPerPt(zoom: number): number {
  return 360 / (WORLD_PT_AT_ZOOM_0 * 2 ** zoom);
}
