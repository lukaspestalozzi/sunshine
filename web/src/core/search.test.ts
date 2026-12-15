import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  distanceText,
  MIN_SEARCH_CHARS,
  matchesTyped,
  mergeEntries,
  normaliseQuery,
  type Place,
  placesOfAnswer,
  searchBias,
  searchUrl,
} from './search.ts';

// --- NETW-7 --------------------------------------------------------------------------------------

test('NETW-7: the text is trimmed, its white space collapsed, in lower case', () => {
  assert.equal(normaliseQuery(' Eiger  '), 'eiger');
  assert.equal(normaliseQuery('  Kleine   Scheidegg '), 'kleine scheidegg');
  assert.equal(normaliseQuery(' EIGER '), 'eiger');
  assert.equal(normaliseQuery('Kleine\t\nScheidegg Nord'), 'kleine scheidegg nord');
  assert.equal(normaliseQuery('MÜRREN Ⅻ'), 'mürren ⅻ');
  assert.equal(normaliseQuery('   '), '');
});

test('NETW-7: the bias is the centre rounded half up to 0.1°', () => {
  assert.deepEqual(searchBias({ lat: 46.6863, lon: 7.8632 }), { lat: 46.7, lon: 7.9 });
  assert.deepEqual(searchBias({ lat: -41.26, lon: -72.34 }), { lat: -41.3, lon: -72.3 });
  assert.deepEqual(searchBias({ lat: 46.5853, lon: 7.961 }), { lat: 46.6, lon: 8 });
  // Half up: an exact half goes up, also below zero.
  assert.deepEqual(searchBias({ lat: 46.65, lon: 7.85 }), { lat: 46.7, lon: 7.9 });
  assert.deepEqual(searchBias({ lat: -41.25, lon: -72.35 }), { lat: -41.2, lon: -72.3 });
  assert.deepEqual(searchBias({ lat: 0.05, lon: -0.05 }), { lat: 0.1, lon: 0 });
  assert.ok(Object.is(searchBias({ lat: -0.04, lon: 0 }).lat, 0), 'no -0');
  assert.deepEqual(searchBias({ lat: 46.649999, lon: 7.8499 }), { lat: 46.6, lon: 7.8 });
});

test('NETW-7: the whole address: q, lat, lon, limit 10 and no language', () => {
  assert.equal(
    searchUrl('eiger', { lat: 46.7, lon: 7.9 }),
    'https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10',
  );
  assert.equal(
    searchUrl('kleine scheidegg', { lat: 46.6, lon: 8 }),
    'https://photon.komoot.io/api/?q=kleine%20scheidegg&lat=46.6&lon=8.0&limit=10',
  );
  assert.equal(
    searchUrl('osorno', { lat: -41.3, lon: -72.3 }),
    'https://photon.komoot.io/api/?q=osorno&lat=-41.3&lon=-72.3&limit=10',
  );
});

test('NETW-7: the text is percent-encoded as UTF-8', () => {
  assert.equal(
    searchUrl('mürren', { lat: 46.6, lon: 7.9 }),
    'https://photon.komoot.io/api/?q=m%C3%BCrren&lat=46.6&lon=7.9&limit=10',
  );
  assert.equal(
    searchUrl('a&b=c+d?#/%', { lat: 0, lon: 0 }),
    'https://photon.komoot.io/api/?q=a%26b%3Dc%2Bd%3F%23%2F%25&lat=0.0&lon=0.0&limit=10',
  );
  assert.equal(
    searchUrl("l'aiguille", { lat: 0, lon: 0 }),
    "https://photon.komoot.io/api/?q=l'aiguille&lat=0.0&lon=0.0&limit=10",
  );
});

