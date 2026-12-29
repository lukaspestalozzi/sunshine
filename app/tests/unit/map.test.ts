import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  ALPS_OVERVIEW,
  between,
  type Camera,
  cameraShowing,
  distance,
  type Extent,
  metresPerPt,
  offsetOf,
  positionAt,
  zoomShowing,
} from '../../src/core/map';

/** Everything in these tables was worked out by hand from EARTH-4 and Web Mercator, not with the app. */

test('EARTH-4, case ref-57: ground width of the map at Lauterbrunnen', () => {
  const text = readFileSync(new URL('../../../spec/cases/ref-57/case.toml', import.meta.url), 'utf8');
  const value = (name: string) => Number(new RegExp(`^${name} = ([\\d.]+)`, 'm').exec(text)?.[1]);
  const scale = metresPerPt(value('lat'), value('zoom'));
  const within = (actual: number, expected: number, percent: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual((expected * percent) / 100);
  within(scale, value('m_per_pt'), value('m_per_pt_percent'));
  within((scale * value('width_pt')) / 1000, value('width_km'), value('width_km_percent'));
});

describe('positionAt', () => {
  test('a quarter of the world to the east and to the north', () => {
    // At zoom 5 the world is 16384 pt wide. A quarter to the north of the equator is y = π / 2:
    // latitude = atan(sinh(π / 2)) = 66.51326°.
    const position = positionAt({ lat: 0, lon: 0, zoom: 5 }, { x: 4096, y: -4096 });
    expect(position.lon).toBeCloseTo(90, 9);
    expect(position.lat).toBeCloseTo(66.51326, 5);
  });
  test('goes on beyond the 180° meridian', () => {
    expect(positionAt({ lat: 0, lon: 179, zoom: 5 }, { x: 16384 / 180, y: 0 }).lon).toBeCloseTo(-179, 9);
  });
});

describe('offsetOf', () => {
  test('is the way back from positionAt', () => {
    const view = { lat: 46.5776, lon: 8.0053, zoom: 13.4 };
    const offset = offsetOf(positionAt(view, { x: -150, y: 260 }), view);
    expect(offset.x).toBeCloseTo(-150, 6);
    expect(offset.y).toBeCloseTo(260, 6);
  });
  test('takes the short way over the 180° meridian', () => {
    // At zoom 5 the world is 16384 pt wide: 2° are 91.02 pt.
    expect(offsetOf({ lat: 0, lon: -179 }, { lat: 0, lon: 179, zoom: 5 }).x).toBeCloseTo(91.02, 2);
  });
});

describe('cameraShowing', () => {
  const bern = { lat: 46.948, lon: 7.4474 };
  test('shows the position at the place it was asked for', () => {
    const camera = cameraShowing(bern, { x: 120, y: -80 }, 12.3);
    const there = positionAt(camera, { x: 120, y: -80 });
    expect(there.lat).toBeCloseTo(bern.lat, 9);
    expect(there.lon).toBeCloseTo(bern.lon, 9);
    expect(camera.lat).toBeLessThan(bern.lat);
    expect(camera.lon).toBeLessThan(bern.lon);
  });
  test('VIEW-6: keeps the zoom between 5 and 17', () => {
    expect(cameraShowing(bern, { x: 0, y: 0 }, 17.2).zoom).toBe(17);
    expect(cameraShowing(bern, { x: 0, y: 0 }, 4.9).zoom).toBe(5);
  });
  test('EARTH-2: stops at the edge of the world', () => {
    expect(cameraShowing({ lat: 84, lon: 0 }, { x: 0, y: 5000 }, 5).lat).toBe(85.0511287798);
    expect(cameraShowing({ lat: -84, lon: 0 }, { x: 0, y: -5000 }, 5).lat).toBe(-85.0511287798);
  });
});

describe('between', () => {
  const start: Camera = { lat: 46, lon: 8, zoom: 10 };
  test('begins at the start and ends at the target', () => {
    const target: Camera = { lat: 46.5, lon: 8.4, zoom: 11 };
    for (const [progress, camera] of [[0, start], [1, target]] as const) {
      const now = between(start, target, progress);
      expect(now.lat).toBeCloseTo(camera.lat, 9);
      expect(now.lon).toBeCloseTo(camera.lon, 9);
      expect(now.zoom).toBeCloseTo(camera.zoom, 9);
    }
  });
  test('a zoom about a point keeps that point in its place all the way', () => {
    const offset = { x: 90, y: 150 };
    const held = positionAt(start, offset);
    const target = cameraShowing(held, offset, 11);
    for (const progress of [0.2, 0.5, 0.9]) {
      const now = positionAt(between(start, target, progress), offset);
      expect(now.lat).toBeCloseTo(held.lat, 9);
      expect(now.lon).toBeCloseTo(held.lon, 9);
    }
  });
  test('takes the short way over the 180° meridian', () => {
    const now = between({ lat: 0, lon: 179, zoom: 6 }, { lat: 0, lon: -179, zoom: 6 }, 0.25);
    expect(now.lon).toBeCloseTo(179.5, 9);
  });
});

test('VIEW-9: the Alps overview', () => {
  expect(ALPS_OVERVIEW).toEqual({ lat: 46.8182, lon: 8.2275, zoom: 10 });
});

describe('EARTH-6: distance', () => {
  test.each<[string, [number, number], [number, number], number]>([
    ['nowhere', [46.6863, 7.8632], [46.6863, 7.8632], 0],
    ['a degree on the equator', [0, 7], [0, 8], 111_194.93],
    ['a degree to the north', [46, 7], [47, 7], 111_194.93],
    ['over the 180° meridian', [0, 179.5], [0, -179.5], 111_194.93],
    ['to the other side of the earth', [0, 0], [0, 180], 20_015_086.8],
  ])('%s', (_, [lat, lon], [toLat, toLon], metres) => {
    expect(distance({ lat, lon }, { lat: toLat, lon: toLon })).toBeCloseTo(metres, 1);
  });
});

describe('FIND-7: the zoom that shows an extent', () => {
  const PHONE = { width: 411, height: 891, crosshair: { x: 205.5, y: 365.31 } };
  const LAPTOP = { width: 1280, height: 800, crosshair: { x: 640, y: 320 } };
  const LAUTERBRUNNEN: [Extent, number, number] = [[7.8063083, 46.6293943, 8.0070611, 46.4772577], 46.5939043, 7.9078016];
  const GENEVE: [Extent, number, number] = [[6.1102325, 46.2318859, 6.1758454, 46.1777742], 46.2017559, 6.1466014];
  const OESCHINENSEE: [Extent, number, number] = [[7.7137337, 46.5028526, 7.7371377, 46.4940417], 46.4984951, 7.7268429];

  test.each([
    ['Lauterbrunnen on a phone', ...LAUTERBRUNNEN, PHONE, 10.47],
    ['Lauterbrunnen on a laptop', ...LAUTERBRUNNEN, LAPTOP, 10.96],
    ['Genève on a phone', ...GENEVE, PHONE, 11.95],
    ['Genève on a laptop', ...GENEVE, LAPTOP, 12.34],
    ['Oeschinensee on a phone', ...OESCHINENSEE, PHONE, 13.42],
  ] as const)('%s', (_, extent, lat, lon, view, zoom) => {
    expect(zoomShowing(extent, { lat, lon }, view)).toBeCloseTo(zoom, 1);
    // Each edge of the extent is in the view then, and one of them at its edge.
    const camera = { lat, lon, zoom: zoomShowing(extent, { lat, lon }, view) };
    const { crosshair, width, height } = view;
    const [west, north, east, south] = extent;
    const [topLeft, bottomRight] = [
      positionAt(camera, { x: -crosshair.x, y: -crosshair.y }),
      positionAt(camera, { x: width - crosshair.x, y: height - crosshair.y }),
    ];
    const room = [west - topLeft.lon, topLeft.lat - north, bottomRight.lon - east, south - bottomRight.lat];
    expect(Math.min(...room)).toBeCloseTo(0, 9);
  });

  test('over the 180° meridian', () => {
    const view = { width: 512, height: 512, crosshair: { x: 256, y: 256 } };
    expect(zoomShowing([170, 1, -170, -1], { lat: 0, lon: 180 }, view)).toBeCloseTo(Math.log2(18), 9);
  });

  test('a single point fits at every zoom', () => {
    expect(zoomShowing([8, 46, 8, 46], { lat: 46, lon: 8 }, PHONE)).toBe(Number.POSITIVE_INFINITY);
  });
});
