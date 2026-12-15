import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { defect } from './params.ts';
import {
  type Answer,
  addressAsSent,
  changedValidator,
  decodeWebp,
  defectAnswer,
  notModified,
  padImage,
  placesAnswer,
  solidPng,
  whitePng,
} from './servers.ts';
import { DEFAULT_PLAIN_M, TILE_PX, uniformTile } from './terrain.ts';

const ELEVATION = {
  server: 'tiles.mapterhorn.com',
  tile: { tiles: 'elevation', key: { z: 12, x: 2137, y: 1445 } },
  url: 'https://tiles.mapterhorn.com/12/2137/1445.webp',
} as const;
const MAP = {
  server: 'tile.opentopomap.org',
  tile: { tiles: 'map', key: { z: 12, x: 2137, y: 1445 } },
  url: 'https://tile.opentopomap.org/12/2137/1445.png',
} as const;
const SEARCH = { server: 'photon.komoot.io', tile: null, url: 'https://photon.komoot.io/api/?q=eig' } as const;

const terrainTile = async (): Promise<Answer> => ({
  status: 200,
  headers: { 'Content-Type': 'image/webp' },
  body: await uniformTile(DEFAULT_PLAIN_M),
});
const height = (data: Uint8ClampedArray, at: number): number =>
  (data[at] as number) * 256 + (data[at + 1] as number) + (data[at + 2] as number) / 256 - 32768;

/** The size and the pixels of a PNG of 8-bit RGB without filters, as `solidPng` writes it. */
function readPng(png: Buffer): { width: number; height: number; rgb: Buffer } {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let at = 8;
  let width = 0;
  let h = 0;
  const idat: Buffer[] = [];
  for (;;) {
    const length = png.readUInt32BE(at);
    const type = png.subarray(at + 4, at + 8).toString('latin1');
    const data = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
    }
    if (type === 'IDAT') idat.push(data);
    at += 12 + length;
    if (type === 'IEND') break;
  }
  assert.equal(at, png.length, 'nothing after IEND');
  return { width, height: h, rgb: inflateSync(Buffer.concat(idat)) };
}

test('a solid PNG has its size, its colour and its own top-left pixel', () => {
  const png = readPng(solidPng(3, 2, [10, 20, 30], [1, 2, 3]));
  assert.equal(png.width, 3);
  assert.equal(png.height, 2);
  assert.deepEqual([...png.rgb], [0, 1, 2, 3, 10, 20, 30, 10, 20, 30, 0, 10, 20, 30, 10, 20, 30, 10, 20, 30]);
  assert.deepEqual(readPng(whitePng()).width, 256);
});

test('step 17: a PNG and a WebP are padded to exactly a size and stay valid', async () => {
  const png = padImage(whitePng(), 64 * 1024);
  assert.equal(png.length, 64 * 1024);
  const read = readPng(png);
  assert.equal(read.width, 256);
  assert.ok(read.rgb.every((byte, i) => (i % 769 === 0 ? byte === 0 : byte === 255)));
  const webp = padImage(await uniformTile(DEFAULT_PLAIN_M), 32 * 1024);
  assert.equal(webp.length, 32 * 1024);
  assert.equal(webp.readUInt32LE(4), webp.length - 8, 'the RIFF size covers the padding');
  const image = await decodeWebp(webp);
  assert.equal(image.width, TILE_PX);
  assert.equal(height(image.data, 0), DEFAULT_PLAIN_M);
  assert.throws(() => padImage(whitePng(), 100), /cannot be padded/);
  assert.throws(() => padImage(Buffer.from('text'), 1024), /only a PNG or a WebP/);
});

test('step 18: places as Photon GeoJSON, in the rows order, with empty, blank and left-out fields', () => {
  const answer = placesAnswer([
    ['osm', 'lat', 'lon', 'key', 'value', 'name', 'city', 'street', 'extent'],
    ['N31664302', '46.57763', '8.00547', 'natural', 'peak', 'Eiger', '', '<empty>', '7.9, 46.6, 8.1, 46.5'],
    ['W12', '-41.3', '-72.3', '', '', '<blank>', 'Osorno', '', ''],
  ]);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers['Cache-Control'], 'max-age=3600');
  const json = JSON.parse(answer.body as string);
  assert.equal(json.type, 'FeatureCollection');
  assert.deepEqual(json.features[0], {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [8.00547, 46.57763] },
    properties: {
      osm_type: 'N',
      osm_id: 31664302,
      osm_key: 'natural',
      osm_value: 'peak',
      name: 'Eiger',
      street: '',
      extent: [7.9, 46.6, 8.1, 46.5],
    },
  });
  assert.deepEqual(json.features[1].properties, { osm_type: 'W', osm_id: 12, name: '  ', city: 'Osorno' });
  assert.deepEqual(JSON.parse(placesAnswer([['osm', 'lat', 'lon']]).body as string).features, []);
  assert.throws(() => placesAnswer([['osm', 'lat']]), /needs the column lon/);
  assert.throws(() => placesAnswer([['osm', 'lat', 'lon', 'colour']]), /no column colour/);
  assert.throws(
    () =>
      placesAnswer([
        ['osm', 'lat', 'lon'],
        ['31664302', '1', '2'],
      ]),
    /no OpenStreetMap id/,
  );
});

