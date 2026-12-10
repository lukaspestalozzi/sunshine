/**
 * The DEM as a height field for one computation (a horizon, an overlay step): the tiles it loads
 * stay referenced here until the computation ends, whatever the service's cache evicts meanwhile,
 * and its samplers read them synchronously (core/ports/height-field.ts).
 */
import type { HeightField, HeightSampler } from '../ports/height-field';
import type { TileHeights } from './dem-heights';
import type { ElevationService } from './elevation';
import { TileGridSampler, tileOfIndex } from './tile-grid';

export function demHeightField(service: ElevationService): HeightField {
  const byZoom = new Map<number, Map<number, TileHeights | null>>();
  const tilesOf = (zoom: number): Map<number, TileHeights | null> => {
    let m = byZoom.get(zoom);
    if (m === undefined) byZoom.set(zoom, (m = new Map<number, TileHeights | null>()));
    return m;
  };
  return {
    tileSize: service.tileSize,
    tiled: true,
    async load(zoom: number, tiles: Iterable<number>, signal?: AbortSignal): Promise<void> {
      const have = tilesOf(zoom);
      const wanted = [...new Set(tiles)].filter((i) => !have.has(i));
      const loaded = await Promise.all(wanted.map((i) => service.tile(tileOfIndex(i, zoom), signal)));
      wanted.forEach((i, n) => have.set(i, loaded[n] as TileHeights | null));
    },
    has(zoom: number, index: number): boolean {
      return tilesOf(zoom).has(index);
    },
    sampler(zoom: number): HeightSampler {
      const have = tilesOf(zoom);
      return new TileGridSampler(zoom, service.tileSize, (i) => have.get(i));
    },
  };
}
