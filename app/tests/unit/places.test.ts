import { describe, expect, test } from 'vitest';
import { KnownPlaces, keptPlace, type Place, placesIn, plain, questionFor } from '../../src/state/places';
import { answerOf, answerTo, LAUTERBRUNNEN, result } from '../photon-answers';

const placesFor = (text: string) => placesIn(answerTo(text)) as Place[];
const lines = (places: Place[] | null) => places?.map(({ title, detail }) => `${title} | ${detail}`);

describe('FIND-4, E05-REQ-13, E05-REQ-15: the entries of an answer', () => {
  test('`lau`: name, kind and where it lies, in the order of Photon, and Lauterbrunnen once', () => {
    expect(lines(placesFor('lau'))).toEqual([
      'Lauterbrunnen | village · Bern/Berne, CH',
      'Lauberhorn | peak · Grindelwald, Bern/Berne, CH',
      'Lauteraarhorn | peak · Guttannen, Bern/Berne, CH',
      'Lauteraar Rothörner | peak · Guttannen, Bern/Berne, CH',
      'Lauperswil | village · Bern/Berne, CH',
      'Lauteraargletscher | glacier · Guttannen, Bern/Berne, CH',
      'Laufkraftwerk am Schiffahrtskanal - EW Zentrale | building · Interlaken, Bern/Berne, CH',
      'Lauteraarhütte | alpine hut · Guttannen, Bern/Berne, CH',
    ]);
  });

  test('the lake and the hamlet 1 km from it stay two; the hamlet’s signpost goes, and so does the restaurant of the hotel', () => {
    expect(lines(placesFor('oeschinensee'))).toEqual([
      'Oeschinensee | lake · Kandersteg, Bern/Berne, CH',
      'Oeschinensee | hamlet · Kandersteg, Bern/Berne, CH',
    ]);
    expect(lines(placesFor('berghaus'))).toEqual(['Berghaus Oeschinensee | hotel · Kandersteg, Bern/Berne, CH']);
  });

  test('a street is a street', () => {
    expect(lines(placesFor('genf'))).toEqual(['Genève | city · Genève, CH', 'Genfergasse | street · Bern, Bern/Berne, CH']);
  });

  test.each([
    ['a house number', { street: 'Höheweg', housenumber: '35', city: 'Interlaken' }, 'Höheweg 35 | address · Interlaken'],
    ['a street without a name', { street: 'Höheweg', city: 'Interlaken' }, 'Höheweg | street · Interlaken'],
    ['nothing but a name', { name: 'Somewhere' }, 'Somewhere | bus stop'],
    ['`yes`', { name: 'Hall', osm_key: 'public_transport', osm_value: 'yes' }, 'Hall | public transport'],
  ])('%s', (_, properties, line) => {
    const one = { osm_type: 'N', osm_id: 1, osm_key: 'highway', osm_value: 'bus_stop', type: 'house', ...properties };
    expect(lines(placesIn(answerOf([result(8, 46, one)])))).toEqual([line]);
  });

  test.each([
    ['without a name or a street', result(8, 46, { housenumber: '3', city: 'Bern' })],
    ['beyond the map', result(8, 89, { name: 'North' })],
    ['without a position', { type: 'Feature', properties: { name: 'Nowhere' }, geometry: { type: 'Point' } }],
    ['that is none', null],
  ])('a result %s is left out', (_, one) => {
    expect(lines(placesIn(answerOf([one, LAUTERBRUNNEN])))).toEqual(['Lauterbrunnen | village · Bern/Berne, CH']);
  });

  test('an answer without places is an answer', () => {
    expect(placesIn(answerOf([]))).toEqual([]);
  });

  test.each(['', '<html>', '[]', 'null', '{"message":"no"}'])('NETW-6: %j is none', (text) => {
    expect(placesIn(text)).toBeNull();
  });

  test('at most 10', () => {
    const many = Array.from({ length: 12 }, (_, i) => result(8, 46, { osm_type: 'N', osm_id: i, name: `Place ${i}` }));
    expect(placesIn(answerOf(many))?.map(({ id }) => id)).toEqual(Array.from({ length: 10 }, (_, i) => `N${i}`));
  });
});

