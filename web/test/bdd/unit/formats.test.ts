/** Zones (support/zone.ts), PNG (support/png.ts), fonts (support/fonts.ts), the request checks
 *  (support/requests.ts) and the terrain of the simulated elevation tiles (support/terrain.ts). */
import { describe, expect, test } from 'vitest';
import { cmapLookup, firstUrl, unicodeRange } from '../support/fonts';
import { decodePng, encodePng, padPng, solidImage } from '../support/png';
import { carries, coordinatePatterns, formRegExp, ofKind, searchQueryOf, tileKeyOf } from '../support/requests';
import { heightFunction, terrarium } from '../support/terrain';
import { instantsOf, uniqueInstantOf, wallOf } from '../support/zone';
import type { LoggedRequest } from '../../../src/e2e/test-api';

describe('zones', () => {
  test('a wall-clock time names 0, 1 or 2 instants', () => {
    expect(instantsOf({ y: 2025, m: 12, d: 21, h: 12, min: 0, s: 0 }, 'Europe/Zurich')).toEqual([
      Date.UTC(2025, 11, 21, 11),
    ]);
    expect(instantsOf({ y: 2025, m: 3, d: 30, h: 2, min: 30, s: 0 }, 'Europe/Zurich')).toEqual([]);
    expect(instantsOf({ y: 2025, m: 10, d: 26, h: 2, min: 30, s: 0 }, 'Europe/Zurich')).toHaveLength(2);
    expect(() => uniqueInstantOf({ y: 2025, m: 10, d: 26, h: 2, min: 30, s: 0 }, 'Europe/Zurich', '02:30')).toThrow();
    expect(wallOf(Date.UTC(2025, 5, 21, 10), 'Europe/Zurich')).toMatchObject({ h: 12, min: 0 });
  });
});

describe('PNG', () => {
  test('encodes and decodes losslessly, padding included', () => {
    const img = solidImage(3, 2, [10, 20, 30]);
    img.data[4] = 200;
    const png = padPng(encodePng(img, { version: '2' }), 1000);
    expect(png.length).toBeGreaterThanOrEqual(1000);
    const back = decodePng(png);
    expect([back.width, back.height]).toEqual([3, 2]);
    expect([...back.data.slice(0, 8)]).toEqual([10, 20, 30, 255, 200, 20, 30, 255]);
  });
});

/** A `cmap` table with one Unicode subtable. */
function cmapWith(sub: number[]): Uint8Array {
  const head = [0, 0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 12];
  return Uint8Array.from([...head, ...sub]);
}
const u16 = (v: number): number[] => [(v >> 8) & 255, v & 255];
const u32 = (v: number): number[] => [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];

describe('fonts (step 232)', () => {
  test('format 4: a segment with a delta, and the end segment', () => {
    // Segments: 0x41–0x43 → glyphs 1–3 (delta −0x40), and 0xFFFF.
    const segX2 = 4;
    const sub = [
      ...u16(4),
      ...u16(16 + 4 * segX2),
      ...u16(0),
      ...u16(segX2),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u16(0x43),
      ...u16(0xffff),
      ...u16(0),
      ...u16(0x41),
      ...u16(0xffff),
      ...u16(0x10000 - 0x40),
      ...u16(1),
      ...u16(0),
      ...u16(0),
    ];
    const look = cmapLookup(cmapWith(sub));
    expect([look(0x41), look(0x43), look(0x44), look(0x40)]).toEqual([1, 3, 0, 0]);
  });
  test('format 12: groups beyond the BMP', () => {
    const sub = [...u16(12), ...u16(0), ...u32(28), ...u32(0), ...u32(1), ...u32(0x1f600), ...u32(0x1f602), ...u32(7)];
    const look = cmapLookup(cmapWith(sub));
    expect([look(0x1f600), look(0x1f602), look(0x1f603)]).toEqual([7, 9, 0]);
  });
  test('unicode-range and src', () => {
    const r = unicodeRange('U+0000-00FF, U+0131, U+4??');
    expect([r(0x41), r(0x131), r(0x4ff), r(0x500)]).toEqual([true, true, true, false]);
    expect(unicodeRange('')(0x10ffff)).toBe(true);
    expect(firstUrl('url("/fonts/a.woff2") format("woff2"), url(a.woff)')).toBe('/fonts/a.woff2');
    expect(firstUrl('local("Arial")')).toBeNull();
  });
});

const req = (over: Partial<LoggedRequest>): LoggedRequest => ({
  seq: 1,
  launch: 1,
  sentAt: 0,
  host: 'tile.opentopomap.org',
  url: 'https://tile.opentopomap.org/12/2140/1447.png',
  method: 'GET',
  body: null,
  appHeaders: {},
  init: {},
  wire: { headers: { referer: 'http://127.0.0.1:47000/' }, preflight: false },
  inProgressAtSend: 1,
  end: null,
  ...over,
});

describe('request checks', () => {
  test('tile keys and search texts', () => {
    expect(tileKeyOf('https://tiles.mapterhorn.com/12/2140/1447.webp')).toBe('12/2140/1447');
    expect(searchQueryOf('https://photon.komoot.io/api/?q=Kleine%20Scheidegg&limit=5')).toBe('Kleine Scheidegg');
  });
  test('request kinds', () => {
    expect(ofKind({ tiles: 'map', zooms: [12] }, req({}))).toBe(true);
    expect(ofKind({ tiles: 'map', zooms: [13] }, req({}))).toBe(false);
    expect(ofKind({ tile: 'dem', key: '12/2140/1447' }, req({}))).toBe(false);
  });
  test("step 165's forms", () => {
    const re = formRegExp('https://tile.opentopomap.org/<z>/<x>/<y>.png');
    expect(re.test('https://tile.opentopomap.org/12/2140/1447.png')).toBe(true);
    expect(re.test('https://tile.opentopomap.org/12/2140/1447.png?x=1')).toBe(false);
    expect(re.test('https://tile.opentopomap.org/12/a/b/1447.png')).toBe(false);
  });
  test('headers by name without case, values exactly', () => {
    expect(carries(req({}), 'Referer')).toBe(true);
    expect(carries(req({}), 'Referer: http://127.0.0.1:47000/')).toBe(true);
    expect(carries(req({}), 'Referer: http://127.0.0.1:47000')).toBe(false);
    expect(carries(req({}), 'Origin')).toBe(false);
  });
  test('coordinates with 2 or more decimals, cut or rounded', () => {
    const lat = coordinatePatterns(46.6863);
    expect(lat.some((r) => r.test('lat=46.68'))).toBe(true);
    expect(lat.some((r) => r.test('lat=46.69'))).toBe(true);
    expect(lat.some((r) => r.test('lat=46.6863'))).toBe(true);
    expect(lat.some((r) => r.test('lat=46.7'))).toBe(false);
    expect(lat.some((r) => r.test('146.68'))).toBe(false);
    expect(coordinatePatterns(-7.8632).some((r) => r.test('lon=−7.86'))).toBe(true);
  });
});

describe('terrain of the simulated tiles', () => {
  test('Terrarium heights round to 1/256 m', () => {
    const [r, g, b] = terrarium(1234.5);
    expect(r * 256 + g + b / 256 - 32768).toBeCloseTo(1234.5, 5);
  });
  test('a plain everywhere', () => {
    expect(heightFunction({ plain: 500 })({ lat: 46, lon: 7 })).toBe(500);
  });
});