test('NETW-7: every text and bias comes back from the address as it was sent', () => {
  fc.assert(
    fc.property(
      fc.string({ unit: 'binary' }),
      fc.integer({ min: -850, max: 850 }),
      fc.integer({ min: -1800, max: 1800 }),
      (q, la, lo) => {
        const url = new URL(searchUrl(q, { lat: la / 10, lon: lo / 10 }));
        assert.equal(url.origin + url.pathname, 'https://photon.komoot.io/api/');
        assert.deepEqual([...url.searchParams.keys()], ['q', 'lat', 'lon', 'limit']);
        assert.equal(url.searchParams.get('q'), q.replace(/\p{Cs}/gu, '\uFFFD'));
        assert.equal(Number(url.searchParams.get('lat')), la / 10);
        assert.equal(Number(url.searchParams.get('lon')), lo / 10);
        assert.equal(url.searchParams.get('limit'), '10');
      },
    ),
  );
});

test('FIND-2: a request needs 3 characters', () => {
  assert.equal(MIN_SEARCH_CHARS, 3);
});

// --- FIND-4: the answer --------------------------------------------------------------------------

type Row = Record<string, string | number | number[] | undefined>;

/** A Photon feature as step 18 of STEPS.md makes one from a row. */
function feature(row: Row): unknown {
  const { osm, lat, lon, key, value, ...rest } = row;
  const properties: Record<string, unknown> = {};
  if (typeof osm === 'string') {
    properties.osm_type = osm[0];
    properties.osm_id = Number(osm.slice(1));
  }
  if (key !== undefined) properties.osm_key = key;
  if (value !== undefined) properties.osm_value = value;
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) properties[k] = v;
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties };
}

function answer(...rows: Row[]): unknown {
  return { type: 'FeatureCollection', features: rows.map(feature) };
}

const shown = (places: readonly Place[]): { title: string; line: string }[] =>
  places.map((p) => ({ title: p.title, line: p.line }));

test('FIND-4: an entry has a title and a second line; its id names the map object; its position', () => {
  const places = placesOfAnswer(
    answer({
      osm: 'N1',
      lat: 46.57763,
      lon: 8.00547,
      key: 'natural',
      value: 'peak',
      name: 'Eiger',
      city: 'Grindelwald',
      state: 'Bern',
      countrycode: 'CH',
    }),
  );
  assert.deepEqual(places, [
    {
      id: 'N1',
      title: 'Eiger',
      line: 'peak · Grindelwald, Bern, CH',
      position: { lat: 46.57763, lon: 8.00547 },
      extent: null,
    },
  ]);
});

test('FIND-4: without a name, the street and house number, or the street alone; kinds address and street', () => {
  const places = placesOfAnswer(
    answer(
      {
        osm: 'N11',
        lat: 46.68377,
        lon: 7.84393,
        key: 'building',
        value: 'yes',
        type: 'house',
        street: 'Eigerstrasse',
        housenumber: '12',
        city: 'Interlaken',
        state: 'Bern',
        countrycode: 'CH',
      },
      {
        osm: 'W12',
        lat: 46.6242,
        lon: 8.0414,
        key: 'highway',
        value: 'residential',
        type: 'street',
        street: 'Dorfstrasse',
        city: 'Grindelwald',
        state: 'Bern',
        countrycode: 'CH',
      },
    ),
  );
  assert.deepEqual(shown(places), [
    { title: 'Eigerstrasse 12', line: 'address · Interlaken, Bern, CH' },
    { title: 'Dorfstrasse', line: 'street · Grindelwald, Bern, CH' },
  ]);
  assert.deepEqual(
    places.map((p) => p.id),
    ['N11', 'W12'],
  );
});

test('FIND-4: an empty or blank name counts as no name', () => {
  const places = placesOfAnswer(
    answer(
      {
        osm: 'W21',
        lat: 46.6242,
        lon: 8.0414,
        key: 'highway',
        value: 'residential',
        name: '',
        street: 'Dorfstrasse',
        city: 'Grindelwald',
      },
      { osm: 'N22', lat: 46.63, lon: 8.05, key: 'natural', value: 'peak', name: '  ', city: 'Grindelwald' },
    ),
  );
  assert.deepEqual(shown(places), [{ title: 'Dorfstrasse', line: 'street · Grindelwald' }]);
});

