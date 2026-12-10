/** The entries of the Search page (SRCH-12 to SRCH-17, SRCH-19, SRCH-25) and SRCH-28's zoom. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { recogniseCoordinates } from '../../../src/core/geo';
import type { Entry, Place } from '../../../src/core/search';
import {
  answerEntries,
  chosenZoom,
  coordinatesEntry,
  fitZoom,
  mergeDuplicates,
  savedMatchEntries,
  secondLineOf,
  titleOf,
  typeLabelOf,
} from '../../../src/core/search';

const INTERLAKEN = { lat: 46.6863, lon: 7.8632 };

/** A row of the scenarios' place tables. */
function place(key: string, lat: number, lon: number, fields: Partial<Place> = {}): Place {
  return { key, lat, lon, ...fields };
}

const rows = (entries: readonly Entry[], ...fields: (keyof Entry)[]) => entries.map((e) => fields.map((f) => e[f]));

describe('title, type label and second line (SRCH-12 to SRCH-14)', () => {
  it('titles: the name, else the street and house number, else the street', () => {
    expect(titleOf(place('N1', 0, 0, { name: 'Hotel Eiger', street: 'Eigerweg', housenumber: '3' }))).toBe(
      'Hotel Eiger',
    );
    expect(titleOf(place('N2', 0, 0, { street: 'Eigerplatz', housenumber: '5' }))).toBe('Eigerplatz 5');
    expect(titleOf(place('W3', 0, 0, { street: 'Eigerstrasse' }))).toBe('Eigerstrasse');
  });

  it('type labels follow the first rule that applies', () => {
    const label = (f: Partial<Place>) => typeLabelOf(place('N', 0, 0, f));
    expect(label({ osmKey: 'building', osmValue: 'yes', type: 'house', street: 'Eigerweg', housenumber: '7' })).toBe(
      'address',
    );
    expect(label({ osmKey: 'highway', osmValue: 'residential', type: 'street', name: 'Eigerstrasse' })).toBe('street');
    expect(label({ osmKey: 'highway', osmValue: 'track', type: 'street', street: 'Alpweg' })).toBe('street');
    expect(label({ osmKey: 'highway', osmValue: 'bus_stop', type: 'house', name: 'Interlaken West' })).toBe('bus stop');
    expect(
      label({ osmKey: 'building', osmValue: 'yes', name: 'Hotel Victoria', street: 'Höheweg', housenumber: '41' }),
    ).toBe('building');
    expect(label({ osmKey: 'man_made', osmValue: 'yes', name: 'Aussichtsturm' })).toBe('man made');
    expect(label({ osmKey: 'tourism', osmValue: 'alpine_hut', name: 'Mittellegihütte' })).toBe('alpine hut');
  });

  it('second lines leave out missing parts', () => {
    const line = (f: Partial<Place>) =>
      secondLineOf(place('N', 0, 0, { osmKey: 'natural', osmValue: 'peak', name: 'x', ...f }));
    expect(line({ city: 'Grindelwald', state: 'Bern/Berne', countrycode: 'CH' })).toBe(
      'peak · Grindelwald, Bern/Berne, CH',
    );
    expect(line({ county: 'Interlaken-Oberhasli', state: 'Bern/Berne', countrycode: 'CH' })).toBe(
      'peak · Interlaken-Oberhasli, Bern/Berne, CH',
    );
    expect(
      line({ city: 'Lauterbrunnen', county: 'Interlaken-Oberhasli', state: 'Bern/Berne', countrycode: 'CH' }),
    ).toBe('peak · Lauterbrunnen, Bern/Berne, CH');
    expect(line({ state: 'Bern/Berne' })).toBe('peak · Bern/Berne');
    expect(line({ countrycode: 'CH' })).toBe('peak · CH');
    expect(line({ city: 'Fieschertal' })).toBe('peak · Fieschertal');
    expect(line({})).toBe('peak');
  });
});