test('step 15: an unreadable body keeps the content type and is no JSON and no image', async () => {
  for (const [request, base, type] of [
    [SEARCH, { status: 200, headers: { 'Content-Type': 'application/json' }, body: '' }, 'application/json'],
    [MAP, { status: 200, headers: { 'Content-Type': 'image/png' }, body: whitePng() }, 'image/png'],
    [ELEVATION, await terrainTile(), 'image/webp'],
  ] as const) {
    const answer = await defectAnswer(request, base, defect('an unreadable body'));
    assert.equal(answer.status, 200);
    assert.equal(answer.headers['Content-Type'], type);
    assert.throws(() => JSON.parse(answer.body as string));
  }
});

test('step 15: an undecodable file is no WebP, or a PNG that breaks off', async () => {
  const elevation = await defectAnswer(ELEVATION, await terrainTile(), defect('an undecodable file'));
  assert.equal(elevation.headers['Content-Type'], 'image/webp');
  await assert.rejects(decodeWebp(elevation.body as Buffer));
  const map = await defectAnswer(
    MAP,
    { status: 200, headers: { 'Content-Type': 'image/png' }, body: whitePng() },
    defect('an undecodable file'),
  );
  assert.ok((map.body as Buffer).length < whitePng().length);
  assert.throws(() => readPng(map.body as Buffer));
});

test('step 15: an image of another size, and a pixel of a height', async () => {
  const small = await defectAnswer(ELEVATION, await terrainTile(), defect('an image of 256 × 256 px'));
  const image = await decodeWebp(small.body as Buffer);
  assert.deepEqual([image.width, image.height], [256, 256]);
  assert.equal(height(image.data, 0), DEFAULT_PLAIN_M);
  const map = await defectAnswer(
    MAP,
    { status: 200, headers: {}, body: whitePng() },
    defect('an image of 512 × 512 px'),
  );
  assert.equal(readPng(map.body as Buffer).width, 512);
  for (const metres of [-1001, 15384, -1000, 15383.5]) {
    const tile = await defectAnswer(ELEVATION, await terrainTile(), defect(`a pixel of ${metres} m`));
    const read = await decodeWebp(tile.body as Buffer);
    assert.equal(height(read.data, 0), metres);
    assert.equal(height(read.data, 4), DEFAULT_PLAIN_M, 'the rest stays');
    assert.equal(read.width, TILE_PX);
  }
  await assert.rejects(defectAnswer(MAP, { status: 200, headers: {}, body: whitePng() }, defect('a pixel of 3 m')));
  await assert.rejects(
    defectAnswer(ELEVATION, { status: 404, headers: {}, body: '' }, defect('a pixel of 3 m')),
    /no tile .* HTTP 404/,
  );
});

test('step 19: each change gives the validators new values', () => {
  const first = { n: 1, at: Date.UTC(2025, 11, 21, 11, 0, 0, 500) };
  assert.equal(changedValidator('etag', '"v1"', first), '"v1-changed-1"');
  assert.equal(changedValidator('etag', 'W/"v1"', { ...first, n: 2 }), 'W/"v1-changed-2"');
  assert.equal(
    changedValidator('last-modified', 'Sat, 13 Dec 2025 10:00:00 GMT', first),
    'Sun, 21 Dec 2025 11:00:00 GMT',
  );
  // A Last-Modified that is not before the change moves on by a second per change.
  assert.equal(
    changedValidator('last-modified', 'Mon, 22 Dec 2025 10:00:00 GMT', first),
    'Mon, 22 Dec 2025 10:00:01 GMT',
  );
});

test('4.2: If-None-Match equal to the ETag, or If-Modified-Since not before Last-Modified, is not modified', () => {
  const answer: Answer = {
    status: 200,
    headers: { ETag: '"v1"', 'Last-Modified': 'Sat, 13 Dec 2025 10:00:00 GMT' },
    body: '',
  };
  assert.equal(notModified({ 'if-none-match': '"v1"' }, answer), true);
  assert.equal(notModified({ 'if-none-match': '"v2"' }, answer), false);
  assert.equal(notModified({ 'if-modified-since': 'Sat, 13 Dec 2025 10:00:00 GMT' }, answer), true);
  assert.equal(notModified({ 'if-modified-since': 'Sat, 13 Dec 2025 09:59:59 GMT' }, answer), false);
  assert.equal(notModified({}, answer), false);
  assert.equal(notModified(null, answer), false);
  assert.equal(notModified({ 'if-none-match': '"v1"' }, { status: 200, headers: {}, body: '' }), false);
});

test('4.2: the address as sent percent-encodes what the page left as it was, and only that', () => {
  assert.equal(
    addressAsSent("https://photon.komoot.io/api/?q=2'700'000%2C%201'400'000&lat=46.8&lon=8.2&limit=10"),
    'https://photon.komoot.io/api/?q=2%27700%27000%2C%201%27400%27000&lat=46.8&lon=8.2&limit=10',
  );
  const sent = 'https://photon.komoot.io/api/?q=l%27aiguille&lat=0.0&lon=0.0&limit=10';
  assert.equal(addressAsSent(sent), sent);
  assert.equal(
    addressAsSent('https://tile.opentopomap.org/12/2138/1447.png'),
    'https://tile.opentopomap.org/12/2138/1447.png',
  );
  assert.equal(addressAsSent('not an address'), 'not an address');
});
