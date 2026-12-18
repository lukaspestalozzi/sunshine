import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as p from './params.ts';
import type { StepCall } from './registry.ts';
import { matchStep } from './vocabulary.ts';

function call(text: string): StepCall {
  const match = matchStep(text);
  return { number: match.step.number, text, captures: match.captures, table: null };
}

test('the captures of a call are read by type, alternative and optional part', () => {
  const tap = call('the user taps `Got it` in `#first-run-hint`');
  assert.deepEqual(p.args(tap, 'target'), ['`Got it`', '`#first-run-hint`']);
  assert.equal(p.arg(tap, 'target', 1), '`#first-run-hint`');
  assert.deepEqual(p.optionals(tap), [true]);
  assert.deepEqual(p.optionals(call('the user taps `Got it`')), [false]);
  assert.deepEqual(p.alternatives(call('3 s pass')), ['pass']);
  assert.deepEqual(p.alternatives(call('1 s passes')), ['passes']);
  assert.throws(() => p.arg(tap, 'target', 2), /has no \{target\} number 3/);
  assert.throws(() => p.arg(tap, 'zone'), /has no \{zone\} number 1/);
});

test('3.2: text, label, target and the placeholders', () => {
  assert.equal(p.text('`Sunshine …`'), 'Sunshine …');
  assert.equal(p.text('` two  spaces `'), ' two  spaces ');
  assert.equal(p.label('`held`'), 'held');
  assert.deepEqual(p.target('`#now-button`'), { kind: 'id', id: 'now-button' });
  assert.deepEqual(p.target('`#search-result-2-title`'), { kind: 'id', id: 'search-result-2-title' });
  assert.deepEqual(p.target('`Got it`'), { kind: 'text', text: 'Got it' });
  assert.equal(p.targetText({ kind: 'id', id: 'map' }), '`#map`');
  assert.equal(p.targetText({ kind: 'text', text: 'Got it' }), '`Got it`');
  assert.equal(
    p.withPlaceholders('Sunshine <version> at <origin>', { version: '0.2.0', origin: 'https://sunshine.test' }),
    'Sunshine 0.2.0 at https://sunshine.test',
  );
  for (const wrong of ['Got it', '`', '``', '`a`b`']) assert.throws(() => p.text(wrong), /is no \{text\}/, wrong);
});

test('3.2: numbers, zooms, distances, heights, angles and durations', () => {
  assert.equal(p.num('12'), 12);
  assert.equal(p.num('0.25'), 0.25);
  assert.equal(p.num('-1.0'), -1);
  assert.equal(p.num('−3.5'), -3.5);
  assert.equal(p.num('12.4'), 12.4);
  assert.equal(p.whole('17'), 17);
  assert.throws(() => p.whole('1.5'), /whole number/);
  for (const wrong of ['', '1.', '.5', '1e3', '+1', '1 ']) assert.throws(() => p.num(wrong), /is no \{n\}/, wrong);
  assert.equal(p.distance('5.1 km'), 5100);
  assert.equal(p.distance('500 m'), 500);
  assert.equal(p.height('-20 m'), -20);
  assert.throws(() => p.distance('500m'), /is no \{distance\}/);
  assert.equal(p.angle('30°'), 30);
  assert.equal(p.angle('-1.0°'), -1);
  assert.throws(() => p.angle('30 °'), /is no/);
  assert.equal(p.duration('300 ms'), 300);
  assert.equal(p.duration('0.1 s'), 100);
  assert.equal(p.duration('1.1 s'), 1100);
  assert.equal(p.duration('5 min'), 300_000);
  assert.equal(p.duration('3 h'), 10_800_000);
  assert.equal(p.duration('1 day'), 86_400_000);
  assert.equal(p.duration('31 days'), 31 * 86_400_000);
  assert.throws(() => p.duration('-1 s'), /is no \{duration\}/);
  assert.throws(() => p.duration('1 week'), /is no \{duration\}/);
});

