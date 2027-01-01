import { describe, expect, test } from 'vitest';
import type { Position } from '../../src/core/map';
import { hasWinterMap, pictureOf, WINTER_ZOOMS } from '../../src/core/winter-map';

/** The tile of a zoom that holds a place. */
const tileAt = ({ lat, lon }: Position, z: number): [z: number, x: number, y: number] => {
  const y = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
  return [z, Math.floor(((lon + 180) / 360) * 2 ** z), Math.floor(y * 2 ** z)];
};
const at = (place: Position, z: number) => {
  const picture = pictureOf(...tileAt(place, z));
  return typeof picture === 'string' ? picture : 'a part';
};

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };
const INNSBRUCK = { lat: 47.2692, lon: 11.4041 };
const VADUZ = { lat: 47.141, lon: 9.5215 };
/** 150 m north of the summit of the Castor, on the border south of Zermatt: no whole sheet of the map at tile zoom 16 holds it. */
const CASTOR = { lat: 45.9232, lon: 7.7928 };

describe('VIEW-15: where the winter map has a picture', () => {
  test('everywhere in Switzerland and Liechtenstein, at every map zoom', () => {
    for (const place of [INTERLAKEN, VADUZ, CASTOR, { lat: 46.2, lon: 6.15 }, { lat: 47.7, lon: 8.63 }, { lat: 45.83, lon: 9.02 }]) {
      for (let zoom = 5; zoom <= 17; zoom += 0.25) expect(hasWinterMap(place, zoom), `${place.lat} ${zoom}`).toBe(true);
    }
  });

  test('ends the earlier, the finer the tiles are', () => {
    const last = (place: Position) => {
      let zoom = 5;
      while (hasWinterMap(place, zoom + 0.01)) zoom += 0.01;
      return Math.round(zoom * 10) / 10;
    };
    // The tiles change at every half map zoom.
    expect(last({ lat: 47.14, lon: 10.57 }), 'Landeck').toBe(11.5);
    expect(last(INNSBRUCK)).toBe(9.5);
    expect(hasWinterMap({ lat: 48.2, lon: 16.37 }, 5), 'Vienna').toBe(false);
  });
});

describe('VIEW-15: what a tile of the winter map shows', () => {
  test('all of its area in the country, at every zoom', () => {
    for (let z = WINTER_ZOOMS.first + 1; z <= WINTER_ZOOMS.last; z++) expect(at(INTERLAKEN, z), `${z}`).toBe('all');
  });

  test('nothing far outside', () => {
    for (let z = WINTER_ZOOMS.first; z <= WINTER_ZOOMS.last; z++) expect(at({ lat: 52.5, lon: 13.4 }, z), `${z}`).toBe('nothing');
    for (let z = 14; z <= WINTER_ZOOMS.last; z++) expect(at(INNSBRUCK, z), `${z}`).toBe('nothing');
  });

  test('a part at the edge, with the corners of the outline in parts of the tile', () => {
    const picture = pictureOf(7, 65, 45);
    if (typeof picture === 'string') throw new Error(picture);
    // The western edge goes through it from the north to the south.
    const west = picture.filter(([x, y]) => x > 0 && x < 1 && y > 0 && y < 1);
    expect(west.length).toBeGreaterThan(1);
    for (const [x] of west) expect(x).toBeGreaterThan(0.3);
  });

  test('ends at the border from tile zoom 17 on', () => {
    expect(at(VADUZ, 17)).toBe('all');
    // Chamonix and Como are on the sheets, but not in the country.
    for (const place of [{ lat: 45.9237, lon: 6.8694 }, { lat: 45.8081, lon: 9.0852 }]) {
      expect(at(place, 15)).not.toBe('nothing');
      for (const z of [17, 18, 19]) expect(at(place, z)).toBe('nothing');
    }
    // In the northernmost and the southernmost rows, no tile lies wholly in the country.
    for (const place of [{ lat: 47.8075, lon: 8.57 }, { lat: 45.8198, lon: 9.02 }]) {
      for (const z of [17, 18, 19]) expect(at(place, z), `${place.lat} ${z}`).toBe('nothing');
      expect(at(place, 16)).not.toBe('nothing');
    }
    // The border goes through the tile.
    for (const z of [17, 18, 19]) expect(at(CASTOR, z)).toBe('nothing');
  });

  test('agrees with the notice at the crosshair', () => {
    // Along a line from Interlaken over the edge of the map, and along one that crosses it again and again.
    for (const [lat, lon] of [[0.01, 0.06], [-0.012, 0.02], [0.0005, 0.03]] as const) {
      for (let i = 0; i < 200; i++) {
        const place = { lat: INTERLAKEN.lat + i * lat, lon: INTERLAKEN.lon + i * lon };
        for (const z of [8, 11, 13, 14, 15, 16]) {
          const picture = at(place, z);
          if (picture !== 'a part') expect(hasWinterMap(place, z - 2), `${place.lat} ${place.lon} ${z}`).toBe(picture === 'all');
        }
      }
    }
  });
});