test('FIND-4: the kind of a named result is its osm_value with spaces, or its osm_key when the value is yes', () => {
  const places = placesOfAnswer(
    answer(
      {
        osm: 'N31',
        lat: 46.61,
        lon: 7.9,
        key: 'tourism',
        value: 'alpine_hut',
        name: 'Berghaus Alpenrose',
        city: 'Wilderswil',
        state: 'Bern',
        countrycode: 'CH',
      },
      {
        osm: 'W32',
        lat: 46.6242,
        lon: 8.0414,
        key: 'building',
        value: 'yes',
        name: 'Kirche Grindelwald',
        city: 'Grindelwald',
        state: 'Bern',
        countrycode: 'CH',
      },
      {
        osm: 'N33',
        lat: 46.6863,
        lon: 7.8632,
        key: 'tourism',
        value: 'hotel',
        name: 'Hotel Eiger',
        street: 'Höheweg',
        housenumber: '5',
        city: 'Interlaken',
        state: 'Bern',
        countrycode: 'CH',
      },
      { osm: 'N34', lat: 46.6, lon: 7.9, key: 'man_made', value: 'yes', name: 'Mast' },
      { osm: 'N35', lat: 46.6, lon: 7.9, key: 'place', value: 'isolated_dwelling_area', name: 'Hof' },
    ),
  );
  assert.deepEqual(shown(places), [
    { title: 'Berghaus Alpenrose', line: 'alpine hut · Wilderswil, Bern, CH' },
    { title: 'Kirche Grindelwald', line: 'building · Grindelwald, Bern, CH' },
    { title: 'Hotel Eiger', line: 'hotel · Interlaken, Bern, CH' },
    { title: 'Mast', line: 'man made' },
    { title: 'Hof', line: 'isolated dwelling area' },
  ]);
});

test('FIND-4: a named street is a street', () => {
  const places = placesOfAnswer(
    answer({
      osm: 'W2',
      lat: 46.68377,
      lon: 7.84393,
      key: 'highway',
      value: 'residential',
      type: 'street',
      name: 'Eigerstrasse',
      city: 'Interlaken',
    }),
  );
  assert.deepEqual(shown(places), [{ title: 'Eigerstrasse', line: 'street · Interlaken' }]);
});

test('FIND-4: the place is the city, else the county, and missing parts are left out', () => {
  const peak = { key: 'natural', value: 'peak', lat: 46.5, lon: 8 };
  const places = placesOfAnswer(
    answer(
      {
        ...peak,
        osm: 'N41',
        name: 'Eiger',
        city: 'Grindelwald',
        county: 'Interlaken-Oberhasli',
        state: 'Bern',
        countrycode: 'CH',
      },
      { ...peak, osm: 'N42', name: 'Mönch', county: 'Interlaken-Oberhasli', state: 'Bern', countrycode: 'CH' },
      { ...peak, osm: 'N43', name: 'Jungfrau', state: 'Bern', countrycode: 'CH' },
      { ...peak, osm: 'N44', name: 'Mittellegi', city: 'Grindelwald', countrycode: 'CH' },
      { ...peak, osm: 'N45', name: 'Wetterhorn', city: 'Grindelwald', state: 'Bern' },
      { ...peak, osm: 'N46', name: 'Schwarzhorn' },
      { ...peak, osm: 'N47', name: 'Leer', city: ' ', county: '', state: '', countrycode: '' },
    ),
  );
  assert.deepEqual(shown(places), [
    { title: 'Eiger', line: 'peak · Grindelwald, Bern, CH' },
    { title: 'Mönch', line: 'peak · Interlaken-Oberhasli, Bern, CH' },
    { title: 'Jungfrau', line: 'peak · Bern, CH' },
    { title: 'Mittellegi', line: 'peak · Grindelwald, CH' },
    { title: 'Wetterhorn', line: 'peak · Grindelwald, Bern' },
    { title: 'Schwarzhorn', line: 'peak' },
    { title: 'Leer', line: 'peak' },
  ]);
});

