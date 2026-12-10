/** The ground height at a position from a height field (HOR-2, SHADE-3). */
import { globalPixel } from '../geo';
import type { HeightField } from '../ports/height-field';
import { addTilesOfPixelBox } from './tile-grid';

/** Bilinear at a DEM zoom (DOM-8), loading the tiles it needs; NaN when unknown (ELEV-6). */
export async function groundAt(
  heights: HeightField,
  lat: number,
  lon: number,
  zoom: number,
  signal?: AbortSignal,
): Promise<number> {
  const p = globalPixel(lat, lon, zoom, heights.tileSize);
  if (heights.tiled) {
    const tiles = new Set<number>();
    addTilesOfPixelBox(tiles, zoom, heights.tileSize, p.x, p.x, p.y, p.y);
    await heights.load(zoom, tiles, signal);
  }
  return heights.sampler(zoom).at(p.x, p.y);
}
