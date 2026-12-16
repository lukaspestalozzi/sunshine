import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_KEPT,
  DEFAULT_SETTINGS,
  ENTRY_LABELS,
  entriesFromLabels,
  fromEntries,
  type Kept,
  label,
  SETTING_OPTIONS,
  type Settings,
  STORAGE_KEYS,
  STORAGE_PREFIX,
  storageKey,
  toEntries,
  valueOfLabel,
} from './settings-format.ts';

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

/** Every value of every setting, as [key, value]. */
const EVERY_VALUE = KEYS.flatMap((key) =>
  (SETTING_OPTIONS[key] as readonly Settings[keyof Settings][]).map((value) => [key, value] as const),
);

const rows = (...pairs: [setting: string, value: string][]) => pairs.map(([setting, value]) => ({ setting, value }));
const stored = (...pairs: [setting: string, value: string][]) => fromEntries(entriesFromLabels(rows(...pairs)));

test('the defaults are those of CFG-1, OVL-9 and a fresh install', () => {
  assert.deepEqual(DEFAULT_SETTINGS, {
    coordinates: 'decimal',
    keepScreenOn: false,
    startAt: 'last-view',
    overlayOpacity: 60,
    shadeResolution: 'normal',
    customCellPt: 2,
    customStepMin: 5,
    reuseSearches: '30-days',
    debugTimings: false,
    debugTiles: false,
    debugDayState: false,
    debugAgreement: false,
  });
  assert.deepEqual(DEFAULT_KEPT, { detailsExpanded: false, hintDismissed: false, lastView: null });
  for (const key of KEYS) {
    assert.ok((SETTING_OPTIONS[key] as readonly unknown[]).includes(DEFAULT_SETTINGS[key]), key);
  }
});

test('the defaults cannot be changed by a user of them', () => {
  assert.throws(() => {
    DEFAULT_SETTINGS.overlayOpacity = 20;
  }, TypeError);
  assert.throws(() => {
    DEFAULT_KEPT.hintDismissed = true;
  }, TypeError);
  assert.equal(DEFAULT_SETTINGS.overlayOpacity, 60);
});

test('no entry gives every default, in objects of their own', () => {
  const a = fromEntries({});
  assert.deepEqual(a, { settings: DEFAULT_SETTINGS, kept: DEFAULT_KEPT });
  a.settings.coordinates = 'lv95';
  a.kept.detailsExpanded = true;
  assert.deepEqual(fromEntries({}), { settings: DEFAULT_SETTINGS, kept: DEFAULT_KEPT });
});

test('every entry is one key with the prefix, and the store reads exactly these keys', () => {
  assert.equal(STORAGE_PREFIX, 'sunshine.');
  assert.equal(storageKey('coordinates'), 'sunshine.coordinates');
  assert.equal(storageKey('lastView'), 'sunshine.lastView');
  const all = toEntries(DEFAULT_SETTINGS, DEFAULT_KEPT);
  assert.deepEqual(Object.keys(all).sort(), [...STORAGE_KEYS].sort());
  assert.equal(STORAGE_KEYS.length, 15);
  assert.equal(new Set(STORAGE_KEYS).size, 15);
  for (const key of STORAGE_KEYS) assert.ok(key.startsWith(STORAGE_PREFIX), key);
});

test('every value of every setting comes back from its entry, alone', () => {
  for (const [key, value] of EVERY_VALUE) {
    const entries = toEntries({ [key]: value }, {});
    assert.deepEqual(Object.keys(entries), [storageKey(key)], `${key} ${value}`);
    assert.deepEqual(fromEntries(entries), { settings: { ...DEFAULT_SETTINGS, [key]: value }, kept: DEFAULT_KEPT });
  }
});

test('all settings and kept values together come back', () => {
  const settings: Settings = {
    coordinates: 'lv95',
    keepScreenOn: true,
    startAt: 'my-location',
    overlayOpacity: 90,
    shadeResolution: 'custom',
    customCellPt: 8,
    customStepMin: 30,
    reuseSearches: '365-days',
    debugTimings: true,
    debugTiles: true,
    debugDayState: true,
    debugAgreement: true,
  };
  const kept: Kept = { detailsExpanded: true, hintDismissed: true, lastView: { lat: -33.5, lon: -70.25, zoom: 12.4 } };
  assert.deepEqual(fromEntries(toEntries(settings, kept)), { settings, kept });
});

