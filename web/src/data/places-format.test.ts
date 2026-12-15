import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Place } from '../core/search.ts';
import { answerKey, fold, PLACE_DB, savedPlace, titleWords } from './places-format.ts';

test('the database: two stores, places by id and answers by key, each with its indexes', () => {
  assert.equal(PLACE_DB.name, 'sunshine');
  assert.equal(PLACE_DB.version, 1);
  assert.deepEqual(
    PLACE_DB.stores.map((s) => [s.name, s.keyPath]),
    [
      ['places', 'id'],
      ['answers', 'key'],
    ],
  );
  const [places, answers] = PLACE_DB.stores;
  assert.deepEqual(places?.indexes, [
    { name: 'words', keyPath: 'words', multiEntry: true },
    { name: 'savedAt', keyPath: 'savedAt' },
  ]);
  assert.deepEqual(answers?.indexes, [{ name: 'receivedAt', keyPath: 'receivedAt' }]);
});

test('every index of the database is a field of its record', () => {
  const place = savedPlace({ id: 'N1', title: 'Eiger', line: 'peak', position: { lat: 46, lon: 8 }, extent: null }, 5);
  const answer = { key: answerKey('eiger', { lat: 46.6, lon: 8 }), receivedAt: 5, placeIds: ['N1'] };
  const records: Record<string, object> = { places: place, answers: answer };
  for (const store of PLACE_DB.stores) {
    const record = records[store.name] as Record<string, unknown>;
    assert.ok(store.keyPath in record, `${store.name}.${store.keyPath}`);
    for (const index of store.indexes) assert.ok(index.keyPath in record, `${store.name}.${index.keyPath}`);
  }
});

test('the key of an answer: the bias to one decimal, then the text', () => {
  assert.equal(answerKey('eiger', { lat: 46.7, lon: 7.9 }), '46.7,7.9|eiger');
  assert.equal(answerKey('eiger', { lat: 46, lon: 8 }), '46.0,8.0|eiger');
  assert.equal(answerKey('kleine scheidegg', { lat: -33.5, lon: -70.3 }), '-33.5,-70.3|kleine scheidegg');
  assert.equal(answerKey('', { lat: 0, lon: 0 }), '0.0,0.0|');
});

test('the key of an answer is the same for the same rounded bias, however it was computed', () => {
  const key = answerKey('eig', { lat: 46.8, lon: 8.2 });
  assert.equal(answerKey('eig', { lat: 468 / 10, lon: 82 / 10 }), key);
  assert.equal(answerKey('eig', { lat: 0.1 * 468, lon: 0.1 * 82 }), key);
  assert.equal(answerKey('eig', { lat: 46.800000000000004, lon: 8.200000000000001 }), key);
  assert.equal(answerKey('x', { lat: -0, lon: -0 }), answerKey('x', { lat: 0, lon: 0 }));
  assert.equal(answerKey('x', { lat: -0.04, lon: 0.04 }), '0.0,0.0|x');
});

test('the key of an answer differs with the text and with the bias', () => {
  const keys = new Set([
    answerKey('eiger', { lat: 46.7, lon: 7.9 }),
    answerKey('eiger', { lat: 46.8, lon: 7.9 }),
    answerKey('eiger', { lat: 46.7, lon: 8 }),
    answerKey('eige', { lat: 46.7, lon: 7.9 }),
    answerKey('eiger', { lat: -46.7, lon: 7.9 }),
    answerKey('7.9|eiger', { lat: 46.7, lon: 46.7 }),
  ]);
  assert.equal(keys.size, 6);
});

test('fold ignores case and accents', () => {
  assert.equal(fold('Eiger'), 'eiger');
  assert.equal(fold('MÖNCH'), 'monch');
  assert.equal(fold('Mürren'), 'murren');
  assert.equal(fold('Zürich'), fold('ZURICH'));
  assert.equal(fold('Genève'), 'geneve');
  assert.equal(fold('Châtel-Saint-Denis'), 'chatel-saint-denis');
  assert.equal(fold('Škofja Loka'), 'skofja loka');
  assert.equal(fold('Piz Bernina · 4049 m'), 'piz bernina · 4049 m');
  assert.equal(fold(''), '');
});

