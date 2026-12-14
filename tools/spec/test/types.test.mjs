// The readers of the parameter types (STEPS.md 3.2, 3.3, 3.5, 3.6): what each accepts and refuses.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePattern, matchWhole } from '../lib/pattern.mjs';
import { loadVocabulary } from '../lib/steps-doc.mjs';
import { isDate, isZone, toleranceKind } from '../lib/types.mjs';
import { REPO } from './helpers.mjs';

const vocabulary = loadVocabulary(REPO);
const reads = (type, text) => vocabulary.readers[type](text, 0).includes(text.length);

// type: [accepted, refused]; the accepted ones begin with the examples of 3.2
const TYPES = {
  text: [['`Sunshine …`', '`Sunshine <version>`', '` Eiger  `', '`#not-an-id`', '`a (b) c: d`'], ['Sunshine', '``', '`a', 'a`', '`a`b`', '"a"']],
  target: [['`#now-button`', '`#search-result-2-title`', '`Got it`', '`#choice-option-512-mib`', '`#region-12`'], ['`#now`', '#now-button', '`#search-result-0`', '`#search-result-02`', '`#search-result-<n>`', '`#choice-option-`', '`#choice-option-512_MiB`', '`#`']],
  position: [['46.6863° N, 7.8632° E', 'Lauterbrunnen', 'the Alps overview', 'Viganella church', '0° S, 180° W', '90° N, 0° E', 'Mürren'], ['46.6863°N, 7.8632°E', '46.6863 N, 7.8632 E', '-46.6863° N, 7.8632° E', '91° N, 7° E', '46° N, 181° E', '46.6863° N,7.8632° E', '46.6863° E, 7.8632° N', 'Bern', 'interlaken', '`Interlaken`', '46.6863, 7.8632', '46,6863° N, 7,8632° E']],
  n: [['12', '0.25', '-1.0', '−1.0', '0'], ['.5', '1.', '1,5', '1e3', '+1', 'twelve', '1 000', "1'000"]],
  zoom: [['12.4', '5'], ['z12', '12,4']],
  distance: [['5.1 km', '500 m', '0 m'], ['500m', '500 M', '5 miles', '500', 'm']],
  height: [['500 m', '-100 m', '1.5 km'], ['500 m.', '500 metres']],
  angle: [['30°', '-1.0°', '359.75°'], ['30 °', '30', '30deg', '°']],
  duration: [['300 ms', '1 day', '31 days', '2 s', '5 min', '1.5 h'], ['300ms', '1 d', '2 sec', '5 mins', '1 hour', '-2 s', '2  s']],
  date: [['2025-12-21', '2024-02-29'], ['2025-02-29', '2025-13-01', '2025-00-10', '2025-12-32', '21.12.2025', '2025-1-2', '25-12-21']],
  time: [['08:05', '02:30 UTC+2', '00:56 UTC-5', '23:59:59', '12:00 UTC', '06:00 UTC+5:30', '00:00 UTC+14'], ['8:05', '24:00', '12:60', '12:00:60', '08:05 UTC−5', '08:05 UTC+15', '08:05 UTC+02', '08:05 UTC+0', '08:05 +2', '08:05UTC+2', '08.05', '08:05 UTC+2:5', '8 h']],
  clock: [['02:30', '00:00', '23:59'], ['02:30:00', '2:30', '24:00', '02:30 UTC+2']],
  datetime: [['2025-03-09 12:00', '2025-03-09 01:30 UTC-5', '2025-12-21 12:00:30'], ['2025-03-09T12:00', '2025-03-09', '12:00', '2025-03-09  12:00', '2025-02-30 12:00']],
  instant: [['3 s', '2025-12-21 15:00', '0.1 s after the first request for the search `eig`', '2 min after the last request to `photon.komoot.io`'], ['3', '3 min', '15:00', '0.1 s after the request', '0.1 s before the first request for the search `eig`']],
  zone: [['`America/New_York`', '`Europe/Zurich`', '`Asia/Kolkata`', '`UTC`'], ['America/New_York', '`America/New York`', '`Europe/Interlaken`', '`europe/zurich`', '`CEST`', '`UTC+1`']],
  server: [['`tiles.mapterhorn.com`', '`tile.opentopomap.org`', '`photon.komoot.io`'], ['tiles.mapterhorn.com', '`https://tiles.mapterhorn.com`', '`example.org`', '`Photon`']],
  key: [['`12/2137/1445`', '`0/0/0`', '`14/16383/16383`'], ['12/2137/1445', '`12/4096/0`', '`12/2137`', '`12/2137/1445.webp`', '`12/-1/5`', '`012/1/1`', '`a/b/c`']],
  zooms: [['12', '13 and 14', '10 to 14'], ['12.5', '10-14', '10–14', '14 to 10', '12 to 12', '10, 11', '10 to 12 and 14', 'twelve']],
  sets: [['`T-INT` and `T-INT-O`', '`T-ELE`'], ['T-INT', '`T-NONE`', '`T-INT`, `T-INT-O`', '`T-INT` & `T-INT-O`', '`t-int`']],
  colour: [['#89A2C0', '#FFFFFF', '#000000'], ['#89a2c0', '#FFF', '89A2C0', '#89A2C0FF', '#GGGGGG', '`#89A2C0`']],
  tolerance: [['(±0.0001°)', '(±0.01)', '(±10 %)', '(±2 per channel)', '(±0.5 pt)', '(±1 m)', '(±20 ms)', '(±1 s)', '(±1 min)'], ['±0.01', '(+-0.01)', '(± 0.01)', '(±0.01 °)', '(±10%)', '(±1 px)', '(±1 km)', '(±1 MiB)', '(±-1 pt)', '(±1 pt', '(0.01)', '(±1 channel)']],
  label: [['`held`'], ['held']],
  'text-list': [['`Earlier` and `Later`', '`Earlier`', '`a`, `b` and `c`', '`a`, `b`, `c`'], ['`a` or `b`', '`a`,`b`', '`a` `b`', '`a` and `b` and `c`', '`a`, and `b`', 'a and b']],
  'target-list': [['`#map`, `#sun-panel` and `OK`'], ['`#map`, `#nope`']],
  point: [['100 pt right of the crosshair', 'the crosshair', '5 pt left of the crosshair', '5 pt above the crosshair', '5 pt below the crosshair', '(8, 8) pt from the crosshair', '(-8, 0.5) pt from the crosshair', 'the map position Interlaken', 'the map position 46.6863° N, 7.8632° E', 'the time tape at 08:05', "10 pt left of the time tape's needle", "10 pt right of the time tape's needle", 'the centre of `#map`'], ['the centre', '100 pt right', '100 px right of the crosshair', '(8,8) pt from the crosshair', '8, 8 pt from the crosshair', 'the top left corner', 'the map position Bern', 'the centre of `#nope`', "10 pt above the time tape's needle", 'the centre of the map']],
  requests: [['every elevation tile of zoom 14', 'every request to `photon.komoot.io`', 'the next request to `photon.komoot.io`', 'the next 3 requests to `photon.komoot.io`', 'every map tile', 'every map tile of zoom 10 to 14', 'the map tile `12/2137/1445`', 'every elevation tile', 'the elevation tile `12/2137/1445`', 'every search', 'the search for `eiger`'], ['every tile', 'every request', 'the next 1.5 requests to `photon.komoot.io`', 'every search for `eiger`', 'every request to photon.komoot.io', 'the map tile 12/2137/1445', 'all map tiles', 'every map tile of zoom']],
  'request-kind': [['request to `photon.komoot.io`', 'requests to `photon.komoot.io`', 'map tile requests', 'map tile request of zoom 12', 'elevation tile requests of zoom 13 and 14', 'search request', 'search requests', 'request for the map tile `12/2137/1445`', 'requests for the elevation tile `12/2137/1445`', 'requests for the search `eig`', 'different map tiles', 'different elevation tiles of zoom 12'], ['request(s) to `photon.komoot.io`', 'tile requests', 'searches', 'different map tile', 'requests for the search', 'search requests of zoom 12', 'different search requests']],
  request: [['the first request to `photon.komoot.io`', 'the last request for the map tile `12/2137/1445`', 'the first request for the elevation tile `12/2137/1445`', 'the last request for the search `eig`'], ['the second request to `photon.komoot.io`', 'the first request', 'the first request for `eig`', 'first request to `photon.komoot.io`']],
  count: [['no', 'exactly 1', 'at most 4', 'at least 2', 'exactly 0'], ['1', 'exactly 1.5', 'exactly -1', 'at most', 'none', 'more than 2', 'exactly one']],
  dir: [['left', 'right', 'up', 'down'], ['north', 'Left', 'upwards']],
  side: [['above', 'below', 'left of', 'right of'], ['left', 'under']],
  state: [['sun', 'shade', 'night', 'unknown', 'not computed'], ['Sun', 'sunny', 'not computed yet', '`sun`']],
  access: [['not decided', 'precise', 'approximate', 'precise for this session only', 'refused', 'refused for good'], ['allowed', 'granted', 'refused forever']],
  answer: [['allows precise access', 'allows approximate access', 'allows access once', 'refuses', 'refuses for good', 'closes the prompt without deciding'], ['allows', 'denies', 'allows precise']],
  accuracy: [['with an accuracy of 10 m', 'with an accuracy of 1.5 km', 'without an accuracy'], ['with an accuracy of 10', 'with accuracy 10 m', 'accurate to 10 m']],
  setting: [['reduce-motion setting', 'screen reader', 'dark mode', '12-hour clock'], ['reduce motion', 'reduced-motion setting', '24-hour clock']],
  insets: [['T 24 pt', 'T 24 pt and B 34 pt', 'L 0 pt and R 0 pt and T 1.5 pt and B 2 pt'], ['T 24', 'T 24 pt, B 34 pt', 'top 24 pt', 'T 24 pt and T 34 pt', 'T -24 pt', 'X 24 pt']],
  defect: [['an unreadable body', 'an undecodable file', 'an image of 256 × 256 px', 'a pixel of -1001 m'], ['an image of 256 x 256 px', 'an image of 256 × 256', 'a pixel of -1001', 'a broken body']],
  stored: [['the saved places', 'some browsed tiles'], ['the browsed tiles']],
  'settings-page': [["the app's page", 'the location settings'], ['the app page']],
  'text-tolerance': [['with each time ±1 min', 'with each number ±0.5', 'with each number ±10 % of its value'], ['with each time ±1', '±1 min', 'with each number ±10 %', 'with each time (±1 min)']],
  identity: [['application id', 'bundle identifier', 'name'], ['bundle id', 'package']],
  bound: [['at most', 'less than'], ['at least', 'under']],
  role: [['a button', 'a switch', 'a slider', 'an adjustable control', 'a link', 'a heading', 'a text field', 'a group of single choices'], ['button', 'a checkbox', 'slider']],
  work: [["the altitude at the timed view's centre", 'the overlay of the timed view', 'a fresh day of the timed view', 'the day of the timed view after a pan by half its width to the east', "the sun position, events and day length at the timed view's centre"], ['the altitude', 'the overlay', 'Sun & shade', 'a day of the timed view']],
  computation: [['Sun & shade computation', 'Sun & shade computations', 'horizon computation', 'horizon computations'], ['Sun & shade', 'overlay computation', 'horizon']],
  kept: [['the saved places', 'the stored tiles', 'the offline regions', 'the settings'], ['the tiles', 'settings']],
  'region-state': [['complete, downloaded 2 days ago', 'incomplete at 40 %', 'incomplete at 0 %', 'incomplete at 99 %'], ['complete', 'incomplete at 100 %', 'incomplete at 40.5 %', 'incomplete at 40%', 'complete, downloaded yesterday']],
};

