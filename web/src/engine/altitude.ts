// The altitude at a location (ELEV-5 to ELEV-7): DEM zoom 12, bilinear, from 1, 2 or 4 tiles.
//
// API:
//   altitude(terrain, lat, lon, signal?, zoom = 12): Promise<number | null>
//                                                                    — null: unknown (ELEV-6); rejects
//                                                                      with an AbortError when abandoned (ELEV-8).
//   altitudeIfHeld(client, lat, lon): number | null | undefined     — the value at once when its tiles
//                                                                      are held (ELEV-7), undefined if not.

import type { Terrain } from '../core/terrain';
import type { TileClient } from './tile-client';

export const ALTITUDE_ZOOM = 12;

export async function altitude(terrain: Terrain, lat: number, lon: number, signal?: AbortSignal, zoom = ALTITUDE_ZOOM): Promise<number | null> {
  const keys = terrain.tilesFor(zoom, lat, lon);
  if (!keys.length) return null; // beyond the Web-Mercator limit: no tile is requested (DOM-2)
  await terrain.load(keys, signal);
  return terrain.heightAt(zoom, lat, lon);
}

export function altitudeIfHeld(client: TileClient, lat: number, lon: number): number | null | undefined {
  const keys = client.tilesFor(ALTITUDE_ZOOM, lat, lon);
  if (!keys.length) return null;
  if (!client.held(keys)) return undefined;
  return client.heightAt(ALTITUDE_ZOOM, lat, lon);
}
