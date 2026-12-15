import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppContext } from '../app/context.ts';
import { matchesTyped, type Place } from '../core/search.ts';
import type { LatLon } from '../core/types.ts';
import { createFakePlatform, type FakePlatform, type FakeStorage } from '../platform/testing.ts';
import { createPlaceStore, MAX_SAVED, PlaceIndex, type PlaceStore } from './places.ts';
import { answerKey, PLACE_DB, type SavedAnswer, type SavedPlace, savedPlace } from './places-format.ts';

const INTERLAKEN: LatLon = { lat: 46.6863, lon: 7.8632 };

function place(id: string, title: string, lat = 46.6, lon = 7.9, extent: Place['extent'] = null): Place {
  return { id, title, line: 'peak', position: { lat, lon }, extent };
}

function setup(options: { storage?: FakeStorage; storageRefused?: boolean } = {}): {
  p: FakePlatform;
  store: PlaceStore;
} {
  const p = createFakePlatform(options);
  return { p, store: createPlaceStore({ platform: p } as unknown as AppContext) };
}

/** Writes records into the fake browser's database, as the harness does before a launch. */
async function preload(p: FakePlatform, places: readonly SavedPlace[], answers: readonly SavedAnswer[]): Promise<void> {
  const db = (await p.db.open(PLACE_DB))!;
  for (let i = 0; i < places.length; i += 5000) await db.put('places', places.slice(i, i + 5000));
  for (let i = 0; i < answers.length; i += 5000) await db.put('answers', answers.slice(i, i + 5000));
}

const titles = (places: readonly Place[]): string[] => places.map((x) => x.title);

test('an answer is saved with its places, once per map object, and read back in its order', async () => {
  const { p, store } = setup();
  const eiger = place('N1', 'Eiger', 46.57763, 8.00547);
  const street = place('W2', 'Eigerstrasse', 46.68377, 7.84393);
  const key = answerKey('eig', { lat: 46.7, lon: 7.9 });
  await store.saveAnswer(key, [eiger, street, eiger], 1000);
  assert.deepEqual(await store.counts(), { places: 2, answers: 1 });
  const saved = await store.answer(key);
  assert.deepEqual(saved?.answer, { key, receivedAt: 1000, placeIds: ['N1', 'W2'] });
  assert.deepEqual(titles(saved?.places ?? []), ['Eiger', 'Eigerstrasse']);
  assert.deepEqual(saved?.places[0], savedPlace(eiger, 1000));
  assert.equal(await store.answer(answerKey('eiger', { lat: 46.7, lon: 7.9 })), null);
  // A second answer that holds the same map object saves it once, as new.
  await store.saveAnswer(answerKey('eiger', { lat: 46.7, lon: 7.9 }), [eiger], 2000);
  assert.deepEqual(await store.counts(), { places: 2, answers: 2 });
  assert.equal((await store.answer(key))?.places[0]?.savedAt, 2000);
  assert.equal(p.busy.count(), 0);
});

test('an empty answer is saved too', async () => {
  const { store } = setup();
  const key = answerKey('zermatt', { lat: 46.7, lon: 7.9 });
  await store.saveAnswer(key, [], 5);
  assert.deepEqual(await store.answer(key), { answer: { key, receivedAt: 5, placeIds: [] }, places: [] });
  assert.deepEqual(await store.counts(), { places: 0, answers: 1 });
});

test('saved places match when every typed word starts a word of the title, in any order, ignoring case and accents', async () => {
  const { store } = setup();
  await store.saveAnswer(
    'k',
    [
      place('N81', 'Kleine Scheidegg'),
      place('N82', 'Grosse Scheidegg'),
      place('N71', 'Mürren'),
      place('N91', 'Murten'),
      place('N5', 'Saint-Luc'),
    ],
    1,
  );
  const m = async (typed: string): Promise<string[]> => titles(await store.matching(typed, 10)).sort();
  assert.deepEqual(await m('sch kl'), ['Kleine Scheidegg']);
  assert.deepEqual(await m('scheidegg'), ['Grosse Scheidegg', 'Kleine Scheidegg']);
  assert.deepEqual(await m('eidegg'), []);
  assert.deepEqual(await m('kleine gr'), []);
  assert.deepEqual(await m('MUR'), ['Murten', 'Mürren']);
  assert.deepEqual(await m('mürt'), ['Murten']);
  assert.deepEqual(await m('  luc  '), ['Saint-Luc']);
  assert.deepEqual(await m('saint-l'), ['Saint-Luc']);
  assert.deepEqual(await m('   '), []);
  assert.deepEqual(await m(''), []);
});

