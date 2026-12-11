/**
 * Lines of sight to terrain on DOM-3's sphere: the drop d² · (1 − k) / (2R) with the terrain
 * refraction coefficient k = 0.13 (not the sun's refraction, DOM-21) of HOR-3. The tangent of the
 * elevation angle of terrain of height h at distance d from an eye is (h − h_eye − d² · (1 − k) / (2R)) / d.
 */
import { EARTH_RADIUS_M } from './sphere';

export const TERRAIN_REFRACTION_K = 0.13;

/** (1 − k) / (2R) in m⁻¹: a line of sight drops by CURVATURE_PER_M · d² over ground distance d. */
export const CURVATURE_PER_M = (1 - TERRAIN_REFRACTION_K) / (2 * EARTH_RADIUS_M);

export const DEG = Math.PI / 180;