const B = { state: 'Bern/Berne', countrycode: 'CH' };
const EIG: Place[] = [
  place('N31664302', 46.5776321, 8.0054694, {
    osmKey: 'natural',
    osmValue: 'peak',
    name: 'Eiger',
    city: 'Grindelwald',
    ...B,
  }),
  place('N1001', 46.574801, 7.9748643, {
    osmKey: 'railway',
    osmValue: 'station',
    name: 'Eigergletscher',
    city: 'Grindelwald',
    ...B,
  }),
  place('W1002', 46.5684555, 7.9882042, {
    osmKey: 'natural',
    osmValue: 'glacier',
    name: 'Eigergletscher',
    city: 'Lauterbrunnen',
    ...B,
  }),
  place('W1003', 46.6837746, 7.8439329, {
    osmKey: 'highway',
    osmValue: 'residential',
    type: 'street',
    name: 'Eigerstrasse',
    city: 'Unterseen',
    ...B,
  }),
  place('W1004', 46.6837633, 7.8441848, {
    osmKey: 'highway',
    osmValue: 'service',
    type: 'street',
    name: 'Eigerstrasse',
    city: 'Unterseen',
    ...B,
  }),
  place('N1005', 46.7095691, 7.7293438, {
    osmKey: 'place',
    osmValue: 'locality',
    name: 'Eiget',
    city: 'Sigriswil',
    ...B,
  }),
  place('N1006', 46.5759874, 7.9755618, {
    osmKey: 'place',
    osmValue: 'locality',
    name: 'Eigergletscher',
    city: 'Grindelwald',
    ...B,
  }),
  place('N1007', 46.5781448, 7.9935324, {
    osmKey: 'natural',
    osmValue: 'cliff',
    name: 'Eiger Mushroom',
    city: 'Lauterbrunnen',
    ...B,
  }),
  place('N1008', 46.5798674, 8.0036078, {
    osmKey: 'place',
    osmValue: 'locality',
    name: 'Eiger Nordwand',
    city: 'Grindelwald',
    ...B,
  }),
  place('N1009', 46.6720798, 7.6960974, { osmKey: 'place', osmValue: 'locality', name: 'Eigen', city: 'Spiez', ...B }),
];