test('3.2 and 3.7: positions as coordinates and by their names', () => {
  assert.deepEqual(p.position('46.6863° N, 7.8632° E'), { lat: 46.6863, lon: 7.8632 });
  assert.deepEqual(p.position('33.9° S, 18.4° W'), { lat: -33.9, lon: -18.4 });
  assert.deepEqual(p.position('Interlaken'), { lat: 46.6863, lon: 7.8632 });
  assert.deepEqual(p.position('Lauterbrunnen'), { lat: 46.5935, lon: 7.9091 });
  assert.deepEqual(p.position('the Alps overview'), { lat: 46.8182, lon: 8.2275 });
  assert.deepEqual(p.position('Viganella church'), { lat: 46.0519, lon: 8.1939 });
  assert.deepEqual(p.position('Eiger'), { lat: 46.57763, lon: 8.00547 });
  assert.deepEqual(p.position('Rjukan'), { lat: 59.8787, lon: 8.5942 });
  assert.throws(() => p.position('Bern'), /is no \{position\}/);
  assert.throws(() => p.position('46.6863, 7.8632'), /is no \{position\}/);
});

test('3.2: dates, times, clock readings and date-times', () => {
  assert.deepEqual(p.date('2025-12-21'), { y: 2025, m: 12, d: 21 });
  assert.throws(() => p.date('2025-02-30'), /is no \{date\}/);
  assert.throws(() => p.date('2025-2-3'), /is no \{date\}/);
  assert.deepEqual(p.time('08:05'), { h: 8, min: 5, s: 0, offsetMin: null });
  assert.deepEqual(p.time('02:30 UTC+2'), { h: 2, min: 30, s: 0, offsetMin: 120 });
  assert.deepEqual(p.time('00:56 UTC-5'), { h: 0, min: 56, s: 0, offsetMin: -300 });
  assert.deepEqual(p.time('00:56:10 UTC+5:30'), { h: 0, min: 56, s: 10, offsetMin: 330 });
  assert.deepEqual(p.time('12:00 UTC'), { h: 12, min: 0, s: 0, offsetMin: 0 });
  assert.throws(() => p.time('24:00'), /is no \{time\}/);
  assert.throws(() => p.time('8:05'), /is no \{time\}/);
  assert.deepEqual(p.clock('02:30'), { h: 2, min: 30 });
  assert.throws(() => p.clock('02:30:00'), /is no \{clock\}/);
  assert.deepEqual(p.datetime('2025-03-09 12:00'), {
    date: { y: 2025, m: 3, d: 9 },
    time: { h: 12, min: 0, s: 0, offsetMin: null },
  });
  assert.equal(p.datetime('2025-03-09 01:30 UTC+5:30').time.offsetMin, 330);
});

test('3.2: instants', () => {
  assert.deepEqual(p.instant('3 s'), { kind: 'elapsed', ms: 3000 });
  assert.deepEqual(p.instant('0.24 s'), { kind: 'elapsed', ms: 240 });
  assert.deepEqual(p.instant('2025-12-21 15:00'), {
    kind: 'datetime',
    at: { date: { y: 2025, m: 12, d: 21 }, time: { h: 15, min: 0, s: 0, offsetMin: null } },
  });
  assert.deepEqual(p.instant('0.1 s after the first request for the search `eig`'), {
    kind: 'after',
    ms: 100,
    request: { which: 'first', filter: { kind: 'searches', text: 'eig' } },
  });
  assert.deepEqual(p.instant('20 s after the last request to `tiles.mapterhorn.com`'), {
    kind: 'after',
    ms: 20_000,
    request: { which: 'last', filter: { kind: 'server', server: 'tiles.mapterhorn.com' } },
  });
});

test('3.2: zones, servers, keys, zooms, sets, colours and tolerances', () => {
  assert.equal(p.zone('`America/New_York`'), 'America/New_York');
  assert.equal(p.server('`tiles.mapterhorn.com`'), 'tiles.mapterhorn.com');
  assert.throws(() => p.server('`example.com`'), /is no \{server\}/);
  assert.deepEqual(p.key('`12/2137/1445`'), { z: 12, x: 2137, y: 1445 });
  assert.throws(() => p.key('`12/2137`'), /is no \{key\}/);
  assert.deepEqual(p.zooms('12'), [12]);
  assert.deepEqual(p.zooms('13 and 14'), [13, 14]);
  assert.deepEqual(p.zooms('10 to 14'), [10, 11, 12, 13, 14]);
  assert.throws(() => p.zooms('14 to 10'), /is no \{zooms\}/);
  assert.deepEqual(p.sets('`T-INT` and `T-INT-O`'), ['T-INT', 'T-INT-O']);
  assert.deepEqual(p.sets('`T-VIG`'), ['T-VIG']);
  assert.deepEqual(p.colour('#89A2C0'), { r: 0x89, g: 0xa2, b: 0xc0 });
  assert.throws(() => p.colour('#89a2c0'), /is no \{colour\}/);
  assert.deepEqual(p.tolerance('(±0.0001°)'), { value: 0.0001, unit: '°' });
  assert.deepEqual(p.tolerance('(±0.01)'), { value: 0.01, unit: '' });
  assert.deepEqual(p.tolerance('(±10 %)'), { value: 10, unit: '%' });
  assert.deepEqual(p.tolerance('(±2 per channel)'), { value: 2, unit: 'per channel' });
  assert.deepEqual(p.tolerance('(±0.5 pt)'), { value: 0.5, unit: 'pt' });
  assert.deepEqual(p.tolerance('(±5 min)'), { value: 5, unit: 'min' });
  assert.throws(() => p.tolerance('±1'), /is no \{tolerance\}/);
  assert.throws(() => p.tolerance('(±1 km)'), /is no \{tolerance\}/);
});

