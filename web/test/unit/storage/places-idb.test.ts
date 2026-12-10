/** Saved places and saved answers in IndexedDB (SRCH-20, SRCH-29, WEB-10). */
import { IDBDatabase, IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { createIdbPlacesStore } from '../../../src/ports/places-idb';
import type { SavedAnswer, SavedPlace } from '../../../src/ports/storage';
import { savedAnswerKey, savedPlaceTitle } from '../../../src/ports/storage';
import { WorkTracker } from '../../world/idle';

const eiger: SavedPlace = {
  key: 'N31664302',
  name: 'Eiger',
  osmKey: 'natural',
  osmValue: 'peak',
  city: 'Grindelwald',
  state: 'Bern/Berne',
  countrycode: 'CH',
  lat: 46.5776321,
  lon: 8.0054694,
  receivedAt: 1000,
};

const answer = (text: string, places: SavedPlace[], receivedAt = 1000): SavedAnswer => ({
  text,
  lat: 46.7,
  lon: 7.9,
  receivedAt,
  places: places.map((p) => p.key),
});

describe('the IndexedDB store of saved places', () => {
  it('saves answers with their places, each place once, and reads them back', async () => {
    const work = new WorkTracker();
    const factory = new IDBFactory();
    const store = createIdbPlacesStore(() => factory, work);
    expect(await store.load()).toEqual({ places: [], answers: [] });
    expect(await store.saveAnswer(answer('eiger', [eiger]), [eiger])).toBe(true);
    const moved = { ...eiger, lat: 46.58, receivedAt: 2000 };
    expect(await store.saveAnswer(answer('eig', [moved], 2000), [moved])).toBe(true);
    expect(await store.saveAnswer(answer('nothing', []), [])).toBe(true);

    // Another page load reads the same database.
    const data = await createIdbPlacesStore(() => factory, work).load();
    expect(data.places).toEqual([moved]);
    expect(data.answers.map((a) => a.text).sort()).toEqual(['eig', 'eiger', 'nothing']);
    expect(data.answers.find((a) => a.text === 'eiger')).toEqual(answer('eiger', [eiger]));
    expect(work.count()).toBe(0);
  });

  it('SRCH-29: clears every place and answer', async () => {
    const store = createIdbPlacesStore(() => new IDBFactory(), new WorkTracker());
    await store.saveAnswer(answer('eiger', [eiger]), [eiger]);
    expect(await store.clear()).toBe('cleared');
    expect(await store.load()).toEqual({ places: [], answers: [] });
  });

  it('WEB-10: with storage refused, reads nothing, saves nothing and reports the clearing as done', async () => {
    const refused = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    const store = createIdbPlacesStore(refused, new WorkTracker());
    expect(await store.load()).toEqual({ places: [], answers: [] });
    expect(await store.saveAnswer(answer('eiger', [eiger]), [eiger])).toBe(false);
    expect(await store.clear()).toBe('cleared');
  });

  it('SRCH-29: reports a failed removal', async () => {
    const factory = new IDBFactory();
    const store = createIdbPlacesStore(() => factory, new WorkTracker());
    await store.saveAnswer(answer('eiger', [eiger]), [eiger]);
    // A transaction that cannot run: the database is gone from under the open connection.
    const spy = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('closing', 'InvalidStateError');
    });
    try {
      expect(await store.clear()).toBe('failed');
    } finally {
      spy.mockRestore();
    }
  });

  it('names an answer by its text and rounded crosshair, and a place by SRCH-12', () => {
    expect(savedAnswerKey('eiger', 46.7, 7.9)).toBe('eiger|46.7|7.9');
    expect(savedAnswerKey('x', -0, 0)).toBe('x|0.0|0.0');
    expect(savedPlaceTitle(eiger)).toBe('Eiger');
    const street = { key: 'W1', street: 'Eigerstrasse', lat: 0, lon: 0, receivedAt: 0 };
    expect(savedPlaceTitle(street)).toBe('Eigerstrasse');
    expect(savedPlaceTitle({ ...street, housenumber: '12' })).toBe('Eigerstrasse 12');
  });
});