test('with a centre the matches come nearest first, at most the limit', async () => {
  const { store } = setup();
  await store.saveAnswer(
    'k',
    [
      place('N1', 'Eiger', 46.57763, 8.00547),
      place('W2', 'Eigerstrasse', 46.68377, 7.84393),
      place('N3', 'Eigerweg', 46.6863, 7.8633),
    ],
    1,
  );
  assert.deepEqual(titles(await store.matching('eig', 10, INTERLAKEN)), ['Eigerweg', 'Eigerstrasse', 'Eiger']);
  assert.deepEqual(titles(await store.matching('eig', 2, INTERLAKEN)), ['Eigerweg', 'Eigerstrasse']);
  const grindelwald = { lat: 46.6242, lon: 8.0414 };
  assert.deepEqual(titles(await store.matching('eig', 10, grindelwald)), ['Eiger', 'Eigerweg', 'Eigerstrasse']);
});

test('the saved places of an earlier page load are found, and saving goes on beside them', async () => {
  const first = setup();
  await first.store.saveAnswer('a', [place('N1', 'Eiger')], 1);
  const second = setup({ storage: first.p.storage });
  assert.deepEqual(titles(await second.store.matching('eig', 10)), ['Eiger']);
  await second.store.saveAnswer('b', [place('N2', 'Eigerwand')], 2);
  assert.deepEqual(titles(await second.store.matching('eig', 10)).sort(), ['Eiger', 'Eigerwand']);
  const third = setup({ storage: first.p.storage });
  assert.deepEqual(titles(await third.store.matching('eig', 10)).sort(), ['Eiger', 'Eigerwand']);
});

test('calls run in their order: a match made while an answer is saved sees the whole answer', async () => {
  const { store } = setup();
  const saving = store.saveAnswer('a', [place('N1', 'Eiger'), place('N2', 'Eigerwand')], 1);
  const found = store.matching('eig', 10);
  await saving;
  assert.deepEqual(titles(await found).sort(), ['Eiger', 'Eigerwand']);
});

test('clear removes every place and answer in one call; a failed clear keeps them', async () => {
  const { p, store } = setup();
  await store.saveAnswer('a', [place('N1', 'Eiger')], 1);
  p.db.failClear = true;
  assert.deepEqual(await store.clear(), { ok: false });
  assert.deepEqual(await store.counts(), { places: 1, answers: 1 });
  assert.deepEqual(titles(await store.matching('eiger', 10)), ['Eiger']);
  p.db.failClear = false;
  assert.deepEqual(await store.clear(), { ok: true });
  assert.deepEqual(await store.counts(), { places: 0, answers: 0 });
  assert.deepEqual(await store.matching('eiger', 10), []);
  assert.equal(await store.answer('a'), null);
});

test('where the browser refuses storage nothing is saved, nothing is found and clearing succeeds', async () => {
  const { store } = setup({ storageRefused: true });
  await store.saveAnswer('a', [place('N1', 'Eiger')], 1);
  assert.deepEqual(await store.matching('eiger', 10), []);
  assert.equal(await store.answer('a'), null);
  assert.deepEqual(await store.counts(), { places: 0, answers: 0 });
  assert.deepEqual(await store.clear(), { ok: true });
});

test('a write that fails saves nothing and changes no match', async () => {
  const { p, store } = setup();
  await store.saveAnswer('a', [place('N1', 'Eiger')], 1);
  p.db.failWrites = true;
  await store.saveAnswer('b', [place('N2', 'Eigerwand')], 2);
  assert.deepEqual(titles(await store.matching('eig', 10)), ['Eiger']);
  assert.equal(await store.answer('b'), null);
});

function generated(n: number, newestAt: number): { places: SavedPlace[]; answers: SavedAnswer[] } {
  const places: SavedPlace[] = [];
  const answers: SavedAnswer[] = [];
  for (let i = 0; i < n; i++) {
    const at = newestAt - (n - 1 - i) * 1000;
    places.push(savedPlace(place(`N${9_000_000_000 + i + 1}`, `Generated place ${i + 1}`, 46, 8), at));
    answers.push({ key: answerKey(`generated ${i + 1}`, { lat: 46.8, lon: 8.2 }), receivedAt: at, placeIds: [] });
  }
  return { places, answers };
}