test('3.2: lists of texts and of targets', () => {
  assert.deepEqual(p.textList('`Earlier` and `Later`'), ['Earlier', 'Later']);
  assert.deepEqual(p.textList('`a`, `b, c` and `d and e`'), ['a', 'b, c', 'd and e']);
  assert.deepEqual(p.textList('`one`'), ['one']);
  assert.deepEqual(p.targetList('`#map`, `Got it`'), [
    { kind: 'id', id: 'map' },
    { kind: 'text', text: 'Got it' },
  ]);
  assert.throws(() => p.textList('`a` or `b`'), /is no \{text-list\}/);
  assert.throws(() => p.textList('`a`, '), /is no \{text-list\}/);
});

test('3.5: points on the screen', () => {
  assert.deepEqual(p.point('the crosshair'), { kind: 'crosshair', dx: 0, dy: 0 });
  assert.deepEqual(p.point('100 pt right of the crosshair'), { kind: 'crosshair', dx: 100, dy: 0 });
  assert.deepEqual(p.point('100 pt left of the crosshair'), { kind: 'crosshair', dx: -100, dy: 0 });
  assert.deepEqual(p.point('50.5 pt above the crosshair'), { kind: 'crosshair', dx: 0, dy: -50.5 });
  assert.deepEqual(p.point('50 pt below the crosshair'), { kind: 'crosshair', dx: 0, dy: 50 });
  assert.deepEqual(p.point('(30, -40) pt from the crosshair'), { kind: 'crosshair', dx: 30, dy: -40 });
  assert.deepEqual(p.point('the map position Interlaken'), {
    kind: 'map-position',
    position: { lat: 46.6863, lon: 7.8632 },
  });
  assert.deepEqual(p.point('the map position 46.5° N, 8° E'), {
    kind: 'map-position',
    position: { lat: 46.5, lon: 8 },
  });
  assert.deepEqual(p.point('the time tape at 08:05'), {
    kind: 'tape-time',
    time: { h: 8, min: 5, s: 0, offsetMin: null },
  });
  assert.deepEqual(p.point("120 pt left of the time tape's needle"), { kind: 'needle', dx: -120 });
  assert.deepEqual(p.point("120 pt right of the time tape's needle"), { kind: 'needle', dx: 120 });
  assert.deepEqual(p.point('the centre of `#now-button`'), {
    kind: 'centre',
    target: { kind: 'id', id: 'now-button' },
  });
  assert.throws(() => p.point('the middle of the map'), /is no \{point\}/);
});

