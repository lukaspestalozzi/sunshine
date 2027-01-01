import { describe, expect, test } from 'vitest';
import type { Position } from '../../src/core/map';
import { hasRouteData, ROUTES_LAST_ZOOM, routesPartOf } from '../../src/core/ski-routes';

/** The tile of a zoom that holds a place, and where in it the place is. */
const tileAt = ({ lat, lon }: Position, z: number) => {
  const [x, y] = [((lon + 180) / 360) * 2 ** z, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z];
  return [z, Math.floor(x), Math.floor(y)] as const;
};

describe('VIEW-17: where the ski routes are known', () => {
  test('everywhere in Switzerland and Liechtenstein, and a little beyond the border', () => {
    const places = {
      Bern: [46.948, 7.4474], Geneva: [46.2, 6.15], Chiasso: [45.83, 9.02], Schaffhausen: [47.7, 8.63], Vaduz: [47.141, 9.5215],
      'Piz Chavalatsch': [46.622, 10.49], 'Dufourspitze': [45.9369, 7.8668], 'the Silvretta hut': [46.858, 10.04],
    } as const;
    for (const [name, [lat, lon]] of Object.entries(places)) expect(hasRouteData({ lat, lon }), name).toBe(true);
  });

  test('not in Innsbruck, Milan, Chamonix’s Aravis, Lyon, and far away', () => {
    for (const [lat, lon] of [[47.2692, 11.4041], [45.46, 9.19], [45.9, 6.4], [45.76, 4.84], [-46.9, 7.4], [46.9, -172]] as const) {
      expect(hasRouteData({ lat, lon }), `${lat} ${lon}`).toBe(false);
    }
  });

  test('a tile agrees with the places in it', () => {
    const counts = { all: 0, nothing: 0, part: 0 };
    for (let lat = 45.6; lat <= 48; lat += 0.0307) {
      for (let lon = 5.6; lon <= 11; lon += 0.0413) {
        const part = routesPartOf(...tileAt({ lat, lon }, 13));
        if (typeof part !== 'string') {
          counts.part++;
          continue;
        }
        counts[part]++;
        expect(hasRouteData({ lat, lon }), `${lat} ${lon}`).toBe(part === 'all');
      }
    }
    for (const count of Object.values(counts)) expect(count).toBeGreaterThan(100);
  });

  test('at every zoom', () => {
    for (let z = 0; z <= ROUTES_LAST_ZOOM; z++) {
      expect(routesPartOf(...tileAt({ lat: 46.948, lon: 7.4474 }, z)), `${z}`).not.toBe('nothing');
      if (z >= 9) expect(routesPartOf(...tileAt({ lat: 52.5, lon: 13.4 }, z)), `${z}`).toBe('nothing');
    }
  });
});