describe('the entries of an answer (SRCH-15 to SRCH-17)', () => {
  it("turns Photon's ten results for eig into eight entries sorted by distance", () => {
    expect(rows(answerEntries(EIG, INTERLAKEN), 'title', 'line', 'distance')).toEqual([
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

  it('writes distances as SRCH-15 says', () => {
    const at = (lat: number) => answerEntries([place('N', lat, 7.8632, { name: 'x' })], INTERLAKEN)[0]?.distance;
    expect(at(46.686336)).toBe('0 m');
    expect(at(46.6878172)).toBe('170 m');
    expect(at(46.6952573)).toBe('1.0 km');
    expect(at(46.7760074)).toBe('10 km');
  });

  it('merges names within 250 m (150 m apart: one; 600 m and 2.4 km apart: two)', () => {
    const see = [
      place('N6101', 46.7148085, 7.8632, { osmKey: 'tourism', osmValue: 'alpine_hut', name: 'Bärenhütte' }),
      place('N6102', 46.7134595, 7.8632, { osmKey: 'amenity', osmValue: 'restaurant', name: 'BARENHUTTE' }),
      place('N6103', 46.7314459, 7.8632, { osmKey: 'place', osmValue: 'locality', name: 'Seeblick' }),
      place('N6104', 46.7368419, 7.8632, { osmKey: 'tourism', osmValue: 'viewpoint', name: 'Seeblick' }),
      place('N6105', 46.6961925, 7.8632, { osmKey: 'amenity', osmValue: 'place_of_worship', name: 'Kapelle' }),
      place('N6106', 46.6746088, 7.8632, { osmKey: 'historic', osmValue: 'wayside_shrine', name: 'Kapelle' }),
    ];
    expect(rows(answerEntries(see, INTERLAKEN), 'title', 'line', 'distance')).toEqual([
      ['Kapelle', 'place of worship', '1.1 km'],
      ['Kapelle', 'wayside shrine', '1.3 km'],
      ['Bärenhütte', 'alpine hut', '3.2 km'],
      ['Seeblick', 'locality', '5.0 km'],
      ['Seeblick', 'viewpoint', '5.6 km'],
    ]);
  });

  it('keeps the first ten after merging in Photon order, then sorts them', () => {
    const lats = [
      46.7963, 46.797649, 46.7863, 46.7763, 46.7663, 46.7563, 46.7463, 46.7363, 46.7263, 46.7163, 46.7063, 46.6963,
    ];
    const names = [
      'Place 1',
      'PLACE 1',
      'Place 3',
      'Place 4',
      'Place 5',
      'Place 6',
      'Place 7',
      'Place 8',
      'Place 9',
      'Place 10',
      'Place 11',
      'Place 12',
    ];
    const places = lats.map((lat, i) =>
      place(`N${7101 + i}`, lat, 7.8632, { osmKey: 'place', osmValue: 'locality', name: names[i] as string }),
    );
    expect(answerEntries(places, INTERLAKEN).map((e) => e.title)).toEqual([
      'Place 11',
      'Place 10',
      'Place 9',
      'Place 8',
      'Place 7',
      'Place 6',
      'Place 5',
      'Place 4',
      'Place 3',
      'Place 1',
    ]);
  });

  it('keeps Photon order at equal distance', () => {
    const huts = [
      place('N7201', 46.7063, 7.8632, { name: 'Zeta Hut' }),
      place('N7202', 46.7063, 7.8632, { name: 'Alpha Hut' }),
      place('N7203', 46.6963, 7.8632, { name: 'Near Hut' }),
      place('N7204', 46.7063, 7.8632, { name: 'Mid Hut' }),
    ];
    expect(answerEntries(huts, INTERLAKEN).map((e) => e.title)).toEqual([
      'Near Hut',
      'Zeta Hut',
      'Alpha Hut',
      'Mid Hut',
    ]);
  });

  it('never keeps two entries of the same name within the radius, and at most ten', () => {
    const arb = fc.array(
      fc.record({
        name: fc.constantFrom('A', 'a', 'Á', 'B'),
        dLat: fc.double({ min: -0.01, max: 0.01, noNaN: true }),
      }),
      { maxLength: 25 },
    );
    fc.assert(
      fc.property(arb, (items) => {
        const places = items.map((it, i) => place(`N${i}`, 46.7 + it.dLat, 7.9, { name: it.name }));
        const kept = mergeDuplicates(answerEntries(places, INTERLAKEN));
        expect(kept.length).toBe(answerEntries(places, INTERLAKEN).length);
        expect(kept.length).toBeLessThanOrEqual(10);
        const sorted = kept.map((e) => e.distanceM);
        expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
      }),
    );
  });
});

describe('the saved matches (SRCH-19)', () => {
  it('are sorted by distance and then merged, the nearest kept', () => {
    const places = [
      place('N9101', 46.7148085, 7.8632, { osmKey: 'tourism', osmValue: 'alpine_hut', name: 'Bärenhütte' }),
      place('N9102', 46.7134595, 7.8632, { osmKey: 'amenity', osmValue: 'restaurant', name: 'BARENHUTTE' }),
      place('N9103', 46.6961925, 7.8632, { osmKey: 'tourism', osmValue: 'alpine_hut', name: 'Bärglihütte' }),
    ];
    expect(rows(savedMatchEntries(places, INTERLAKEN), 'title', 'line')).toEqual([
      ['Bärglihütte', 'alpine hut'],
      ['BARENHUTTE', 'restaurant'],
    ]);
  });

  it('are at most the 10 nearest', () => {
    const places = Array.from({ length: 12 }, (_, i) =>
      place(`N${9201 + i}`, 46.6963 + i * 0.01, 7.8632, { name: `Hütte ${i + 1}` }),
    );
    expect(savedMatchEntries(places.reverse(), INTERLAKEN).map((e) => e.title)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Hütte ${i + 1}`),
    );
  });
});

describe('the coordinates entry (SRCH-25)', () => {
  it('has the typed values as its title, `coordinates` as its line and its distance', () => {
    const lv95 = recogniseCoordinates('1170652 2632479');
    expect(lv95).toBeDefined();
    const entry = coordinatesEntry(lv95!, INTERLAKEN);
    expect([entry.title, entry.line, entry.distance]).toEqual(["2'632'479, 1'170'652", 'coordinates', '0 m']);
    expect(entry.extent).toBeUndefined();
  });
});

describe('the zoom on choosing (SRCH-28)', () => {
  const area = { lat: 46.0, lon: 8.0, extent: [7.5, 46.5, 8.5, 45.5] as const };

  it('fits an area of one degree into a 400 × 800 pt map at zoom 8.14', () => {
    expect(fitZoom(area, area.extent, 400, 800)).toBeCloseTo(8.14, 2);
    expect(chosenZoom(area, 12, 400, 800)).toBeCloseTo(8.14, 2);
  });

  it('keeps the current zoom within 13 to 17 for points and small areas', () => {
    const point = { lat: 46.57763, lon: 8.00547 };
    expect(chosenZoom(point, 12, 400, 800)).toBe(13);
    expect(chosenZoom(point, 15.5, 400, 800)).toBe(15.5);
    expect(chosenZoom(point, 17, 400, 800)).toBe(17);
    const small = { ...point, extent: [8.0, 46.58, 8.01, 46.57] as const };
    expect(chosenZoom(small, 14, 400, 800)).toBe(14);
    expect(chosenZoom(small, 10, 400, 800)).toBe(13);
  });

  it('shows a very large area at zoom 5', () => {
    const continent = { lat: 46, lon: 8, extent: [-30, 70, 60, 30] as const };
    expect(chosenZoom(continent, 12, 400, 800)).toBe(5);
  });

  it('fits an area across the 180° meridian by its own width', () => {
    const fiji = { lat: -17, lon: 179.5, extent: [179, -16.5, -179, -17.5] as const };
    const plain = { lat: -17, lon: 0.5, extent: [0, -16.5, 2, -17.5] as const };
    expect(fitZoom(fiji, fiji.extent, 400, 800)).toBeCloseTo(fitZoom(plain, plain.extent, 400, 800), 6);
  });
});