test('the kept values come back from their entries, each alone', () => {
  assert.deepEqual(fromEntries(toEntries({}, { detailsExpanded: true })).kept, {
    ...DEFAULT_KEPT,
    detailsExpanded: true,
  });
  assert.deepEqual(fromEntries(toEntries({}, { hintDismissed: true })).kept, { ...DEFAULT_KEPT, hintDismissed: true });
  const lastView = { lat: 46.6863, lon: 7.8632, zoom: 14 };
  assert.deepEqual(toEntries({}, { lastView }), { 'sunshine.lastView': '{"lat":46.6863,"lon":7.8632,"zoom":14}' });
  assert.deepEqual(fromEntries(toEntries({}, { lastView })).kept, { ...DEFAULT_KEPT, lastView });
  assert.deepEqual(toEntries({}, { lastView: null }), { 'sunshine.lastView': 'null' });
  assert.equal(fromEntries(toEntries({}, { lastView: null })).kept.lastView, null);
});

test('a value that is left out or undefined gets no entry', () => {
  assert.deepEqual(toEntries({}, {}), {});
  assert.deepEqual(toEntries({ coordinates: undefined }, { lastView: undefined, detailsExpanded: undefined }), {});
});

test('the last view is stored with its three numbers only', () => {
  const lastView = { lat: 1, lon: 2, zoom: 5, more: 'x' } as Kept['lastView'];
  assert.deepEqual(toEntries({}, { lastView }), { 'sunshine.lastView': '{"lat":1,"lon":2,"zoom":5}' });
});

test('an invalid value falls back to its default, each setting on its own (STATE-4)', () => {
  const other: Settings = {
    coordinates: 'dms',
    keepScreenOn: true,
    startAt: 'alps-overview',
    overlayOpacity: 20,
    shadeResolution: 'fast',
    customCellPt: 6,
    customStepMin: 15,
    reuseSearches: '1-hour',
    debugTimings: true,
    debugTiles: true,
    debugDayState: true,
    debugAgreement: true,
  };
  const good = toEntries(other, {
    detailsExpanded: true,
    hintDismissed: true,
    lastView: { lat: 46, lon: 8, zoom: 12 },
  });
  const invalid = ['', ' ', 'Furlongs', '{unreadable', 'null', '[]', '{}', '0', '1', '61', '60.0', ' 60', 'TRUE', 'on'];
  for (const key of KEYS) {
    for (const text of invalid) {
      if ((SETTING_OPTIONS[key] as readonly unknown[]).some((option) => String(option) === text)) continue;
      const got = fromEntries({ ...good, [storageKey(key)]: text });
      assert.deepEqual(got.settings, { ...other, [key]: DEFAULT_SETTINGS[key] }, `${key} = ${JSON.stringify(text)}`);
      assert.deepEqual(got.kept, {
        detailsExpanded: true,
        hintDismissed: true,
        lastView: { lat: 46, lon: 8, zoom: 12 },
      });
    }
    const missing = fromEntries({ ...good, [storageKey(key)]: null });
    assert.deepEqual(missing.settings, { ...other, [key]: DEFAULT_SETTINGS[key] }, `${key} missing`);
  }
});

test('an invalid kept value falls back on its own', () => {
  const good = toEntries({ coordinates: 'dms' }, { detailsExpanded: true, hintDismissed: true });
  for (const text of ['', 'yes', '1', 'expanded', 'null', '{unreadable']) {
    const a = fromEntries({ ...good, 'sunshine.detailsExpanded': text });
    assert.deepEqual(a.kept, { detailsExpanded: false, hintDismissed: true, lastView: null }, text);
    assert.equal(a.settings.coordinates, 'dms');
    const b = fromEntries({ ...good, 'sunshine.hintDismissed': text });
    assert.deepEqual(b.kept, { detailsExpanded: true, hintDismissed: false, lastView: null }, text);
  }
});

