import { describe, expect, test } from 'vitest';
import { BANDS } from '../../src/core/horizon';
import { EARTH_RADIUS_M } from '../../src/core/map';
import { ANSWERS, overlayAt, PLACES, phoneAt } from './regions';

describe.each(ANSWERS)('REG-4, TERR-4: a region has every height that the overlay over it reads, %s', (_, answer) => {
  test.each(PLACES.flatMap(([name, place]) => [[name, 11, place], [name, 12.4, place]] as const))(
    '%s, at zoom %d',
    async (_, zoom, place) => {
      const { missing, read } = await overlayAt(phoneAt(place, zoom), answer);
      expect(missing).toEqual([]);
      for (const z of [10, 11, 12, zoom < 12 ? 13 : 14]) expect([...read].some((name) => name.startsWith(`${z}/`))).toBe(true);
    },
    30_000,
  );
});

/** The reach of each DEM zoom, and map zooms at which the overlay reads it. By the zoom, other parts of a cell lie outside. */
const REACHES = BANDS.flatMap(({ to, z }) =>
  (z === 14 ? [12, 12.05, 12.1, 12.15, 12.2] : [11]).map((zoom) => ({ z, reach: to, zoom })),
);

test.each(REACHES.flatMap((one) => [0.5, 2, 3.2, 5, 6.5, 8].map((beyond) => ({ ...one, beyond }))))(
  'REG-4, OVL-9: also where the reach ends $beyond pt beside a tile of zoom $z, at map zoom $zoom',
  async ({ z, reach, zoom, beyond }) => {
    const worldPt = 512 * 2 ** zoom;
    const reachPt = (reach / (2 * Math.PI * EARTH_RADIUS_M)) * worldPt;
    const left = (Math.round(0.28 * 2 ** z) / 2 ** z) * worldPt + reachPt + beyond;
    const place = { lat: 0, lon: ((left + 20) / worldPt) * 360 - 180 };
    const view = { ...phoneAt(place, zoom), width: 40, height: 40, crosshair: { x: 20, y: 20 } };
    const { missing, read } = await overlayAt(view, ANSWERS[0][1], [270]);
    expect(missing).toEqual([]);
    expect(read.size).toBeGreaterThan(5);
  },
);
