/** The request to Photon (SRCH-8, PRIV-2) and the reading of its answer (SRCH-11). */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { normalizeText, parsePhotonAnswer, photonUrl, roundedCrosshair } from '../../../src/core/search';

const url = (text: string, lat: number, lon: number) => photonUrl(normalizeText(text), roundedCrosshair(lat, lon));

describe('the request (SRCH-8)', () => {
  it('follows the examples', () => {
    expect(url(' Eiger  ', 46.6863, 7.8632)).toBe('https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10');
    expect(url('Blüemlisalp  Hütte', 46.6863, 7.8632)).toBe(
      'https://photon.komoot.io/api/?q=bl%C3%BCemlisalp%20h%C3%BCtte&lat=46.7&lon=7.9&limit=10',
    );
    expect(url('eiger', -32.68, -70.62)).toBe('https://photon.komoot.io/api/?q=eiger&lat=-32.7&lon=-70.6&limit=10');
  });

  it('encodes an ampersand and rounds half up, with no minus for zero', () => {
    expect(url('A & B', 46.65, 7.85)).toBe('https://photon.komoot.io/api/?q=a%20%26%20b&lat=46.7&lon=7.9&limit=10');
    expect(url('x', -0.04, -0.05)).toContain('&lat=0.0&lon=0.0&');
    expect(url('x', -0.06, 0.05)).toContain('&lat=-0.1&lon=0.1&');
  });

  it('never sends more than one decimal of the crosshair (PRIV-2)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -85, max: 85, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (lat, lon) => {
          const u = new URL(url('eiger', lat, lon));
          expect([...u.searchParams.keys()]).toEqual(['q', 'lat', 'lon', 'limit']);
          expect(u.searchParams.get('lat')).toMatch(/^-?\d+\.\d$/);
          expect(u.searchParams.get('lon')).toMatch(/^-?\d+\.\d$/);
          expect(Math.abs(Number(u.searchParams.get('lat')) - lat)).toBeLessThanOrEqual(0.05 + 1e-9);
        },
      ),
    );
  });
});

const feature = (properties: Record<string, unknown>, lon = 8.0054694, lat = 46.5776321) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: { osm_type: 'N', osm_id: 31664302, ...properties },
});
const answer = (...features: unknown[]) => JSON.stringify({ type: 'FeatureCollection', features });

describe('the answer (SRCH-11)', () => {
  it('reads every field it uses, in Photon order', () => {
    const places = parsePhotonAnswer(
      answer(
        feature({
          name: 'Eiger',
          osm_key: 'natural',
          osm_value: 'peak',
          type: 'other',
          city: 'Grindelwald',
          county: 'Interlaken-Oberhasli',
          state: 'Bern/Berne',
          countrycode: 'CH',
          extent: [7.9, 46.6, 8.1, 46.5],
        }),
        feature({ osm_type: 'W', osm_id: 1003, street: 'Höheweg', housenumber: '37' }, 7.85, 46.68),
      ),
    );
    expect(places).toEqual([
      {
        key: 'N31664302',
        name: 'Eiger',
        osmKey: 'natural',
        osmValue: 'peak',
        type: 'other',
        city: 'Grindelwald',
        county: 'Interlaken-Oberhasli',
        state: 'Bern/Berne',
        countrycode: 'CH',
        lat: 46.5776321,
        lon: 8.0054694,
        extent: [7.9, 46.6, 8.1, 46.5],
      },
      { key: 'W1003', street: 'Höheweg', housenumber: '37', lat: 46.68, lon: 7.85 },
    ]);
  });

  it('counts empty and blank values as missing', () => {
    const [place] =
      parsePhotonAnswer(answer(feature({ name: 'Eiger', city: '', state: '  ', countrycode: 'CH' }))) ?? [];
    expect(place).toEqual({ key: 'N31664302', name: 'Eiger', countrycode: 'CH', lat: 46.5776321, lon: 8.0054694 });
  });

  it('leaves out results without a name and a street, or beyond the latitude limit', () => {
    const places = parsePhotonAnswer(
      answer(
        feature({ housenumber: '3' }),
        feature({ name: ' ', street: '' }),
        feature({ osm_id: 2, name: 'North' }, 10, 85.06),
        feature({ osm_id: 3, name: 'Edge' }, 10, 85.05),
      ),
    );
    expect(places?.map((p) => p.key)).toEqual(['N3']);
  });

  it('is null for a body that is not Photon GeoJSON, and empty for no results', () => {
    expect(parsePhotonAnswer('<html>')).toBeNull();
    expect(parsePhotonAnswer('{"type":"FeatureCollection"}')).toBeNull();
    expect(parsePhotonAnswer('null')).toBeNull();
    expect(parsePhotonAnswer(answer())).toEqual([]);
  });
});
