import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import { parseCoordinates } from './coords-parse.ts';
import type { LatLon } from './types.ts';

function near(text: string, expected: LatLon, tolerance = 1e-9): void {
  const p = parseCoordinates(text);
  assert.ok(p !== null, `${JSON.stringify(text)} is recognised as coordinates`);
  assert.ok(Math.abs(p.lat - expected.lat) <= tolerance, `${text}: lat ${p.lat}, expected ${expected.lat}`);
  assert.ok(Math.abs(p.lon - expected.lon) <= tolerance, `${text}: lon ${p.lon}, expected ${expected.lon}`);
}

function name(text: string): void {
  assert.equal(parseCoordinates(text), null, `${JSON.stringify(text)} is searched as a name`);
}

const INTERLAKEN_DMS = { lat: 46 + 41 / 60 + 10.7 / 3600, lon: 7 + 51 / 60 + 47.5 / 3600 };

test('FIND-6: decimal degrees with signs, latitude first', () => {
  near('-33.9249, 18.4241', { lat: -33.9249, lon: 18.4241 });
  near('7.8632, 46.6863', { lat: 7.8632, lon: 46.6863 });
  near('46.6863 7.8632', { lat: 46.6863, lon: 7.8632 });
  near('46.6863,7.8632', { lat: 46.6863, lon: 7.8632 });
  near('+46.6863, -7.8632', { lat: 46.6863, lon: -7.8632 });
  near('−33.9249, 18.4241', { lat: -33.9249, lon: 18.4241 });
  near('  46.6863 ,  7.8632  ', { lat: 46.6863, lon: 7.8632 });
  near('46, 8', { lat: 46, lon: 8 });
});

test('FIND-6: decimal degrees with hemisphere letters, in either order', () => {
  near('40.7128 N, 74.0060 W', { lat: 40.7128, lon: -74.006 });
  near('7.8632 E, 46.6863 N', { lat: 46.6863, lon: 7.8632 });
  near('33.9249 S 18.4241 E', { lat: -33.9249, lon: 18.4241 });
  near('N 46.6863, E 7.8632', { lat: 46.6863, lon: 7.8632 });
  near('46.6863n 7.8632e', { lat: 46.6863, lon: 7.8632 });
});

test('FIND-6: the Decimal text of EARTH-5, with its degree signs, is recognised', () => {
  near('46.6863° N, 7.8632° E', { lat: 46.6863, lon: 7.8632 });
  near('-33.9249°, 18.4241°', { lat: -33.9249, lon: 18.4241 });
});

test('FIND-6: decimal degrees need letters on both values or on none, one of each axis, and no sign with a letter', () => {
  name('46.6863 N, 7.8632');
  name('46.6863 N, 7.8632 N');
  name('46.6863 E, 7.8632 W');
  name('-46.6863 N, 7.8632 E');
  name('N 46.6863 N, 7.8632 E');
});

test('FIND-6: degrees, minutes and seconds with typographic, ASCII and curly marks (ref-78)', () => {
  near('46°41′10.7″ N, 7°51′47.5″ E', INTERLAKEN_DMS);
  near('46°41\'10.7" N 7°51\'47.5" E', INTERLAKEN_DMS);
  near('46°41’10.7” N, 7°51’47.5” E', INTERLAKEN_DMS);
  near('46° 41′ 10.7″ N, 7° 51′ 47.5″ E', INTERLAKEN_DMS);
  near('N 46°41′10.7″, E 7°51′47.5″', INTERLAKEN_DMS);
  near('7°51′47.5″ E, 46°41′10.7″ N', INTERLAKEN_DMS);
  near('46°41′10.7″ N, 7°51′47.5″ E', { lat: 46.686306, lon: 7.863194 }, 0.00001);
});

test('FIND-6: degrees, minutes and seconds of the southern and western hemispheres', () => {
  near('33°30′00.0″ S, 70°30′00.0″ W', { lat: -33.5, lon: -70.5 });
});

test('FIND-6: degrees and decimal minutes', () => {
  near('46°41.5′ N, 7°51.25′ E', { lat: 46 + 41.5 / 60, lon: 7 + 51.25 / 60 });
});

test('FIND-6: degrees, minutes and seconds need hemisphere letters and whole degrees', () => {
  name('46°41′10.7″, 7°51′47.5″');
  name('-46°41′10.7″, 7°51′47.5″ E');
  name('46.5°41′10.7″ N, 7°51′47.5″ E');
  name('46°41.5′10.7″ N, 7°51′47.5″ E');
});

