// LOOK-2 and D9 gap 1: the faces of `fonts.css` name files of the bundled packages, and each character
// that the app writes is drawn by a face of its family that has a glyph for it. The files' character maps
// are read here directly: WOFF2 (Brotli) to the `cmap` table, formats 4 and 12.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { brotliDecompressSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const CSS = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8');

interface Face {
  readonly family: string;
  readonly file: string;
  readonly ranges: readonly (readonly [number, number])[];
  readonly css: string;
}

function faces(): Face[] {
  const out: Face[] = [];
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, block] of body.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const text = block as string;
    const family = /font-family:\s*"([^"]+)"/.exec(text)?.[1];
    const url = /src:\s*url\("([^"]+)"\)/.exec(text)?.[1];
    const range = /unicode-range:\s*([^;]+);/.exec(text)?.[1];
    assert.ok(family && url && range, `a face of fonts.css lacks its family, src or range:\n${text}`);
    const ranges = range.split(',').map((part): [number, number] => {
      const [from, to] = part.trim().replace(/^U\+/i, '').split('-');
      const a = Number.parseInt(from as string, 16);
      return [a, to === undefined ? a : Number.parseInt(to, 16)];
    });
    out.push({ family, file: require.resolve(url), ranges, css: text });
  }
  return out;
}

function base128(bytes: Uint8Array, at: { i: number }): number {
  let value = 0;
  for (let k = 0; k < 5; k++) {
    const b = bytes[at.i++] as number;
    value = value * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) return value;
  }
  throw new Error('a UIntBase128 longer than 5 bytes');
}

const KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca'];

/** The `cmap` table of a WOFF2 file. */
function cmapOf(file: string): DataView {
  const bytes = new Uint8Array(readFileSync(file));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0), 0x774f4632, `${file} is no WOFF2 file`);
  const numTables = view.getUint16(12);
  const compressed = view.getUint32(20);
  const at = { i: 48 };
  let offset = 0;
  let cmap: { offset: number; length: number } | null = null;
  for (let t = 0; t < numTables; t++) {
    const flags = bytes[at.i++] as number;
    const index = flags & 0x3f;
    let tag: string;
    if (index === 63) {
      tag = String.fromCharCode(...bytes.subarray(at.i, at.i + 4));
      at.i += 4;
    } else tag = KNOWN_TAGS[index] ?? `#${index}`;
    const version = flags >> 6;
    const original = base128(bytes, at);
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    const length = transformed ? base128(bytes, at) : original;
    if (tag === 'cmap') cmap = { offset, length };
    offset += length;
  }
  assert.ok(cmap, `${file} has no cmap table`);
  const data = brotliDecompressSync(bytes.subarray(at.i, at.i + compressed));
  return new DataView(data.buffer, data.byteOffset + cmap.offset, cmap.length);
}

/** The code points that a `cmap` maps to a glyph other than 0. */
function mapped(cmap: DataView): (cp: number) => boolean {
  const count = cmap.getUint16(2);
  let format4: number | null = null;
  let format12: number | null = null;
  for (let k = 0; k < count; k++) {
    const platform = cmap.getUint16(4 + k * 8);
    const encoding = cmap.getUint16(6 + k * 8);
    const offset = cmap.getUint32(8 + k * 8);
    const format = cmap.getUint16(offset);
    if (format === 12 && (platform === 3 || platform === 0)) format12 = offset;
    if (format === 4 && ((platform === 3 && encoding === 1) || platform === 0)) format4 = offset;
  }
  if (format12 !== null) {
    const o = format12;
    const groups = cmap.getUint32(o + 12);
    return (cp) => {
      for (let g = 0; g < groups; g++) {
        const start = cmap.getUint32(o + 16 + g * 12);
        const end = cmap.getUint32(o + 20 + g * 12);
        const glyph = cmap.getUint32(o + 24 + g * 12);
        if (cp >= start && cp <= end) return glyph + (cp - start) !== 0;
      }
      return false;
    };
  }
  assert.ok(format4 !== null, 'the cmap has no Unicode subtable of format 4 or 12');
  const o = format4;
  const segments = cmap.getUint16(o + 6) / 2;
  const ends = o + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  return (cp) => {
    if (cp > 0xffff) return false;
    for (let s = 0; s < segments; s++) {
      if (cp > cmap.getUint16(ends + s * 2)) continue;
      const start = cmap.getUint16(starts + s * 2);
      if (cp < start) return false;
      const delta = cmap.getUint16(deltas + s * 2);
      const rangeOffset = cmap.getUint16(rangeOffsets + s * 2);
      if (rangeOffset === 0) return ((cp + delta) & 0xffff) !== 0;
      const at = rangeOffsets + s * 2 + rangeOffset + (cp - start) * 2;
      const glyph = cmap.getUint16(at);
      return glyph !== 0 && ((glyph + delta) & 0xffff) !== 0;
    }
    return false;
  };
}

