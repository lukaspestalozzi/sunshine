import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  cmapCodePoints,
  type Face,
  fontCodePoints,
  fontTable,
  missingCharacters,
  parseUnicodeRange,
  rangeCovers,
} from './fonts.ts';
import { WEB } from './vocabulary.ts';

const FILES = path.join(WEB, 'node_modules');
const read = (file: string): Uint8Array => new Uint8Array(readFileSync(path.join(FILES, file)));
const NEXT = '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next';
const MONO = '@fontsource-variable/atkinson-hyperlegible-mono/files/atkinson-hyperlegible-mono';
const NOTO = '@fontsource/noto-sans/files/noto-sans-latin-400-normal';

test('the cmap of the bundled Atkinson Hyperlegible Next has ° and no ′ (D9 gap 1)', () => {
  for (const file of [`${NEXT}-latin-wght-normal.woff2`, `${NEXT}-latin-ext-wght-normal.woff2`]) {
    const codes = fontCodePoints(read(file));
    assert.equal(codes.has(0x2032), false, file);
    assert.equal(codes.has(0x2033), false, file);
  }
  const latin = fontCodePoints(read(`${NEXT}-latin-wght-normal.woff2`));
  for (const ch of 'Sunshine 10:09–14:51 … · © | % & × °') assert.ok(latin.has(ch.codePointAt(0)!), ch);
});

test('the cmap of the Mono cut holds the digits, and Noto Sans the two marks', () => {
  const mono = fontCodePoints(read(`${MONO}-latin-wght-normal.woff2`));
  for (const ch of 'Timings 0123456789.5 ms %') assert.ok(mono.has(ch.codePointAt(0)!), ch);
  for (const file of [`${NOTO}.woff2`, `${NOTO}.woff`]) {
    const noto = fontCodePoints(read(file));
    assert.ok(noto.has(0x2032) && noto.has(0x2033), file);
  }
});

test('WOFF and WOFF2 give the same cmap', () => {
  assert.deepEqual(fontTable(read(`${NOTO}.woff2`), 'cmap'), fontTable(read(`${NOTO}.woff`), 'cmap'));
  assert.equal(fontTable(read(`${NOTO}.woff2`), 'Zzzz'), null);
});

/** An sfnt with only a cmap of format 4 or 12 that maps each character to a glyph of its own. */
function sfnt(text: string, format: 4 | 12): Uint8Array {
  const codes = [...new Set([...text].map((ch) => ch.codePointAt(0)!))].sort((a, b) => a - b);
  let sub: DataView;
  if (format === 4) {
    const segments = [...codes, 0xffff];
    const n = segments.length;
    sub = new DataView(new ArrayBuffer(16 + n * 8));
    sub.setUint16(0, 4);
    sub.setUint16(2, sub.byteLength);
    sub.setUint16(6, n * 2);
    segments.forEach((c, s) => {
      sub.setUint16(14 + s * 2, c);
      sub.setUint16(16 + n * 2 + s * 2, c);
      sub.setUint16(16 + n * 4 + s * 2, c === 0xffff ? 1 : (s + 1 - c) & 0xffff);
    });
  } else {
    sub = new DataView(new ArrayBuffer(16 + codes.length * 12));
    sub.setUint16(0, 12);
    sub.setUint32(4, sub.byteLength);
    sub.setUint32(12, codes.length);
    codes.forEach((c, g) => {
      sub.setUint32(16 + g * 12, c);
      sub.setUint32(20 + g * 12, c);
      sub.setUint32(24 + g * 12, g + 1);
    });
  }
  const cmap = 12 + sub.byteLength;
  const file = new DataView(new ArrayBuffer(28 + cmap));
  file.setUint32(0, 0x00010000);
  file.setUint16(4, 1);
  for (const [k, ch] of [...'cmap'].entries()) file.setUint8(12 + k, ch.charCodeAt(0));
  file.setUint32(20, 28);
  file.setUint32(24, cmap);
  file.setUint16(30, 1);
  file.setUint16(32, 3);
  file.setUint16(34, format === 4 ? 1 : 10);
  file.setUint32(36, 12);
  new Uint8Array(file.buffer).set(new Uint8Array(sub.buffer), 40);
  return new Uint8Array(file.buffer);
}

test('an sfnt is read with cmaps of format 4 and 12', () => {
  assert.deepEqual(
    [...fontCodePoints(sfnt('AB°', 4))].sort((a, b) => a - b),
    [0x41, 0x42, 0xb0],
  );
  assert.deepEqual(
    [...fontCodePoints(sfnt('A😀', 12))].sort((a, b) => a - b),
    [0x41, 0x1f600],
  );
  assert.throws(() => fontCodePoints(new TextEncoder().encode('<!doctype html><html></html>')), /no font/);
});

test('a cmap that maps a character to glyph 0 does not hold it', () => {
  const file = sfnt('AB', 4);
  const cmap = fontTable(file, 'cmap')!;
  const view = new DataView(cmap.buffer, cmap.byteOffset, cmap.byteLength);
  // The delta of the segment of `B` (the second): glyph 0.
  const n = view.getUint16(12 + 6) / 2;
  view.setUint16(12 + 16 + n * 4 + 2, (0 - 0x42) & 0xffff);
  assert.deepEqual([...cmapCodePoints(cmap)], [0x41]);
});

test('unicode-range is read as CSS writes it', () => {
  const ranges = parseUnicodeRange('U+0000-00FF, U+0131, U+20??, u+2212');
  assert.ok(rangeCovers(ranges, 0xb0));
  assert.ok(rangeCovers(ranges, 0x2032));
  assert.ok(rangeCovers(ranges, 0x2212));
  assert.equal(rangeCovers(ranges, 0x2100), false);
  assert.ok(rangeCovers(parseUnicodeRange(''), 0x1f600));
  assert.throws(() => parseUnicodeRange('U+ZZ'), /no unicode-range/);
});

test('a character counts where a face whose range covers it maps it', () => {
  const faces: Face[] = [
    { source: 'a', unicodeRange: '', codePoints: new Set([0x41, 0x42]) },
    { source: 'b', unicodeRange: 'U+2032', codePoints: new Set([0x2032, 0x43]) },
    { source: 'c', unicodeRange: '', codePoints: null },
  ];
  assert.deepEqual(missingCharacters(faces, 'AB′'), []);
  assert.deepEqual(missingCharacters(faces, 'ABCC″'), ['C', '″']);
});