test('FIND-6: minutes or seconds of 60 or more are searched as names', () => {
  name('46°60′00.0″ N, 7°51′47.5″ E');
  name('46°41′60.0″ N, 7°51′47.5″ E');
  name('46°41′10.7″ N, 7°75′47.5″ E');
  near('46°59′59.9″ N, 7°51′47.5″ E', { lat: 46 + 59 / 60 + 59.9 / 3600, lon: INTERLAKEN_DMS.lon });
});

test("FIND-6: a latitude beyond the map's limit is searched as a name; the limit itself is not", () => {
  name('85.06, 8.0');
  name('-85.06, 8.0');
  name('85.06 N, 8.0 E');
  near('85.05, 8.0', { lat: 85.05, lon: 8 });
  near('85.0511287798, 8.0', { lat: 85.0511287798, lon: 8 });
  name('85.0511287799, 8.0');
  name('91, 8');
});

test('FIND-6: a longitude beyond ±180° is searched as a name; ±180° is not', () => {
  name('46.7, 180.5');
  name('46.7, -180.5');
  name('46.7 N, 180.5 W');
  near('46.7, 180.0', { lat: 46.7, lon: 180 });
  near('46.7, -180', { lat: 46.7, lon: -180 });
});

test('FIND-6 with EARTH-5: Swiss LV95 with separators and in either order (ref-74, ref-75, ref-79)', () => {
  near("2'700'000, 1'100'000", { lat: 46.04413, lon: 8.7305 }, 0.00002);
  near('2700000 1100000', { lat: 46.04413, lon: 8.7305 }, 0.00002);
  near('1170652 2632479', { lat: 46.6863, lon: 7.8632 }, 0.00002);
  near('2’632’479 1’170’652', { lat: 46.6863, lon: 7.8632 }, 0.00002);
  near("2'632'479, 1'170'652", { lat: 46.6863, lon: 7.8632 }, 0.00002);
  near("1'170'652,2'632'479", { lat: 46.6863, lon: 7.8632 }, 0.00002);
});

test('FIND-6: Swiss LV95 outside its area of use is searched as a name', () => {
  name("2'700'000, 1'400'000");
  name('2700000 1400000');
  // The south-west corner of the grid lies south of 45.81° N and west of 5.95° E.
  name('2480000 1070000');
});

test('FIND-6: a text that is no LV95 pair: two eastings, partial groups, other digit counts', () => {
  name('2632479 2700000');
  name('1170652 1100000');
  name("2'632479, 1'170'652");
  name('263247 117065');
  name('26324790 11706520');
});

test('FIND-6: other texts are searched as names', () => {
  for (const text of [
    '',
    '   ',
    'eiger',
    '46',
    '46.6863',
    'Route 66',
    '46.6863, 7.8632, 1',
    '1 2 3',
    '46,6863, 7,8632',
  ])
    name(text);
});

test('FIND-6: every decimal pair within the limits written with 4 decimals is read back', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: -850511, max: 850511 }),
      fc.integer({ min: -1800000, max: 1800000 }),
      (latE4, lonE4) => {
        const lat = latE4 / 10000;
        const lon = lonE4 / 10000;
        const p = parseCoordinates(`${lat.toFixed(4)}, ${lon.toFixed(4)}`);
        assert.ok(p !== null);
        assert.equal(p.lat, Number(lat.toFixed(4)));
        assert.equal(p.lon, Number(lon.toFixed(4)));
      },
    ),
  );
});

test('FIND-6: every degrees-minutes-seconds text of EARTH-5 within the limits is read back', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 84 }),
      fc.integer({ min: 0, max: 179 }),
      fc.integer({ min: 0, max: 59 }),
      fc.integer({ min: 0, max: 599 }),
      fc.constantFrom('N', 'S'),
      fc.constantFrom('E', 'W'),
      (latD, lonD, m, s10, ns, ew) => {
        const s = (s10 / 10).toFixed(1).padStart(4, '0');
        const mm = String(m).padStart(2, '0');
        const p = parseCoordinates(`${latD}°${mm}′${s}″ ${ns}, ${lonD}°${mm}′${s}″ ${ew}`);
        assert.ok(p !== null);
        const value = (d: number): number => d + m / 60 + s10 / 36000;
        assert.ok(Math.abs(p.lat - (ns === 'S' ? -1 : 1) * value(latD)) < 1e-9);
        assert.ok(Math.abs(p.lon - (ew === 'W' ? -1 : 1) * value(lonD)) < 1e-9);
      },
    ),
  );
});
