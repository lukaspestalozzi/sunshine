import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { createFakePlatform, type FakeStorage } from '../platform/testing.ts';
import { createSettingsStore, type SettingsStore } from './settings.ts';
import { DEFAULT_KEPT, DEFAULT_SETTINGS, entriesFromLabels, storageKey, toEntries } from './settings-format.ts';

function storeOf(storage: FakeStorage, options: { refused?: boolean; failReads?: boolean } = {}): SettingsStore {
  const platform = createFakePlatform({ storage, storageRefused: options.refused === true });
  if (options.failReads === true) platform.kv.failReads = true;
  return createSettingsStore({ platform } as unknown as AppContext);
}

const empty = (): FakeStorage => ({ kv: new Map(), db: new Map() });

test('a fresh install has every default (CFG-1, STATE-4)', () => {
  const store = storeOf(empty());
  assert.deepEqual(store.values.value, DEFAULT_SETTINGS);
  assert.deepEqual(store.kept.value, DEFAULT_KEPT);
  assert.equal(store.unsaved, false);
});

test('the stored values are read when the store is built (STATE-4)', () => {
  const storage = empty();
  const entries = entriesFromLabels([
    { setting: 'Coordinates', value: 'Degrees, minutes, seconds' },
    { setting: 'Overlay opacity', value: '80 %' },
    { setting: 'Tiles', value: 'on' },
    { setting: 'Details', value: 'expanded' },
    { setting: 'Last view', value: 'Lauterbrunnen at map zoom 13' },
  ]);
  for (const [k, v] of Object.entries(entries)) storage.kv.set(k, v);
  const store = storeOf(storage);
  assert.equal(store.values.value.coordinates, 'dms');
  assert.equal(store.values.value.overlayOpacity, 80);
  assert.equal(store.values.value.debugTiles, true);
  assert.equal(store.values.value.debugTimings, false);
  assert.equal(store.kept.value.detailsExpanded, true);
  assert.deepEqual(store.kept.value.lastView, { lat: 46.5935, lon: 7.9091, zoom: 13 });
});

test('an invalid or unreadable value falls back on its own (STATE-4)', () => {
  const storage = empty();
  const entries = entriesFromLabels([
    { setting: 'Coordinates', value: 'Furlongs' },
    { setting: 'Overlay opacity', value: 'unreadable' },
    { setting: 'Shade resolution', value: 'Fast' },
    { setting: 'Last view', value: 'unreadable' },
    { setting: 'Sun & shade cell', value: 'unreadable' },
    { setting: 'Sun & shade step', value: '15 min' },
  ]);
  for (const [k, v] of Object.entries(entries)) storage.kv.set(k, v);
  const store = storeOf(storage);
  assert.equal(store.values.value.coordinates, 'decimal');
  assert.equal(store.values.value.overlayOpacity, 60);
  assert.equal(store.values.value.shadeResolution, 'fast');
  assert.equal(store.values.value.customCellPt, 2);
  assert.equal(store.values.value.customStepMin, 15);
  assert.equal(store.kept.value.lastView, null);
});

test('storage that cannot be read gives every default, and changes are still saved where writing works', () => {
  const storage = empty();
  for (const [k, v] of Object.entries(toEntries({ coordinates: 'lv95' }, { hintDismissed: true }))) {
    storage.kv.set(k, v);
  }
  const store = storeOf(storage, { failReads: true });
  assert.deepEqual(store.values.value, DEFAULT_SETTINGS);
  assert.deepEqual(store.kept.value, DEFAULT_KEPT);
  store.set('startAt', 'alps-overview');
  assert.equal(storage.kv.get(storageKey('startAt')), 'alps-overview');
});

test('a change takes effect at once and is saved in its own entry (CFG-1, STATE-4)', () => {
  const storage = empty();
  const store = storeOf(storage);
  store.set('coordinates', 'dms');
  store.set('keepScreenOn', true);
  store.set('overlayOpacity', 30);
  store.set('customStepMin', 20);
  store.keep('hintDismissed', true);
  store.keep('lastView', { lat: 46.6863, lon: 7.8632, zoom: 12 });
  assert.equal(store.values.value.coordinates, 'dms');
  assert.equal(store.values.value.overlayOpacity, 30);
  assert.equal(store.kept.value.hintDismissed, true);
  assert.equal(storage.kv.get('sunshine.coordinates'), 'dms');
  assert.equal(storage.kv.get('sunshine.keepScreenOn'), 'true');
  assert.equal(storage.kv.get('sunshine.overlayOpacity'), '30');
  assert.equal(storage.kv.get('sunshine.customStepMin'), '20');
  assert.equal(storage.kv.get('sunshine.hintDismissed'), 'true');
  // A restart reads them again (KEEP-1).
  const again = storeOf(storage);
  assert.deepEqual(again.values.value, { ...store.values.value });
  assert.deepEqual(again.kept.value, { ...store.kept.value });
  again.keep('lastView', null);
  assert.equal(storeOf(storage).kept.value.lastView, null);
});

test('an unchanged value keeps its signal, and a change makes a new value object', () => {
  const store = storeOf(empty());
  const before = store.values.value;
  store.set('coordinates', 'decimal');
  assert.equal(store.values.value, before);
  store.set('coordinates', 'lv95');
  assert.notEqual(store.values.value, before);
  assert.equal(before.coordinates, 'decimal');
});

test('setting an unchanged value overwrites an invalid stored entry', () => {
  const storage = empty();
  storage.kv.set('sunshine.coordinates', 'Furlongs');
  const store = storeOf(storage);
  store.set('coordinates', 'decimal');
  assert.equal(storage.kv.get('sunshine.coordinates'), 'decimal');
});

test('a value that the setting does not have is refused', () => {
  const store = storeOf(empty());
  assert.throws(() => store.set('overlayOpacity', 65 as 60), RangeError);
  assert.equal(store.values.value.overlayOpacity, 60);
});

test('where the browser refuses storage everything works and nothing is saved (STATE-4)', () => {
  const storage = empty();
  const store = storeOf(storage, { refused: true });
  assert.equal(store.unsaved, true);
  store.set('coordinates', 'dms');
  store.keep('hintDismissed', true);
  assert.equal(store.values.value.coordinates, 'dms');
  assert.equal(store.kept.value.hintDismissed, true);
  assert.equal(storage.kv.size, 0);
  assert.deepEqual(storeOf(storage, { refused: true }).values.value, DEFAULT_SETTINGS);
});
