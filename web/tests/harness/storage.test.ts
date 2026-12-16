import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerKey } from '../../src/data/places-format.ts';
import { answerText, generatedAnswers, generatedPlaces, placeRows, placesOfRows } from './storage.ts';

test('the rows of a table of places: empty cells are left out, <empty> and <blank> are texts (step 18)', () => {
  const rows = placeRows([
    ['osm', 'lat', 'lon', 'name', 'street'],
    ['N1', '46.5', '7.5', '<empty>', ''],
    ['W2', '46.6', '7.6', '<blank>', 'Dorfstrasse'],
  ]);
  assert.deepEqual(rows, [
    { osm: 'N1', lat: '46.5', lon: '7.5', name: '' },
    { osm: 'W2', lat: '46.6', lon: '7.6', name: '  ', street: 'Dorfstrasse' },
  ]);
  assert.deepEqual(placeRows([['osm', 'lat', 'lon']]), []);
  assert.throws(() => placeRows([['osm', 'lat', 'lon', 'title']]), /unknown column `title`/);
  assert.throws(() => placeRows([['osm', 'lat']]), /no column `lon`/);
});

test('the places of an answer have the titles and second lines of FIND-4, and dropped ones are left out', () => {
  const places = placesOfRows(
    placeRows([
      [
        'osm',
        'lat',
        'lon',
        'key',
        'value',
        'name',
        'street',
        'housenumber',
        'city',
        'county',
        'state',
        'countrycode',
        'extent',
      ],
      ['N1', '46.57763', '8.00547', 'natural', 'peak', 'Eiger', '', '', 'Grindelwald', '', 'Bern', 'CH', ''],
      ['N11', '46.68377', '7.84393', 'building', 'yes', '', 'Eigerstrasse', '12', 'Interlaken', '', 'Bern', 'CH', ''],
      ['W12', '46.6242', '8.0414', 'highway', 'residential', '<blank>', 'Dorfstrasse', '', '', 'Oberhasli', '', '', ''],
      ['N31', '46.61', '7.9', 'tourism', 'alpine_hut', 'Berghaus', '', '', '', '', '', '', '7.8, 46.7, 8.0, 46.5'],
      ['W32', '46.62', '8.04', 'building', 'yes', 'Kirche', '', '', '', '', '', '', ''],
      ['N3', '46.6', '7.9', 'natural', 'peak', '<empty>', '', '', '', '', '', '', ''],
      ['N4', '-85.1', '7.9', 'natural', 'peak', 'South', '', '', '', '', '', '', ''],
    ]),
  );
  assert.deepEqual(
    places.map((p) => [p.id, p.title, p.line]),
    [
      ['N1', 'Eiger', 'peak · Grindelwald, Bern, CH'],
      ['N11', 'Eigerstrasse 12', 'address · Interlaken, Bern, CH'],
      ['W12', 'Dorfstrasse', 'street · Oberhasli'],
      ['N31', 'Berghaus', 'alpine hut'],
      ['W32', 'Kirche', 'building'],
    ],
  );
  assert.deepEqual(places[0]?.position, { lat: 46.57763, lon: 8.00547 });
  assert.equal(places[0]?.extent, null);
  assert.deepEqual(places[3]?.extent, [7.8, 46.7, 8.0, 46.5]);
  assert.throws(() => placesOfRows([{ osm: '31664302', lat: '1', lon: '2' }]), /no map object/);
});

test("a saved answer's text is read back from the key that answerKey gives", () => {
  const key = answerKey('eiger nordwand', { lat: 46.7, lon: 7.9 });
  assert.equal(answerText(key, answerKey), 'eiger nordwand');
  assert.equal(answerText(answerKey('a|b', { lat: -0.04, lon: 8.25 }), answerKey), 'a|b');
  assert.equal(answerText('eiger', answerKey), null);
  assert.equal(answerText('46.75,7.9|eiger', answerKey), null);
});

test('generated places and answers: number 1 saved longest ago, each next one 1 s later (step 258)', () => {
  const newest = Date.UTC(2025, 11, 20, 11);
  const places = generatedPlaces(3, newest);
  assert.deepEqual(
    places.map((p) => [p.title, p.savedAt]),
    [
      ['Generated place 1', newest - 2000],
      ['Generated place 2', newest - 1000],
      ['Generated place 3', newest],
    ],
  );
  assert.equal(new Set(places.map((p) => p.id)).size, 3);
  assert.ok(places.every((p) => p.position.lat === 46.0 && p.position.lon === 8.0));
  assert.deepEqual(generatedAnswers(2, newest), [
    { text: 'generated 1', receivedAt: newest - 1000 },
    { text: 'generated 2', receivedAt: newest },
  ]);
});
