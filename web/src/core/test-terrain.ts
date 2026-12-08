// A terrain defined by a function of the distance and bearing from an anchor, for unit tests.
import { distance, initialBearing, latOfMercY, lonOfMercX, mercX, mercY } from './geo';
import type { Terrain } from './terrain';

export function fnTerrain(lat0: number, lon0: number, f: (d: number, bearing: number) => number | null): Terrain {
  const at = (lat: number, lon: number) => f(distance(lat0, lon0, lat, lon), initialBearing(lat0, lon0, lat, lon));
  return {
    usesTiles: false,
    tilesFor: () => [],
    load: async () => {},
    heightAt: (_z, lat, lon) => at(lat, lon),
    heightAtMerc: (_z, mx, my) => {
      const h = at(latOfMercY(my), lonOfMercX(mx));
      return h === null ? NaN : h;
    },
  };
}

export { mercX, mercY };
