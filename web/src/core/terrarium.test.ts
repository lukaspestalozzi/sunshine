import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import { decodeTerrarium, TILE_PX, terrariumHeight } from './terrarium.ts';

/** A tile of one colour, with single pixels set: [column, row, r, g, b]. */
function tile(
  fill: readonly [number, number, number],
  pixels: readonly (readonly [number, number, number, number, number])[] = [],
  alpha = 255,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(TILE_PX * TILE_PX * 4);
  for (let p = 0; p < rgba.length; p += 4) {
    rgba[p] = fill[0];
    rgba[p + 1] = fill[1];
    rgba[p + 2] = fill[2];
    rgba[p + 3] = alpha;
  }
  for (const [column, row, r, g, b] of pixels) {
    const p = (row * TILE_PX + column) * 4;
    rgba[p] = r;
    rgba[p + 1] = g;
    rgba[p + 2] = b;
  }
  return rgba;
}

test('TERR-1: height = R * 256 + G + B / 256 - 32768 m', () => {
  assert.equal(TILE_PX, 512);
  assert.equal(terrariumHeight(0x80, 0x00, 0x00), 0);
  assert.equal(terrariumHeight(0x82, 0x38, 0x00), 568);
  assert.equal(terrariumHeight(0x7f, 0xff, 0x80), -0.5);
  assert.equal(terrariumHeight(0, 0, 0), -32768);
  assert.equal(terrariumHeight(255, 255, 255), 32767 + 255 / 256);
  // each channel by itself: 256 m, 1 m, 1/256 m
  assert.equal(terrariumHeight(0x81, 0, 0) - terrariumHeight(0x80, 0, 0), 256);
  assert.equal(terrariumHeight(0x80, 1, 0) - terrariumHeight(0x80, 0, 0), 1);
  assert.equal(terrariumHeight(0x80, 0, 1) - terrariumHeight(0x80, 0, 0), 1 / 256);
});

test('a tile is decoded row by row from the top left, each height exactly', () => {
  const heights = decodeTerrarium(
    tile(
      [0x80, 0x00, 0x00],
      [
        [0, 0, 0x82, 0x38, 0x00],
        [1, 0, 0x7f, 0xff, 0x80],
        [0, 1, 0x80, 0x00, 0x01],
        [511, 511, 0x90, 0x01, 0xff],
      ],
    ),
    512,
    512,
  );
  assert.ok(heights instanceof Float32Array);
  assert.equal(heights.length, 512 * 512);
  assert.equal(heights[0], 568);
  assert.equal(heights[1], -0.5);
  assert.equal(heights[2], 0);
  assert.equal(heights[512], 1 / 256);
  assert.equal(heights[511 * 512 + 511], 0x90 * 256 + 1 + 255 / 256 - 32768);
});

test('alpha is not read, and both kinds of byte array are taken', () => {
  const opaque = decodeTerrarium(tile([0x82, 0x38, 0x00]), 512, 512);
  const clear = decodeTerrarium(tile([0x82, 0x38, 0x00], [], 0), 512, 512);
  const half = decodeTerrarium(new Uint8Array(tile([0x82, 0x38, 0x00], [], 128)), 512, 512);
  assert.deepEqual(clear, opaque);
  assert.deepEqual(half, opaque);
  assert.equal(opaque[12345], 568);
});

test('a Float32Array holds every height that TERR-1 accepts exactly', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      (r, g, b) => {
        const h = terrariumHeight(r, g, b);
        assert.equal(Math.fround(h), h);
      },
    ),
  );
});

test('a tile of another size is unreadable', () => {
  assert.throws(() => decodeTerrarium(new Uint8Array(256 * 256 * 4), 256, 256), /512 x 512 px.*256 x 256 px/);
  assert.throws(() => decodeTerrarium(new Uint8Array(512 * 256 * 4), 512, 256), /512 x 256 px/);
  assert.throws(() => decodeTerrarium(new Uint8Array(1024 * 1024 * 4), 1024, 1024), /1024 x 1024 px/);
  // the stated size is right, the bytes are not
  assert.throws(() => decodeTerrarium(new Uint8Array(512 * 512 * 3), 512, 512), /bytes of RGBA/);
});

test('TERR-1: a tile with a height below -1000 m or above 15383.5 m is unavailable; the limits themselves are heights', () => {
  // -1000 m is #7C1800, 15383.5 m is #BC1780
  assert.equal(terrariumHeight(0x7c, 0x18, 0x00), -1000);
  assert.equal(terrariumHeight(0xbc, 0x17, 0x80), 15383.5);
  const lowest = decodeTerrarium(tile([0x80, 0, 0], [[7, 3, 0x7c, 0x18, 0x00]]), 512, 512);
  assert.equal(lowest[3 * 512 + 7], -1000);
  const highest = decodeTerrarium(tile([0x80, 0, 0], [[7, 3, 0xbc, 0x17, 0x80]]), 512, 512);
  assert.equal(highest[3 * 512 + 7], 15383.5);
  // one step of 1/256 m beyond each limit, in one pixel only
  assert.throws(
    () => decodeTerrarium(tile([0x80, 0, 0], [[7, 3, 0x7c, 0x17, 0xff]]), 512, 512),
    /-1000\.00390625 m at column 7, row 3/,
  );
  assert.throws(
    () => decodeTerrarium(tile([0x80, 0, 0], [[511, 511, 0xbc, 0x17, 0x81]]), 512, 512),
    /15383\.50390625 m at column 511, row 511/,
  );
  // a tile of zeros, as a decoder that failed silently would leave it
  assert.throws(() => decodeTerrarium(new Uint8Array(512 * 512 * 4), 512, 512), /-32768 m at column 0, row 0/);
});