const has = new Map<string, (cp: number) => boolean>();
function hasGlyph(face: Face, cp: number): boolean {
  let fn = has.get(face.file);
  if (fn === undefined) {
    fn = mapped(cmapOf(face.file));
    has.set(face.file, fn);
  }
  return fn(cp);
}

/** The face that draws a character: the last declared face whose range holds it and whose file has a glyph
 *  for it (CSS Fonts 4: faces of the same descriptors are tried in the reverse order of their rules). */
function drawingFace(family: string, cp: number): Face | null {
  const candidates = faces()
    .filter((face) => face.family === family && face.ranges.some(([a, b]) => cp >= a && cp <= b))
    .reverse();
  return candidates.find((face) => hasGlyph(face, cp)) ?? null;
}

function missing(family: string, text: string): string[] {
  return [...new Set(text)].filter((ch) => drawingFace(family, ch.codePointAt(0) as number) === null);
}

test('the faces name the two families of LOOK-2 and files of the bundled packages', () => {
  const families = new Set(faces().map((face) => face.family));
  assert.deepEqual([...families].sort(), ['Atkinson Hyperlegible Mono', 'Atkinson Hyperlegible Next']);
  for (const face of faces()) {
    assert.match(face.file, /node_modules[\\/]@fontsource(-variable)?[\\/]/);
    assert.match(face.css, /font-display:\s*swap/);
  }
  assert.doesNotMatch(CSS, /font-display:\s*block/);
  assert.doesNotMatch(CSS, /url\("?https?:/);
});

test('the texts of step 232 have a glyph of their own family (LOOK-2)', () => {
  assert.deepEqual(
    missing(
      'Atkinson Hyperlegible Next',
      'Sunshine 10:09–14:51, 15:11–15:52 … Offline · © OpenStreetMap | 60 % Sun & shade 2 × 3 km (CC-BY-SA) UTC+5:30',
    ),
    [],
  );
  assert.deepEqual(missing('Atkinson Hyperlegible Mono', 'Timings 0123456789.5 ms %'), []);
});

test('the marks of coordinates are drawn by the Noto Sans face (EARTH-5, D9 gap 1)', () => {
  assert.deepEqual(missing('Atkinson Hyperlegible Next', "46°49′05.5″ N, 8°13′39.0″ E 2'632'479, 1'170'652"), []);
  for (const mark of ['′', '″']) {
    const face = drawingFace('Atkinson Hyperlegible Next', mark.codePointAt(0) as number);
    assert.match(face?.file ?? '', /noto-sans-latin-400-normal\.woff2$/);
  }
  // The reading of D9 gap 1 holds: Atkinson Hyperlegible Next itself has neither mark.
  const atkinson = faces().filter((face) => /atkinson-hyperlegible-next/.test(face.file));
  for (const face of atkinson) {
    assert.equal(hasGlyph(face, 0x2032), false);
    assert.equal(hasGlyph(face, 0x2033), false);
  }
});

test('the texts of the app, accented place names among them, have a glyph', () => {
  const texts = [
    'Sunrise 08:14 Sunset 16:42 Civil dawn Civil dusk Day length 8 h 28 min Altitude 568 m Azimuth 180° Elevation −1.2°',
    'Sun Shade Night Unknown … Now Details Got it Settings Search places or coordinates No places found',
    'Mürren Kleine Scheidegg Zürich Genève Łódź Brașov Čakovec 2 659 m · 1.2 km ’ “ ” —',
  ];
  for (const text of texts) assert.deepEqual(missing('Atkinson Hyperlegible Next', text), [], text);
});