test('beyond 20 000 places and answers the ones saved longest ago are removed (FIND-5)', async () => {
  const { p, store } = setup();
  const now = 100_000_000_000;
  const { places, answers } = generated(MAX_SAVED, now - 86_400_000);
  await preload(p, places, answers);
  assert.deepEqual(titles(await store.matching('generated place 1', 1)), ['Generated place 1']);
  const key = answerKey('eiger', { lat: 46.7, lon: 7.9 });
  await store.saveAnswer(key, [place('N1', 'Eiger', 46.57763, 8.00547)], now);
  assert.deepEqual(await store.counts(), { places: MAX_SAVED, answers: MAX_SAVED });
  const records = p.storage.db.get('sunshine')!;
  assert.equal(records.get('places')!.has('N9000000001'), false);
  assert.equal(records.get('places')!.has('N9000000002'), true);
  assert.equal(records.get('places')!.has('N1'), true);
  assert.equal(records.get('answers')!.has(answerKey('generated 1', { lat: 46.8, lon: 8.2 })), false);
  assert.equal(records.get('answers')!.has(answerKey('generated 2', { lat: 46.8, lon: 8.2 })), true);
  assert.equal(records.get('answers')!.has(key), true);
  // The removed place is no match any more; the others are.
  assert.deepEqual(titles(await store.matching('generated place 1', 30_000)).includes('Generated place 1'), false);
  assert.deepEqual(titles(await store.matching('generated place 2', 1)), ['Generated place 2']);
  assert.deepEqual(titles(await store.matching('eiger', 10)), ['Eiger']);
});

test('20 000 saved places are matched within one frame (BUDGET-4)', async () => {
  const { p, store } = setup();
  const { places } = generated(MAX_SAVED, 1_000_000_000);
  await preload(p, places, []);
  // The first call reads the database once; a changed text is then matched in memory.
  await store.matching('generated', 10, INTERLAKEN);
  const index = new PlaceIndex();
  for (const record of places) index.add(record);
  // Each text's best of 15 runs: what the code takes, without the pauses that other work on the machine causes.
  const texts = ['generated', 'generated place', 'place 19', 'gen 2', 'nothing'];
  for (const typed of texts) {
    let best = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 15; run++) {
      const start = performance.now();
      index.matching(typed, 10, INTERLAKEN);
      best = Math.min(best, performance.now() - start);
    }
    assert.ok(best < 16, `matching \`${typed}\` among 20 000 places took ${best.toFixed(1)} ms`);
  }
  assert.equal(index.matching('generated', 10, INTERLAKEN).length, 10);
  assert.equal(index.matching('place 19', MAX_SAVED).length, 1111);
  // Through the store, with its queue and the fake database's turn.
  assert.equal((await store.matching('generated place', 10, INTERLAKEN)).length, 10);
});

test('the index finds exactly what matchesTyped of core/search.ts matches', () => {
  const all = [
    'Kleine Scheidegg',
    'Grosse Scheidegg',
    'Mürren',
    'Murten',
    'Saint-Luc',
    "L'Aiguille du Midi",
    'Bahnhof Interlaken Ost',
    'Ober Gabelhorn',
    'Straße 12',
    'ÉCOLE',
  ].map((title, i) => place(`N${i}`, title));
  const index = new PlaceIndex();
  for (const p of all) index.add(savedPlace(p, 1));
  for (const typed of [
    'sch',
    'kl sch',
    'mur',
    'MÜR',
    'luc',
    'saint-l',
    'aig',
    "l'a",
    'ost inter',
    'strasse',
    'stra',
    'ecole',
    'o',
    'x',
    'gabel ober',
  ]) {
    const expected = all.filter((p) => matchesTyped(p, typed)).map((p) => p.id);
    const got = index.matching(typed, 100).map((p) => p.id);
    assert.deepEqual(got.sort(), expected.sort(), typed);
  }
});

test('the index forgets a removed place and its words', () => {
  const index = new PlaceIndex();
  index.add(savedPlace(place('N1', 'Eiger'), 1));
  index.add(savedPlace(place('N2', 'Eigerwand'), 1));
  index.add(savedPlace(place('N1', 'Mönch'), 2));
  assert.deepEqual(titles(index.matching('eig', 10)), ['Eigerwand']);
  assert.deepEqual(titles(index.matching('monch', 10)), ['Mönch']);
  index.remove('N2');
  index.remove('N9');
  assert.deepEqual(index.matching('eig', 10), []);
  assert.equal(index.size, 1);
});