describe('NETW-7, E05-REQ-34: what Photon is asked', () => {
  test.each([
    [' Lauter  BRUNNEN ', 46.58, 7.964, 'q=lauter%20brunnen&lat=46.6&lon=8.0&limit=10&lang=default'],
    ['Zürich & Umgebung?', 46.65, -0.04, 'q=z%C3%BCrich%20%26%20umgebung%3F&lat=46.7&lon=0.0&limit=10&lang=default'],
    ['x', -46.65, 179.96, 'q=x&lat=-46.6&lon=180.0&limit=10&lang=default'],
  ])('%j at %f, %f', (text, lat, lon, question) => {
    expect(questionFor(text, { lat, lon })).toBe(question);
  });

  test('a text without spaces at its ends and with single ones', () => {
    expect(plain('  Lauter \t\n BRUNNEN ')).toBe('Lauter BRUNNEN');
  });
});

describe('FIND-5, E05-REQ-07: places that are known', () => {
  const HERE = { lat: 46.58, lon: 7.964 };
  const known = new KnownPlaces(20_000);
  known.add(placesFor('lau'));
  known.add(placesFor('oeschinensee'));
  known.add([
    { id: 'N1', title: 'Zürich', detail: 'city', lat: 47.37, lon: 8.54 },
    { id: 'N2', title: 'Val-d’Isère', detail: 'town', lat: 45.45, lon: 6.98 },
  ]);
  const found = (text: string) => known.matching(text, HERE).map(({ title }) => title);

  test.each([
    ['lau', ['Lauberhorn', 'Lauterbrunnen', 'Lauteraarhorn', 'Laufkraftwerk am Schiffahrtskanal - EW Zentrale', 'Lauteraar Rothörner']],
    ['LAUTERB', ['Lauterbrunnen']],
    ['roth laut', ['Lauteraar Rothörner']],
    ['zentrale ew', ['Laufkraftwerk am Schiffahrtskanal - EW Zentrale']],
    ['zuri', ['Zürich']],
    ['ZÜRI', ['Zürich']],
    ['isere', ['Val-d’Isère']],
    ['val d', ['Val-d’Isère']],
    ['brun', []],
    ['lauterbrunnen x', []],
    ['-', []],
    ['', []],
  ])('%j finds %j', (text, titles) => {
    expect(found(text).slice(0, 5)).toEqual(titles);
  });

  test('a place that comes again takes the place of the one before', () => {
    const one = new KnownPlaces(20_000);
    one.add([{ id: 'N1', title: 'Old', detail: 'peak', lat: 46, lon: 8 }]);
    one.add([{ id: 'N1', title: 'New', detail: 'peak', lat: 46, lon: 8 }]);
    expect(one.matching('old', HERE)).toEqual([]);
    expect(one.matching('new', HERE).map(({ title }) => title)).toEqual(['New']);
  });

  test('E05-REQ-26: beyond the limit, the ones that came longest ago go', () => {
    const few = new KnownPlaces(2);
    const at = (id: string) => ({ id, title: id, detail: 'peak', lat: 46, lon: 8 });
    few.add([at('N1'), at('N2')]);
    few.add([at('N1'), at('N3')]);
    expect(['N1', 'N2', 'N3'].map((id) => few.get(id)?.id)).toEqual(['N1', undefined, 'N3']);
  });

  test('a place that was kept comes back, and anything else doesn’t', () => {
    const [place] = placesFor('lau') as [Place];
    expect(keptPlace(JSON.stringify(place))).toEqual(place);
    for (const text of ['', '{', '{}', '{"id":"N1","title":"A","detail":""}', '{"id":"N1","title":1,"detail":"","lat":1,"lon":2}']) {
      expect(keptPlace(text)).toBeNull();
    }
    // An extent that isn't one is left away: the place is still found.
    const { extent: _, ...bare } = { ...place, extent: undefined };
    for (const extent of ['wide', [1, 2, 3], [1, 2, 3, null], { west: 1 }]) {
      expect(keptPlace(JSON.stringify({ ...bare, extent }))).toEqual(bare);
    }
    expect(keptPlace(JSON.stringify({ ...bare, extent: [7, 47, 8, 46] }))).toEqual({ ...bare, extent: [7, 47, 8, 46] });
  });
});