test('FIND-4: without a kind the line is the place alone', () => {
  const places = placesOfAnswer(answer({ osm: 'N1', lat: 46, lon: 8, name: 'X', city: 'Bern', countrycode: 'CH' }));
  assert.deepEqual(shown(places), [{ title: 'X', line: 'Bern, CH' }]);
});

test('FIND-4: a result without a name or street is dropped', () => {
  const places = placesOfAnswer(
    answer(
      { osm: 'N61', lat: 46.6242, lon: 8.0414, key: 'building', value: 'yes', housenumber: '7', city: 'Grindelwald' },
      { osm: 'N1', lat: 46.57763, lon: 8.00547, key: 'natural', value: 'peak', name: 'Eiger', city: 'Grindelwald' },
      { osm: 'N62', lat: 46.6, lon: 8, key: 'natural', value: 'peak', name: ' ', street: '  ' },
    ),
  );
  assert.deepEqual(
    places.map((p) => p.title),
    ['Eiger'],
  );
  assert.deepEqual(
    placesOfAnswer(answer({ osm: 'N61', lat: 46.6242, lon: 8.0414, key: 'building', value: 'yes', housenumber: '7' })),
    [],
  );
});

test("FIND-4: a result beyond the map's latitude limit is dropped", () => {
  const places = placesOfAnswer(
    answer(
      { osm: 'N62', lat: 85.06, lon: 8, key: 'place', value: 'locality', name: 'Far north' },
      { osm: 'N63', lat: -85.06, lon: 8, key: 'place', value: 'locality', name: 'Far south' },
      { osm: 'N64', lat: 85.05, lon: 8, key: 'place', value: 'locality', name: 'Near the limit' },
      { osm: 'N65', lat: -85.0511287798, lon: 8, key: 'place', value: 'locality', name: 'At the limit' },
    ),
  );
  assert.deepEqual(
    places.map((p) => p.title),
    ['Near the limit', 'At the limit'],
  );
});

test("FIND-4: the results keep Photon's order", () => {
  const places = placesOfAnswer(
    answer(
      { osm: 'N1', lat: 46.57763, lon: 8.00547, key: 'natural', value: 'peak', name: 'Eiger' },
      { osm: 'N51', lat: 46.68783, lon: 7.8632, key: 'tourism', value: 'guest_house', name: 'Eiger Guesthouse' },
    ),
  );
  assert.deepEqual(
    places.map((p) => p.title),
    ['Eiger', 'Eiger Guesthouse'],
  );
});

test('FIND-7: the extent is [west, north, east, south]', () => {
  const places = placesOfAnswer(
    answer(
      { osm: 'R1', lat: 46.6, lon: 7.9, key: 'place', value: 'region', name: 'Area', extent: [7.4, 47.1, 8.5, 46.2] },
      { osm: 'R2', lat: 46.6, lon: 7.9, key: 'place', value: 'region', name: 'Broken', extent: [7.4, 47.1, 8.5] },
    ),
  );
  assert.deepEqual(
    places.map((p) => p.extent),
    [[7.4, 47.1, 8.5, 46.2], null],
  );
});

test('FIND-4: an empty answer gives no places; the JSON text is read as well', () => {
  assert.deepEqual(placesOfAnswer({ type: 'FeatureCollection', features: [] }), []);
  assert.deepEqual(placesOfAnswer('{"type":"FeatureCollection","features":[]}'), []);
  const text = JSON.stringify(answer({ osm: 'N1', lat: 46.5, lon: 8, key: 'natural', value: 'peak', name: 'Eiger' }));
  assert.deepEqual(
    placesOfAnswer(text).map((p) => p.title),
    ['Eiger'],
  );
});