test('every type of 3.2 and every enumeration of 3.3 has a reader, and a test here', () => {
  const names = [...vocabulary.types.map((t) => t.name), ...vocabulary.enums.map((e) => e.name)].sort();
  assert.deepEqual(Object.keys(TYPES).sort(), names);
  for (const n of names) assert.equal(typeof vocabulary.readers[n], 'function', n);
});

for (const [type, [accepted, refused]] of Object.entries(TYPES)) {
  test(`{${type}} accepts what section 3 writes and refuses the rest`, () => {
    for (const v of accepted) assert.ok(reads(type, v), `{${type}} must accept ${v}`);
    for (const v of refused) assert.ok(!reads(type, v), `{${type}} must refuse ${v}`);
  });
}

test('dates, zones and tolerance forms', () => {
  assert.ok(isDate('2000-02-29'));
  assert.ok(!isDate('1900-02-29'));
  assert.ok(isZone('Europe/Zurich'));
  assert.ok(!isZone('Europe/zurich'));
  assert.deepEqual(['(±1 pt)', '(±1°)', '(±1)', '(±1 %)', '(±2 per channel)', '(±1 px)'].map(toleranceKind), ['pt', '°', '', '%', 'per channel', null]);
});

test('the notation of 3.1: alternatives, optional parts, parameters, a final colon', () => {
  const nodes = parsePattern('{requests} is/are answered with HTTP {n}( and the header {text})');
  assert.deepEqual(nodes.map((n) => n.t), ['param', 'lit', 'alt', 'lit', 'param', 'opt']);
  const m = (pattern, text) => matchWhole(parsePattern(pattern), vocabulary.readers, text);
  assert.equal(m('{requests} is/are answered with HTTP {n}( and the header {text})', 'every search is answered with HTTP 429 and the header `Retry-After: 30`').length, 1);
  assert.equal(m('{requests} is/are answered with HTTP {n}( and the header {text})', 'every search are answered with HTTP 429').length, 1);
  assert.equal(m('{requests} is/are answered with HTTP {n}( and the header {text})', 'every search was answered with HTTP 429').length, 0);
  assert.equal(m('{requests} is/are answered with HTTP {n}( and the header {text})', 'every search is answered with HTTP 429 and the header').length, 0);
  // the reading names the alternative, the optional part and the parameters
  assert.deepEqual(m('{target} is( not) shown', '`OK` is not shown')[0], [{ type: 'target', text: '`OK`' }, { opt: true }]);
  assert.deepEqual(m('the device is/goes online/offline', 'the device goes offline')[0], [{ alt: 'goes' }, { alt: 'offline' }]);
  // an alternative is a single word; "tile/tiles" before "has/have"
  assert.equal(m('{count} stored map/elevation tile/tiles has/have been read', 'exactly 1 stored map tile has been read').length, 1);
  assert.throws(() => parsePattern('a {b'), /"\{" without "\}"/);
  assert.throws(() => parsePattern('a )'), /"\)" without "\("/);
  assert.throws(() => parsePattern('a {B}'), /bad parameter/);
});