test('fold gives one text for composed and decomposed letters', () => {
  assert.equal(fold('Mürren'), fold('Mürren'));
  assert.equal(fold('é'), 'e');
  assert.equal(fold('İstanbul'), 'istanbul');
});

test('fold leaves letters that are no accented letters', () => {
  assert.equal(fold('Straße'), 'straße');
  assert.equal(fold('Æsir'), 'æsir');
  assert.equal(fold('서울'), '서울');
});

test('fold is idempotent', () => {
  for (const text of ['Mürren', 'ÉCOLE', 'Škofja Loka', 'Straße', '서울', 'İstanbul', 'Aiguille du Midi']) {
    assert.equal(fold(fold(text)), fold(text), text);
  }
});

test('the words of a title: folded, each once, whole and in its runs of letters and digits', () => {
  assert.deepEqual(titleWords('Eiger'), ['eiger']);
  assert.deepEqual(titleWords('Kleine Scheidegg'), ['kleine', 'scheidegg']);
  assert.deepEqual(titleWords('  Piz   Bernina  '), ['piz', 'bernina']);
  assert.deepEqual(titleWords('Saint-Luc'), ['saint-luc', 'saint', 'luc']);
  assert.deepEqual(titleWords("L'Aiguille du Midi"), ["l'aiguille", 'l', 'aiguille', 'du', 'midi']);
  assert.deepEqual(titleWords('Mürren (BLM)'), ['murren', '(blm)', 'blm']);
  assert.deepEqual(titleWords('Bahnhofstrasse 12a'), ['bahnhofstrasse', '12a']);
  assert.deepEqual(titleWords('Berg Berg BERG'), ['berg']);
  assert.deepEqual(titleWords('Generated place 20000'), ['generated', 'place', '20000']);
  assert.deepEqual(titleWords(''), []);
  assert.deepEqual(titleWords(' · '), ['·']);
});

test('every word that a typed word may start is in the index, for either way of taking words', () => {
  const title = "Châtel-Saint-Denis, L'Etivaz";
  const words = titleWords(title);
  for (const typed of ['chatel', 'CHÂTEL-s', 'saint', 'denis', "l'et", 'etivaz', 'châtel-saint-denis,']) {
    const start = fold(typed);
    assert.ok(
      words.some((word) => word.startsWith(start)),
      typed,
    );
  }
});

test('a saved place is the place with its time and its words, as a record of its own', () => {
  const place: Place = {
    id: 'N31664302',
    title: 'Eiger Nordwand',
    line: 'peak · Grindelwald, Bern, CH',
    position: { lat: 46.57763, lon: 8.00547 },
    extent: [8, 46.6, 8.01, 46.5],
  };
  const saved = savedPlace(place, 1766314800000);
  assert.deepEqual(saved, { ...place, savedAt: 1766314800000, words: ['eiger', 'nordwand'] });
  assert.notEqual(saved.position, place.position);
  assert.notEqual(saved.extent, place.extent);
  assert.equal(savedPlace({ ...place, extent: null }, 0).extent, null);
  assert.deepEqual(JSON.parse(JSON.stringify(saved)), saved, 'a record is plain data');
});

test('a saved place carries nothing but its fields', () => {
  const place = {
    id: 'W1',
    title: 'Mönch',
    line: 'peak',
    position: { lat: 46.5, lon: 7.9, accuracy: 3 },
    extent: null,
    typed: 'monch',
  } as Place;
  assert.deepEqual(savedPlace(place, 7), {
    id: 'W1',
    title: 'Mönch',
    line: 'peak',
    position: { lat: 46.5, lon: 7.9 },
    extent: null,
    savedAt: 7,
    words: ['monch'],
  });
});