test('NETW-6: an unreadable answer throws', () => {
  for (const body of [
    null,
    undefined,
    42,
    'not json',
    '[]',
    [],
    {},
    { type: 'Feature' },
    { type: 'FeatureCollection' },
    { type: 'FeatureCollection', features: {} },
  ])
    assert.throws(() => placesOfAnswer(body), `${JSON.stringify(body)}`);
});

test('FIND-4: a readable answer never throws; features without a point position are dropped', () => {
  const good = feature({ osm: 'N1', lat: 46.5, lon: 8, key: 'natural', value: 'peak', name: 'Eiger' });
  const places = placesOfAnswer({
    type: 'FeatureCollection',
    features: [
      null,
      42,
      { type: 'Feature' },
      { type: 'Feature', geometry: { type: 'Point', coordinates: ['8', '46'] }, properties: { name: 'A' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [8] }, properties: { name: 'B' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [181, 46] }, properties: { name: 'C' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [8, 46] }, properties: { name: 42 } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [8, 46] } },
      good,
    ],
  });
  assert.deepEqual(
    places.map((p) => p.title),
    ['Eiger'],
  );
  fc.assert(
    fc.property(fc.array(fc.jsonValue()), (features) => {
      placesOfAnswer({ type: 'FeatureCollection', features });
    }),
  );
});

test('FIND-5: a result that names no map object is still a place, with an id of its own', () => {
  const places = placesOfAnswer({
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [8, 46.5] }, properties: { name: 'Eiger' } }],
  });
  assert.equal(places.length, 1);
  assert.ok(places[0]?.id.length);
});

// --- FIND-4: merging -----------------------------------------------------------------------------

function place(id: string, title: string, lat: number, lon: number): Place {
  return { id, title, line: '', position: { lat, lon }, extent: null };
}

test('FIND-4 with D8: the same name 150 m apart is one entry, the first kept; 600 m apart stays two', () => {
  const village = place('N71', 'Mürren', 46.559, 7.892);
  assert.deepEqual(mergeEntries([village, place('N72', 'MURREN', 46.56035, 7.892)]), [village]);
  const station = place('N73', 'MURREN', 46.5644, 7.892);
  assert.deepEqual(mergeEntries([village, station]), [village, station]);
});

test('D8: the merge distance is 300 m', () => {
  // 0.0026° of latitude is 289 m, 0.0028° is 311 m.
  const a = place('N1', 'Alp', 46.5, 8);
  assert.equal(mergeEntries([a, place('N2', 'Alp', 46.5026, 8)]).length, 1);
  assert.equal(mergeEntries([a, place('N2', 'Alp', 46.5028, 8)]).length, 2);
});

test('FIND-4: entries of other names are never merged, and the order is kept', () => {
  const a = place('N1', 'Eiger', 46.5, 8);
  const b = place('N2', 'Eigerstrasse', 46.5, 8);
  const c = place('N3', 'eiger', 46.5, 8);
  const d = place('N4', 'Mönch', 46.5, 8);
  assert.deepEqual(mergeEntries([a, b, c, d]), [a, b, d]);
  assert.deepEqual(mergeEntries([]), []);
});

// --- FIND-5: matching ----------------------------------------------------------------------------

test('FIND-5: every typed word starts a word of the title, in any order', () => {
  const kleine = place('N81', 'Kleine Scheidegg', 46.5853, 7.961);
  const grosse = place('N82', 'Grosse Scheidegg', 46.6553, 8.101);
  assert.equal(matchesTyped(kleine, 'sch kl'), true);
  assert.equal(matchesTyped(grosse, 'sch kl'), false);
  assert.equal(matchesTyped(kleine, 'scheidegg'), true);
  assert.equal(matchesTyped(grosse, 'scheidegg'), true);
  assert.equal(matchesTyped(kleine, 'eidegg'), false);
  assert.equal(matchesTyped(kleine, 'kleine gr'), false);
  assert.equal(matchesTyped(kleine, '  kleine   scheidegg  '), true);
  assert.equal(matchesTyped(kleine, 'kleine scheidegg nord'), false);
});

