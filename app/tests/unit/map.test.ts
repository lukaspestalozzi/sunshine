import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ALPS_OVERVIEW, between, type Camera, cameraShowing, metresPerPt, positionAt } from '../../src/core/map';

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
