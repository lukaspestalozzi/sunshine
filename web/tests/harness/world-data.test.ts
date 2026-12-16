// Tests of what the world makes without a browser: the seed, the init script, the default answers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import decode, { init as initDecoder } from '@jsquash/webp/decode.js';
import { DEFAULT_STATES, initScript } from './page/index.ts';
import { DEFAULT_START, DEFAULT_ZONE, makeSeed } from './seed.ts';
import { NO_PLACES, whitePng } from './servers.ts';
import { terrariumColour, uniformTile } from './terrain.ts';

test('a seed carries S at the load and the defaults of 4.1', () => {
  assert.deepEqual(makeSeed({ start: 1766314800000 }), {
    version: 1,
    start: 1766314800000,
    mode: 'app',
    horizons: [],
    sun: null,
    recordOverlayColours: false,
  });
  assert.equal(makeSeed({ start: 1, mode: 'works', recordOverlayColours: true }).mode, 'works');
  assert.throws(() => makeSeed({ start: Number.NaN }), /needs the instant/);
  assert.deepEqual(DEFAULT_START, { date: { y: 2025, m: 12, d: 21 }, time: { h: 12, min: 0, s: 0, offsetMin: null } });
  assert.equal(DEFAULT_ZONE, 'Europe/Zurich');
});

test('the init script is one script that installs every stand-in and then the seed', () => {
  const script = initScript('https://sunshine.test', { world: DEFAULT_STATES, seed: makeSeed({ start: 1 }) });
  // It parses as a script.
  new Function(script);
  for (const name of Object.keys(DEFAULT_STATES)) assert.ok(script.includes(`read.world["${name}"]`), name);
  assert.ok(script.indexOf('window.__sunshineHarness = read.seed') > script.lastIndexOf('read.world['));
  assert.ok(script.includes('"https://sunshine.test"'));
});

test('the default map tile is an opaque white PNG of 256 x 256 px', () => {
  const png = whitePng();
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(png.readUInt32BE(16), 256);
  assert.equal(png.readUInt32BE(20), 256);
  assert.deepEqual([...png.subarray(24, 26)], [8, 2], '8 bits per channel, RGB without alpha');
  const length = png.readUInt32BE(33);
  assert.equal(png.subarray(37, 41).toString('latin1'), 'IDAT');
  const pixels = inflateSync(png.subarray(41, 41 + length));
  assert.equal(pixels.length, 256 * (1 + 256 * 3));
  for (let row = 0; row < 256; row++) {
    const at = row * (1 + 256 * 3);
    assert.equal(pixels[at], 0);
    assert.ok(pixels.subarray(at + 1, at + 1 + 256 * 3).every((byte) => byte === 0xff));
  }
  assert.equal(whitePng(), png, 'made once');
});

test('a search is answered with no places by default', () => {
  assert.equal(NO_PLACES.status, 200);
  assert.equal(NO_PLACES.headers['Cache-Control'], 'max-age=3600');
  assert.deepEqual(JSON.parse(NO_PLACES.body as string), { type: 'FeatureCollection', features: [] });
});

test('the default plain is one lossless tile of 512 x 512 px that holds its height in every pixel', async () => {
  // The decoder of the same library, as the app uses it; in Node it is given its WebAssembly file.
  const folder = path.dirname(createRequire(import.meta.url).resolve('@jsquash/webp/decode.js'));
  const wasm = new WebAssembly.Module(readFileSync(path.join(folder, 'codec', 'dec', 'webp_dec.wasm')));
  await (initDecoder as unknown as (module: WebAssembly.Module) => Promise<unknown>)(wasm);
  for (const height of [500, 0, -12.5, 4478.25]) {
    const tile = await uniformTile(height);
    const image = await decode(new Uint8Array(tile).buffer as ArrayBuffer);
    assert.equal(image.width, 512);
    assert.equal(image.height, 512);
    const { r, g, b } = terrariumColour(height);
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i] !== r || image.data[i + 1] !== g || image.data[i + 2] !== b || image.data[i + 3] !== 255) {
        assert.fail(`pixel ${i / 4} of the tile of ${height} m is ${image.data.slice(i, i + 4).join(',')}`);
      }
    }
    // Terrarium: height = (R * 256 + G + B / 256) - 32768.
    assert.equal(r * 256 + g + b / 256 - 32768, height);
    assert.equal(await uniformTile(height), tile, 'encoded once per height');
  }
});