test('3.6: sets of requests, kinds to count, one request', () => {
  const photon = { kind: 'server', server: 'photon.komoot.io' };
  assert.deepEqual(p.requests('every request to `photon.komoot.io`'), { filter: photon, next: null });
  assert.deepEqual(p.requests('the next request to `photon.komoot.io`'), { filter: photon, next: 1 });
  assert.deepEqual(p.requests('the next 3 requests to `photon.komoot.io`'), { filter: photon, next: 3 });
  assert.deepEqual(p.requests('every map tile'), { filter: { kind: 'tiles', tiles: 'map', zooms: null }, next: null });
  assert.deepEqual(p.requests('every elevation tile of zoom 14'), {
    filter: { kind: 'tiles', tiles: 'elevation', zooms: [14] },
    next: null,
  });
  assert.deepEqual(p.requests('every map tile of zoom 10 to 12'), {
    filter: { kind: 'tiles', tiles: 'map', zooms: [10, 11, 12] },
    next: null,
  });
  assert.deepEqual(p.requests('the elevation tile `12/2137/1445`'), {
    filter: { kind: 'tile', tiles: 'elevation', key: { z: 12, x: 2137, y: 1445 } },
    next: null,
  });
  assert.deepEqual(p.requests('every search'), { filter: { kind: 'searches', text: null }, next: null });
  assert.deepEqual(p.requests('the search for `eig`'), { filter: { kind: 'searches', text: 'eig' }, next: null });
  assert.throws(() => p.requests('every tile'), /is no \{requests\}/);

  assert.deepEqual(p.requestKind('requests to `tile.opentopomap.org`'), {
    filter: { kind: 'server', server: 'tile.opentopomap.org' },
    distinct: false,
  });
  assert.deepEqual(p.requestKind('map tile request'), {
    filter: { kind: 'tiles', tiles: 'map', zooms: null },
    distinct: false,
  });
  assert.deepEqual(p.requestKind('elevation tile requests of zoom 13 and 14'), {
    filter: { kind: 'tiles', tiles: 'elevation', zooms: [13, 14] },
    distinct: false,
  });
  assert.deepEqual(p.requestKind('search requests'), { filter: { kind: 'searches', text: null }, distinct: false });
  assert.deepEqual(p.requestKind('request for the map tile `5/16/11`'), {
    filter: { kind: 'tile', tiles: 'map', key: { z: 5, x: 16, y: 11 } },
    distinct: false,
  });
  assert.deepEqual(p.requestKind('requests for the search `eig`'), {
    filter: { kind: 'searches', text: 'eig' },
    distinct: false,
  });
  assert.deepEqual(p.requestKind('different elevation tiles of zoom 14'), {
    filter: { kind: 'tiles', tiles: 'elevation', zooms: [14] },
    distinct: true,
  });
  assert.deepEqual(p.requestKind('different map tiles'), {
    filter: { kind: 'tiles', tiles: 'map', zooms: null },
    distinct: true,
  });
  assert.throws(() => p.requestKind('tiles'), /is no \{request-kind\}/);

  assert.deepEqual(p.request('the first request to `tile.opentopomap.org`'), {
    which: 'first',
    filter: { kind: 'server', server: 'tile.opentopomap.org' },
  });
  assert.deepEqual(p.request('the last request for the elevation tile `12/2137/1445`'), {
    which: 'last',
    filter: { kind: 'tile', tiles: 'elevation', key: { z: 12, x: 2137, y: 1445 } },
  });
  assert.deepEqual(p.request('the first request for the search `eig`'), {
    which: 'first',
    filter: { kind: 'searches', text: 'eig' },
  });
  assert.throws(() => p.request('the second request to `photon.komoot.io`'), /is no \{request\}/);
});

test('3.3: counts, insets, accuracies, defects and text tolerances', () => {
  assert.deepEqual(p.count('no'), { kind: 'exactly', n: 0 });
  assert.deepEqual(p.count('exactly 2'), { kind: 'exactly', n: 2 });
  assert.deepEqual(p.count('at most 5'), { kind: 'at most', n: 5 });
  assert.deepEqual(p.count('at least 1'), { kind: 'at least', n: 1 });
  assert.throws(() => p.count('about 2'), /is no \{count\}/);
  assert.ok(p.countHolds(p.count('no'), 0));
  assert.ok(!p.countHolds(p.count('no'), 1));
  assert.ok(p.countHolds(p.count('at most 5'), 5));
  assert.ok(!p.countHolds(p.count('at most 5'), 6));
  assert.ok(p.countHolds(p.count('at least 1'), 1));
  assert.ok(!p.countHolds(p.count('at least 1'), 0));
  assert.ok(!p.countHolds(p.count('exactly 2'), 3));
  assert.deepEqual(p.insets('T 47 pt and B 34 pt'), { top: 47, bottom: 34, left: 0, right: 0 });
  assert.deepEqual(p.insets('L 10.5 pt'), { top: 0, bottom: 0, left: 10.5, right: 0 });
  assert.throws(() => p.insets('top 47 pt'), /is no \{insets\}/);
  assert.equal(p.accuracy('with an accuracy of 5.1 km'), 5100);
  assert.throws(() => p.accuracy('without an accuracy'), /is no \{accuracy\}/);
  assert.deepEqual(p.defect('an unreadable body'), { kind: 'unreadable-body' });
  assert.deepEqual(p.defect('an undecodable file'), { kind: 'undecodable-file' });
  assert.deepEqual(p.defect('an image of 256 × 256 px'), { kind: 'image-size', width: 256, height: 256 });
  assert.deepEqual(p.defect('a pixel of 500 m'), { kind: 'pixel-height', height: 500 });
  assert.deepEqual(p.textTolerance('with each time ±5 min'), { kind: 'time', value: 5 });
  assert.deepEqual(p.textTolerance('with each number ±1'), { kind: 'number', value: 1 });
  assert.deepEqual(p.textTolerance('with each number ±10 % of its value'), { kind: 'percent', value: 10 });
  assert.throws(() => p.textTolerance('roughly'), /is no \{text-tolerance\}/);
});

