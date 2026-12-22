// The PNG reader of S2, on small images in every form that simctl and sips write.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { readPng } from '../s2/png.mjs';

const paeth = (a, b, c) => [a, b, c].map((v) => [Math.abs(a + b - c - v), v]).reduce((best, one) => (one[0] < best[0] ? one : best))[1];

/** A PNG of `rows` of pixels (arrays of channels), row y with the filter `filters[y % …]`. */
function write(rows, { depth = 8, filters = [0], interlace = 0 } = {}) {
  const channels = rows[0][0].length;
  const size = (channels * depth) / 8;
  const plain = rows.map((row) => Buffer.from(row.flat().flatMap((value) => (depth === 16 ? [value >> 8, value & 255] : [value]))));
  const lines = plain.map((line, y) => {
    const filter = filters[y % filters.length];
    const coded = line.map((value, x) => {
      const left = x >= size ? line[x - size] : 0;
      const up = y > 0 ? plain[y - 1][x] : 0;
      const corner = x >= size && y > 0 ? plain[y - 1][x - size] : 0;
      return value - [0, left, up, Math.floor((left + up) / 2), paeth(left, up, corner)][filter];
    });
    return Buffer.concat([Buffer.from([filter]), coded]);
  });
  const chunk = (type, body) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(rows[0].length, 0);
  header.writeUInt32BE(rows.length, 4);
  header.set([depth, channels === 4 ? 6 : 2, 0, 0, interlace], 8);
  const data = deflateSync(Buffer.concat(lines));
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('sRGB', Buffer.from([0])),
    chunk('IDAT', data.subarray(0, 20)), chunk('IDAT', data.subarray(20)), chunk('IEND', Buffer.alloc(0)),
  ]);
}
const picture = (channels, most) => Array.from({ length: 11 }, (_, y) => Array.from({ length: 7 }, (_, x) =>
  Array.from({ length: channels }, (_, channel) => (channel === 3 ? most : (x * 5471 + y * 3331 + channel * 977 + x * y * 131) % (most + 1)))));

for (const channels of [3, 4]) {
  test(`8 bit, ${channels} channels, every filter`, () => {
    const rows = picture(channels, 255);
    const png = readPng(write(rows, { filters: [0, 1, 2, 3, 4] }));
    assert.deepEqual([png.width, png.height, png.depth], [7, 11, 8]);
    rows.forEach((row, y) => row.forEach((pixel, x) => assert.deepEqual(png.at(x, y), pixel.slice(0, 3))));
  });
}
test('16 bit is read as the nearest value in 8 bit', () => {
  const rows = picture(4, 65535);
  const png = readPng(write(rows, { depth: 16, filters: [4, 3, 1] }));
  rows.forEach((row, y) => row.forEach((pixel, x) => assert.deepEqual(png.at(x, y), pixel.slice(0, 3).map((value) => Math.round((value * 255) / 65535)))));
});
test('what is no such PNG is an error, not a wrong colour', () => {
  assert.throws(() => readPng(Buffer.from('GIF89a and more')), /not a PNG/);
  assert.throws(() => readPng(write(picture(3, 255), { interlace: 1 })), /is not read/);
});