test('an invalid last view is none (VIEW-9)', () => {
  const invalid = [
    '',
    'null',
    '{unreadable',
    '"46,8,12"',
    '12',
    '[46,8,12]',
    '{}',
    '{"lat":46,"lon":8}',
    '{"lat":"46","lon":8,"zoom":12}',
    '{"lat":46,"lon":8,"zoom":"12"}',
    '{"lat":null,"lon":8,"zoom":12}',
    '{"lat":46,"lon":8,"zoom":25}',
    '{"lat":46,"lon":8,"zoom":17.01}',
    '{"lat":46,"lon":8,"zoom":4.99}',
    '{"lat":90.5,"lon":8,"zoom":12}',
    '{"lat":-91,"lon":8,"zoom":12}',
    '{"lat":46,"lon":180.5,"zoom":12}',
    '{"lat":46,"lon":-181,"zoom":12}',
    '{"lat":1e999,"lon":8,"zoom":12}',
  ];
  for (const text of invalid) {
    assert.equal(fromEntries({ 'sunshine.lastView': text }).kept.lastView, null, text);
  }
});

test("a last view at the limits of the zoom and beyond the map's latitude limit is kept as stored (EARTH-2)", () => {
  for (const view of [
    { lat: 89, lon: 8, zoom: 5 },
    { lat: -90, lon: -180, zoom: 17 },
    { lat: 90, lon: 180, zoom: 5 },
    { lat: 0, lon: 0, zoom: 12.4 },
  ]) {
    assert.deepEqual(fromEntries({ 'sunshine.lastView': JSON.stringify(view) }).kept.lastView, view);
  }
  const extra = fromEntries({ 'sunshine.lastView': '{"lat":46,"lon":8,"zoom":12,"bearing":3}' });
  assert.deepEqual(extra.kept.lastView, { lat: 46, lon: 8, zoom: 12 });
});

test('entries that are no text, and foreign entries, are ignored', () => {
  const odd = {
    'sunshine.coordinates': 5,
    'sunshine.keepScreenOn': true,
    'sunshine.lastView': { lat: 46, lon: 8, zoom: 12 },
    'sunshine.unknown': 'x',
    coordinates: 'lv95',
    toString: 'lv95',
  } as unknown as Record<string, string | null>;
  assert.deepEqual(fromEntries(odd), { settings: DEFAULT_SETTINGS, kept: DEFAULT_KEPT });
  const inherited = Object.create({ 'sunshine.coordinates': 'lv95' }) as Record<string, string | null>;
  assert.equal(fromEntries(inherited).settings.coordinates, 'decimal');
});

