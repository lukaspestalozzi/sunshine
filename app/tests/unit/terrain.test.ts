import { expect, test } from 'vitest';
import { MAX_LATITUDE } from '../../src/core/map';
import { heightAt, heightOfColour, heightsOf, type Spot, spotAt } from '../../src/core/terrain';

const spotOnMap = (lat: number, lon: number) => spotAt({ lat, lon }, 12) as Spot;

const tile = (red: number, green: number, blue: number, side = 512) => {
  const rgba = new Uint8ClampedArray(4 * side * side);
  for (let at = 0; at < rgba.length; at += 4) rgba.set([red, green, blue, 255], at);
  return rgba;
};

test('TERR-1: a tile keeps every height exactly', () => {
  const rgba = tile(0x82, 0x38, 0);
  rgba.set([0x7f, 0xff, 0x80, 255], 4 * (512 * 3 + 7));
  rgba.set([0xa1, 0x23, 0x45, 255], 4 * (512 * 512 - 1));
  const heights = heightsOf(rgba, 512, 512);
  expect(heights?.[0]).toBe(568);
  expect(heights?.[512 * 3 + 7]).toBe(-0.5);
  expect(heights?.[512 * 512 - 1]).toBe(0xa123 - 32768 + 0x45 / 256);
});

test('TERR-1: a tile of another size is none', () => {
  expect(heightsOf(tile(0x80, 0, 0, 256), 256, 256)).toBeNull();
  expect(heightsOf(tile(0x80, 0, 0, 512).subarray(0, 4 * 512 * 256), 512, 256)).toBeNull();
});

test('TERR-1: one height outside the range makes the whole tile unavailable', () => {
  const withPixel = (...colour: [number, number, number]) => {
    const rgba = tile(0x80, 0, 0);
    rgba.set(colour, 4 * 1000);
    return heightsOf(rgba, 512, 512) !== null;
  };
  // -1000 m and 15 383.5 m are the last heights that count.
  expect(heightOfColour(0x7c, 0x18, 0)).toBe(-1000);
  expect(withPixel(0x7c, 0x18, 0)).toBe(true);
  expect(withPixel(0x7c, 0x17, 0xff)).toBe(false);
  expect(heightOfColour(0xbc, 0x17, 0x80)).toBe(15383.5);
  expect(withPixel(0xbc, 0x17, 0x80)).toBe(true);
  expect(withPixel(0xbc, 0x17, 0x81)).toBe(false);
});

test('TERR-1: across the 180° meridian the last column meets the first', () => {
  const spot = spotOnMap(46.6863, -180);
  expect(spot.tiles).toEqual([
    { z: 12, x: 4095, y: 1445 },
    { z: 12, x: 0, y: 1445 },
  ]);
  expect(heightAt(spot, ({ x }) => new Float32Array(512 * 512).fill(x === 0 ? 300 : 100))).toBe(200);
});

test('EARTH-2: at the limit the first and the last row count, and past it nothing', () => {
  const north = spotOnMap(MAX_LATITUDE, 7.8632);
  expect(new Set(north.corners.map(({ tile: { y }, row }) => `${y}/${row}`))).toEqual(new Set(['0/0']));
  const south = spotOnMap(-MAX_LATITUDE, 7.8632);
  expect(new Set(south.corners.map(({ tile: { y }, row }) => `${y}/${row}`))).toEqual(new Set(['4095/511']));
  expect(spotAt({ lat: 85.06, lon: 0 }, 12)).toBeNull();
});