test('FIND-5: matching ignores case and accents', () => {
  const murren = place('N71', 'Mürren', 46.559, 7.892);
  const murten = place('N91', 'Murten', 46.928, 7.117);
  assert.equal(matchesTyped(murren, 'MUR'), true);
  assert.equal(matchesTyped(murten, 'MUR'), true);
  assert.equal(matchesTyped(murren, 'mürt'), false);
  assert.equal(matchesTyped(murten, 'mürt'), true);
  assert.equal(matchesTyped(place('N1', 'MÜRREN', 0, 0), 'murr'), true);
  assert.equal(matchesTyped(place('N1', 'Höheweg', 0, 0), 'HOHE'), true);
  // Decomposed input matches a composed title.
  assert.equal(matchesTyped(place('N1', 'Mürren', 0, 0), 'mür'), true);
});

test('FIND-5: words inside a title with hyphens or apostrophes', () => {
  const luc = place('N1', 'Saint-Luc', 46.22, 7.6);
  assert.equal(matchesTyped(luc, 'luc'), true);
  assert.equal(matchesTyped(luc, 'saint-l'), true);
  assert.equal(matchesTyped(place('N2', "L'Aiguille du Midi", 45.88, 6.89), 'aig mid'), true);
});

test('FIND-5: a text without words matches nothing', () => {
  const eiger = place('N1', 'Eiger', 46.5, 8);
  assert.equal(matchesTyped(eiger, ''), false);
  assert.equal(matchesTyped(eiger, '   '), false);
});

// --- FIND-4: distance ----------------------------------------------------------------------------

test('FIND-4: tens of metres below 1000 m, one decimal of a kilometre below 10.0 km, else whole kilometres', () => {
  assert.equal(distanceText(170.3), '170 m');
  assert.equal(distanceText(1497), '1.5 km');
  assert.equal(distanceText(15944), '16 km');
  // The scenario's places: 994.08 m and 996.31 m, 9.94 km and 9.96 km.
  assert.equal(distanceText(994.08), '990 m');
  assert.equal(distanceText(996.31), '1.0 km');
  assert.equal(distanceText(9940), '9.9 km');
  assert.equal(distanceText(9960), '10 km');
});

test('FIND-4: rounded half up at every step', () => {
  assert.equal(distanceText(0), '0 m');
  assert.equal(distanceText(4.99), '0 m');
  assert.equal(distanceText(5), '10 m');
  assert.equal(distanceText(165), '170 m');
  assert.equal(distanceText(994.99), '990 m');
  assert.equal(distanceText(995), '1.0 km');
  assert.equal(distanceText(1049.99), '1.0 km');
  assert.equal(distanceText(1050), '1.1 km');
  assert.equal(distanceText(9949.99), '9.9 km');
  assert.equal(distanceText(9950), '10 km');
  assert.equal(distanceText(10499), '10 km');
  assert.equal(distanceText(10500), '11 km');
  assert.equal(distanceText(1234567), '1235 km');
});

test('FIND-4: the text grows with the distance and has one of the three forms', () => {
  const value = (text: string): number =>
    text.endsWith(' km') ? Number(text.slice(0, -3)) * 1000 : Number(text.slice(0, -2));
  fc.assert(
    fc.property(fc.double({ min: 0, max: 2e7, noNaN: true }), fc.double({ min: 0, max: 2e7, noNaN: true }), (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      assert.ok(value(distanceText(lo)) <= value(distanceText(hi)));
      assert.match(distanceText(a), /^(?:[1-9]?[0-9]?0 m|[1-9]\.[0-9] km|[1-9][0-9]* km)$/u);
    }),
  );
});