test('the labels of CFG-1, for every value of every setting', () => {
  const texts = (key: keyof Settings) =>
    (SETTING_OPTIONS[key] as readonly Settings[keyof Settings][]).map((value) => label(key, value));
  assert.deepEqual(texts('coordinates'), ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95']);
  assert.deepEqual(texts('keepScreenOn'), ['off', 'on']);
  assert.deepEqual(texts('startAt'), ['Last view', 'My location', 'Alps overview']);
  assert.deepEqual(texts('overlayOpacity'), ['20 %', '30 %', '40 %', '50 %', '60 %', '70 %', '80 %', '90 %']);
  assert.deepEqual(texts('shadeResolution'), ['Fast', 'Normal', 'Detailed', 'Custom']);
  assert.deepEqual(texts('customCellPt'), ['1 pt', '2 pt', '3 pt', '4 pt', '5 pt', '6 pt', '7 pt', '8 pt']);
  assert.deepEqual(texts('customStepMin'), ['5 min', '10 min', '15 min', '20 min', '30 min']);
  assert.deepEqual(texts('reuseSearches'), ['1 hour', '1 day', '7 days', '30 days', '365 days']);
  for (const key of ['debugTimings', 'debugTiles', 'debugDayState', 'debugAgreement'] as const) {
    assert.deepEqual(texts(key), ['off', 'on']);
  }
});

test('the labels in the other direction', () => {
  for (const [key, value] of EVERY_VALUE) {
    assert.equal(valueOfLabel(key, label(key, value)), value, `${key} ${value}`);
  }
  assert.equal(valueOfLabel('coordinates', 'decimal'), undefined);
  assert.equal(valueOfLabel('coordinates', 'Furlongs'), undefined);
  assert.equal(valueOfLabel('overlayOpacity', '60'), undefined);
  assert.equal(valueOfLabel('overlayOpacity', '60%'), undefined);
  assert.equal(valueOfLabel('overlayOpacity', '95 %'), undefined);
  assert.equal(valueOfLabel('keepScreenOn', 'On'), undefined);
});

test('a label of a value that the setting does not have throws', () => {
  assert.throws(() => label('overlayOpacity', 65 as Settings['overlayOpacity']), RangeError);
  assert.throws(() => label('coordinates', 'fast'), RangeError);
  assert.throws(() => label('keepScreenOn', 'true' as unknown as boolean), RangeError);
});

test('the entry labels are those of CFG-1 and of step 33', () => {
  assert.deepEqual(ENTRY_LABELS, {
    coordinates: 'Coordinates',
    keepScreenOn: 'Keep screen on',
    startAt: 'Start at',
    overlayOpacity: 'Overlay opacity',
    shadeResolution: 'Shade resolution',
    customCellPt: 'Sun & shade cell',
    customStepMin: 'Sun & shade step',
    reuseSearches: 'Reuse searches for',
    debugTimings: 'Timings',
    debugTiles: 'Tiles',
    debugDayState: 'Day state',
    debugAgreement: 'Agreement check',
  });
});

test('step 33: every setting by its label and every value as the page shows it', () => {
  for (const [key, value] of EVERY_VALUE) {
    const entries = entriesFromLabels(rows([ENTRY_LABELS[key], label(key, value)]));
    assert.deepEqual(entries, toEntries({ [key]: value }, {}), `${key} ${value}`);
  }
});

test('step 33: the rows that the scenarios write', () => {
  const got = stored(
    ['Coordinates', 'Degrees, minutes, seconds'],
    ['Keep screen on', 'on'],
    ['Start at', 'My location'],
    ['Overlay opacity', '20 %'],
    ['Shade resolution', 'Custom'],
    ['Sun & shade cell', '8 pt'],
    ['Sun & shade step', '30 min'],
    ['Reuse searches for', '365 days'],
    ['Timings', 'on'],
    ['Tiles', 'on'],
    ['Day state', 'on'],
    ['Agreement check', 'on'],
    ['Last view', '46.6863° N, 7.8632° E at map zoom 14'],
    ['Details', 'expanded'],
    ['First-run hint', 'dismissed'],
  );
  assert.deepEqual(got.settings, {
    coordinates: 'dms',
    keepScreenOn: true,
    startAt: 'my-location',
    overlayOpacity: 20,
    shadeResolution: 'custom',
    customCellPt: 8,
    customStepMin: 30,
    reuseSearches: '365-days',
    debugTimings: true,
    debugTiles: true,
    debugDayState: true,
    debugAgreement: true,
  });
  assert.deepEqual(got.kept, {
    detailsExpanded: true,
    hintDismissed: true,
    lastView: { lat: 46.6863, lon: 7.8632, zoom: 14 },
  });
});

test('step 33: the kept values in both states, and the row of step 35', () => {
  assert.deepEqual(entriesFromLabels(rows(['Details', 'expanded'])), { 'sunshine.detailsExpanded': 'true' });
  assert.deepEqual(entriesFromLabels(rows(['Details', 'collapsed'])), { 'sunshine.detailsExpanded': 'false' });
  assert.deepEqual(entriesFromLabels(rows(['First-run hint', 'dismissed'])), { 'sunshine.hintDismissed': 'true' });
  assert.deepEqual(entriesFromLabels(rows(['First-run hint', 'not dismissed'])), { 'sunshine.hintDismissed': 'false' });
  assert.deepEqual(
    entriesFromLabels(rows(['First-run hint', 'dismissed'])),
    toEntries({}, { hintDismissed: true }),
    'step 35 and step 52 write the same entry',
  );
});

test('step 33: a last view by coordinates, in every hemisphere, and by a named position', () => {
  const view = (text: string) => stored(['Last view', text]).kept.lastView;
  assert.deepEqual(view('46.6863° N, 7.8632° E at map zoom 12'), { lat: 46.6863, lon: 7.8632, zoom: 12 });
  assert.deepEqual(view('33.5° S, 70.25° W at map zoom 12.4'), { lat: -33.5, lon: -70.25, zoom: 12.4 });
  assert.deepEqual(view('-33.5° N, −70.25° E at map zoom 5'), { lat: -33.5, lon: -70.25, zoom: 5 });
  assert.deepEqual(view('Interlaken at map zoom 12'), { lat: 46.6863, lon: 7.8632, zoom: 12 });
  assert.deepEqual(view('Lauterbrunnen at map zoom 13'), { lat: 46.5935, lon: 7.9091, zoom: 13 });
  assert.deepEqual(view('the Alps overview at map zoom 10'), { lat: 46.8182, lon: 8.2275, zoom: 10 });
  assert.deepEqual(view('Viganella church at map zoom 17'), { lat: 46.0519, lon: 8.1939, zoom: 17 });
  assert.equal(view('46.6863° N, 7.8632° E at map zoom 25'), null, 'a zoom that the map does not have (VIEW-9)');
  assert.deepEqual(entriesFromLabels(rows(['Last view', '46.6863° N, 7.8632° E at map zoom 25'])), {
    'sunshine.lastView': '{"lat":46.6863,"lon":7.8632,"zoom":25}',
  });
});

test('step 33: every named position of the vocabulary is known, with its coordinates', () => {
  const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const json = execFileSync(process.execPath, [path.join(repository, 'tools', 'spec', 'vocabulary.mjs'), '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const named = (JSON.parse(json) as { namedPositions: { name: string; latitude: string; longitude: string }[] })
    .namedPositions;
  assert.ok(named.length >= 12);
  for (const { name, latitude, longitude } of named) {
    const byName = stored(['Last view', `${name} at map zoom 12`]).kept.lastView;
    const byCoordinates = stored(['Last view', `${latitude}, ${longitude} at map zoom 12`]).kept.lastView;
    assert.notEqual(byName, null, name);
    assert.deepEqual(byName, byCoordinates, name);
  }
});

test('step 33: a value that is not allowed is stored as written and reads as the default', () => {
  assert.deepEqual(entriesFromLabels(rows(['Coordinates', 'Furlongs'])), { 'sunshine.coordinates': 'Furlongs' });
  assert.equal(stored(['Coordinates', 'Furlongs']).settings.coordinates, 'decimal');
  assert.deepEqual(entriesFromLabels(rows(['Overlay opacity', '95 %'])), { 'sunshine.overlayOpacity': '95 %' });
  assert.equal(stored(['Overlay opacity', '95 %']).settings.overlayOpacity, 60);
  assert.deepEqual(entriesFromLabels(rows(['Details', 'half'])), { 'sunshine.detailsExpanded': 'half' });
  assert.deepEqual(entriesFromLabels(rows(['Last view', 'somewhere'])), { 'sunshine.lastView': 'somewhere' });
  assert.equal(stored(['Last view', 'somewhere']).kept.lastView, null);
  assert.equal(stored(['Last view', 'Atlantis at map zoom 12']).kept.lastView, null);
});

test('step 33: unreadable stores a value that cannot be read, and only that value falls back', () => {
  for (const key of KEYS) {
    const others = KEYS.filter((k) => k !== key).map(
      (k) => [ENTRY_LABELS[k], label(k, SETTING_OPTIONS[k].at(-1) as Settings[keyof Settings])] as [string, string],
    );
    const got = stored([ENTRY_LABELS[key], 'unreadable'], ...others);
    for (const k of KEYS) {
      const expected = k === key ? DEFAULT_SETTINGS[k] : SETTING_OPTIONS[k].at(-1);
      assert.equal(got.settings[k], expected, `${k} while ${key} is unreadable`);
    }
  }
  const kept = stored(['Last view', 'unreadable'], ['Details', 'unreadable'], ['First-run hint', 'unreadable']);
  assert.deepEqual(kept.kept, DEFAULT_KEPT);
  const one = stored(['Last view', 'unreadable'], ['Details', 'expanded'], ['Sun & shade cell', 'unreadable']);
  assert.deepEqual(one.kept, { detailsExpanded: true, hintDismissed: false, lastView: null });
  assert.equal(one.settings.customCellPt, 2);
});

test('step 33: a later row of the same setting replaces the earlier one', () => {
  assert.equal(
    stored(['Shade resolution', 'Fast'], ['Shade resolution', 'Detailed']).settings.shadeResolution,
    'detailed',
  );
});

test('step 33: a setting that the website does not have is an error', () => {
  assert.throws(() => entriesFromLabels(rows(['Browsed tiles limit', '128 MiB'])), /Browsed tiles limit/);
  assert.throws(() => entriesFromLabels(rows(['coordinates', 'Decimal'])), /coordinates/);
  assert.throws(() => entriesFromLabels(rows(['toString', 'x'])), /toString/);
  assert.deepEqual(entriesFromLabels([]), {});
});