test('every type that the matcher reads from a step is read by its reader', () => {
  // One step per reader, as scenarios write them.
  const tolerance = call('`#details-altitude` shows `Altitude 568 m` with each number ±1');
  assert.deepEqual(p.textTolerance(p.arg(tolerance, 'text-tolerance')), { kind: 'number', value: 1 });
  assert.deepEqual(p.target(p.arg(tolerance, 'target')), { kind: 'id', id: 'details-altitude' });
  const reaches = call('the clock reaches 0.1 s after the first request for the search `eig`');
  assert.equal(p.instant(p.arg(reaches, 'instant')).kind, 'after');
  const launched = call('the app is launched showing 46.6863° N, 7.8632° E at map zoom 12.4');
  assert.deepEqual(p.position(p.arg(launched, 'position')), { lat: 46.6863, lon: 7.8632 });
  assert.equal(p.num(p.arg(launched, 'zoom')), 12.4);
  const now = call('the current time is 2025-03-30 01:59 UTC+1');
  assert.equal(p.datetime(p.arg(now, 'datetime')).time.offsetMin, 60);
});

test('a time of a zone is an instant, and one that occurs twice or never is refused', () => {
  const noon = p.wallInstant({ y: 2025, m: 12, d: 21 }, { h: 12, min: 0, s: 0, offsetMin: null }, 'Europe/Zurich');
  assert.equal(new Date(noon).toISOString(), '2025-12-21T11:00:00.000Z');
  const summer = p.wallInstant({ y: 2025, m: 6, d: 21 }, { h: 12, min: 0, s: 30, offsetMin: null }, 'Europe/Zurich');
  assert.equal(new Date(summer).toISOString(), '2025-06-21T10:00:30.000Z');
  const york = p.wallInstant({ y: 2025, m: 12, d: 21 }, { h: 23, min: 30, s: 0, offsetMin: null }, 'America/New_York');
  assert.equal(new Date(york).toISOString(), '2025-12-22T04:30:00.000Z');
  const kathmandu = p.wallInstant({ y: 2025, m: 1, d: 1 }, { h: 0, min: 0, s: 0, offsetMin: null }, 'Asia/Kathmandu');
  assert.equal(new Date(kathmandu).toISOString(), '2024-12-31T18:15:00.000Z');
  // With an offset the zone does not matter.
  const offset = p.wallInstant({ y: 2025, m: 10, d: 26 }, { h: 2, min: 30, s: 0, offsetMin: 120 }, 'Europe/Zurich');
  assert.equal(new Date(offset).toISOString(), '2025-10-26T00:30:00.000Z');
  const second = p.wallInstant({ y: 2025, m: 10, d: 26 }, { h: 2, min: 30, s: 0, offsetMin: 60 }, 'Europe/Zurich');
  assert.equal(new Date(second).toISOString(), '2025-10-26T01:30:00.000Z');
  // 02:30 is skipped on 30 March and repeated on 26 October 2025 in Zurich.
  assert.throws(
    () => p.wallInstant({ y: 2025, m: 3, d: 30 }, { h: 2, min: 30, s: 0, offsetMin: null }, 'Europe/Zurich'),
    /2025-03-30 02:30 occurs never in Europe\/Zurich/,
  );
  assert.throws(
    () => p.wallInstant({ y: 2025, m: 10, d: 26 }, { h: 2, min: 30, s: 0, offsetMin: null }, 'Europe/Zurich'),
    /2025-10-26 02:30 occurs twice in Europe\/Zurich/,
  );
  assert.deepEqual(p.localOf(noon, 'Europe/Zurich'), { y: 2025, m: 12, d: 21, h: 12, min: 0, s: 0 });
  assert.equal(p.offsetMinutes(noon, 'Europe/Zurich'), 60);
  assert.equal(p.offsetMinutes(summer, 'Europe/Zurich'), 120);
  assert.equal(p.offsetMinutes(noon, 'Asia/Kathmandu'), 345);
  assert.equal(p.offsetMinutes(noon, 'America/New_York'), -300);
});
