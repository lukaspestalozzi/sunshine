import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodeTerrarium } from './terrarium.ts';
import { createWebpDecoder } from './webp.ts';

const wasm = readFileSync(fileURLToPath(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm')));
const pinned = (key: string): Buffer =>
  readFileSync(new URL(`../../../spec/testdata/mapterhorn/${key}.webp`, import.meta.url));

// One decoder for the file: the package keeps one started module per realm.
const decoder = await createWebpDecoder(wasm);

test('TERR-1: the pinned tile 12/2137/1445 holds #823800 at column 237, row 454, and every alpha is 255', async () => {
  const image = await decoder.decode(pinned('12/2137/1445'));
  assert.equal(image.width, 512);
  assert.equal(image.height, 512);
  assert.ok(image.rgba instanceof Uint8ClampedArray);
  assert.equal(image.rgba.length, 512 * 512 * 4);
  const p = (454 * 512 + 237) * 4;
  assert.deepEqual([...image.rgba.subarray(p, p + 3)], [0x82, 0x38, 0x00]);
  for (let i = 3; i < image.rgba.length; i += 4) {
    if (image.rgba[i] !== 255) assert.fail(`alpha ${image.rgba[i]} at pixel ${(i - 3) / 4}`);
  }
  // The four pixels that the case ref-42-interlaken copied from this tile, and their height.
  for (const [column, row] of [
    [237, 454],
    [238, 454],
    [237, 455],
    [238, 455],
  ] as const) {
    const q = (row * 512 + column) * 4;
    assert.deepEqual([...image.rgba.subarray(q, q + 3)], [0x82, 0x38, 0x00], `column ${column}, row ${row}`);
  }
  const heights = decodeTerrarium(image.rgba, image.width, image.height);
  assert.equal(heights[454 * 512 + 237], 568);
});

test('the same bytes give the same pixels every time, and a result is not changed by a later decoding', async () => {
  const bytes = pinned('12/2137/1445');
  const first = await decoder.decode(bytes);
  const digest = createHash('sha256').update(first.rgba).digest('hex');
  const other = await decoder.decode(pinned('12/2137/1446'));
  assert.notEqual(createHash('sha256').update(other.rgba).digest('hex'), digest);
  const second = await decoder.decode(bytes);
  assert.notEqual(second.rgba.buffer, first.rgba.buffer);
  assert.equal(createHash('sha256').update(second.rgba).digest('hex'), digest);
  assert.equal(createHash('sha256').update(first.rgba).digest('hex'), digest);
});

test('exactly the bytes of a view are decoded, wherever the view lies in its buffer', async () => {
  const bytes = pinned('12/2137/1445');
  const whole = await decoder.decode(new Uint8Array(bytes));
  // a view that starts later in a larger buffer
  const padded = new Uint8Array(bytes.length + 64);
  padded.set(bytes, 7);
  const view = await decoder.decode(padded.subarray(7, 7 + bytes.length));
  assert.deepEqual(view.rgba, whole.rgba);
  // a view of the tile's first bytes only is not the tile: the rest of the buffer is not read
  await assert.rejects(decoder.decode(bytes.subarray(0, 5000)));
  await assert.rejects(decoder.decode(new Uint8Array(bytes).subarray(0, bytes.length - 1)));
});

test('bytes that are no WebP image do not decode, and the decoder goes on working', async () => {
  await assert.rejects(decoder.decode(new Uint8Array(0)));
  await assert.rejects(decoder.decode(new TextEncoder().encode('<html>503 Service Unavailable</html>')));
  await assert.rejects(decoder.decode(new Uint8Array(4096).fill(0x5a)));
  const image = await decoder.decode(pinned('12/2137/1445'));
  assert.equal(image.width, 512);
});

test('a tile of every DEM zoom of the pinned sets decodes to 512 x 512 px of heights that TERR-1 accepts', async () => {
  for (const key of ['10/533/360', '11/1068/722', '12/2137/1446', '13/4275/2891', '14/8549/5783']) {
    const image = await decoder.decode(pinned(key));
    const heights = decodeTerrarium(image.rgba, image.width, image.height);
    assert.equal(heights.length, 512 * 512, key);
  }
});

test('the module is taken as bytes or compiled, and a wrong one is refused', async () => {
  // Last in this file: each call replaces the realm's started module.
  await assert.rejects(createWebpDecoder(new Uint8Array([0, 1, 2, 3])));
  const compiled = await createWebpDecoder(await WebAssembly.compile(wasm));
  const fromModule = await compiled.decode(pinned('12/2137/1445'));
  const fromBytes = await (await createWebpDecoder(new Uint8Array(wasm))).decode(pinned('12/2137/1445'));
  assert.deepEqual(fromModule.rgba, fromBytes.rgba);
  assert.equal(fromModule.rgba[(454 * 512 + 237) * 4], 0x82);
});
