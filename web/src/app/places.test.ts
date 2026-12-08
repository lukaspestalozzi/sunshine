import { describe, expect, it } from 'vitest';
import { answerEntries, chosenZoom, matches, normalize, placeOf, requestUrl, words, type PhotonFeature } from './places';

const f = (name: string, key: string, value: string, city: string, lat: number, lon: number, id: number, type = 'other'): PhotonFeature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: { name, osm_type: 'N', osm_id: id, osm_key: key, osm_value: value, type, city, state: 'Bern/Berne', countrycode: 'CH' },
});

describe('SRCH-17 example', () => {
  it('merges, limits and sorts the entries of `eig`', () => {
    const feats = [
      f('Eiger', 'natural', 'peak', 'Grindelwald', 46.5776321, 8.0054694, 1),
      f('Eigergletscher', 'railway', 'station', 'Grindelwald', 46.574801, 7.9748643, 2),
      f('Eigergletscher', 'natural', 'glacier', 'Lauterbrunnen', 46.5684555, 7.9882042, 3),
      f('Eigerstrasse', 'highway', 'residential', 'Unterseen', 46.6837746, 7.8439329, 4, 'street'),
      f('Eigerstrasse', 'highway', 'service', 'Unterseen', 46.6837633, 7.8441848, 5, 'street'),
      f('Eiget', 'place', 'locality', 'Sigriswil', 46.7095691, 7.7293438, 6),
      f('Eigergletscher', 'place', 'locality', 'Grindelwald', 46.5759874, 7.9755618, 7),
      f('Eiger Mushroom', 'natural', 'cliff', 'Lauterbrunnen', 46.5781448, 7.9935324, 8),
      f('Eiger Nordwand', 'place', 'locality', 'Grindelwald', 46.5798674, 8.0036078, 9),
      f('Eigen', 'place', 'locality', 'Spiez', 46.6720798, 7.6960974, 10),
    ];
    const e = answerEntries(feats.map((x) => placeOf(x)!), 46.6863, 7.8632);
    expect(e.map((x) => [x.title, x.line, x.distance])).toEqual([
      ['Eigerstrasse', 'street · Unterseen, Bern/Berne, CH', '1.5 km'],
      ['Eiget', 'locality · Sigriswil, Bern/Berne, CH', '11 km'],
      ['Eigen', 'locality · Spiez, Bern/Berne, CH', '13 km'],
      ['Eigergletscher', 'station · Grindelwald, Bern/Berne, CH', '15 km'],
      ['Eiger Mushroom', 'cliff · Lauterbrunnen, Bern/Berne, CH', '16 km'],
      ['Eiger Nordwand', 'locality · Grindelwald, Bern/Berne, CH', '16 km'],
      ['Eigergletscher', 'glacier · Lauterbrunnen, Bern/Berne, CH', '16 km'],
      ['Eiger', 'peak · Grindelwald, Bern/Berne, CH', '16 km'],
    ]);
  });
});

describe('SRCH-8 and SRCH-18', () => {
  it('builds the request', () => {
    expect(requestUrl(normalize(' Eiger  '), 46.6863, 7.8632)).toBe('https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10');
    expect(requestUrl(normalize('Blüemlisalp  Hütte'), 46.6863, 7.8632)).toContain('q=bl%C3%BCemlisalp%20h%C3%BCtte');
    expect(requestUrl('x', -32.65, -70.65)).toContain('lat=-32.6&lon=-70.6');
  });
  it('matches words at their starts, ignoring case and accents', () => {
    const p = placeOf(f('Blüemlisalphütte', 'tourism', 'alpine_hut', 'Kandersteg', 46.5, 7.7, 11))!;
    expect(matches(p, words('blue'))).toBe(true);
    expect(matches(p, words('hutte'))).toBe(false);
    expect(p.line).toBe('alpine hut · Kandersteg, Bern/Berne, CH');
  });
});

describe('SRCH-28 examples', () => {
  it('fits an area', () => {
    expect(chosenZoom({ lat: 46, lon: 8, extent: [7.5, 46.5, 8.5, 45.5] }, 12, 400, 800)).toBeCloseTo(8.14, 2);
    expect(chosenZoom({ lat: -17, lon: 179.5, extent: [179, -16.5, -179, -17.5] }, 12, 400, 800)).toBeCloseTo(5, 2);
    expect(chosenZoom({ lat: 46, lon: 8, extent: null }, 12, 400, 800)).toBe(13);
  });
});
