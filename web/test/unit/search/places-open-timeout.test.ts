/**
 * Review B11 (SRCH-29, WEB-10, architecture D58): when the browser never settles the opening of the
 * places database, the store counts storage as refused after OPEN_TIMEOUT_MS: `Clear saved places`
 * then reports `cleared` and the search loads no saved places, instead of waiting without end.
 */
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { OPEN_TIMEOUT_MS, createIdbPlacesStore } from '../../../src/ports/places-idb';
import { UNTRACKED_WORK } from '../../../src/ports/work';
import { simTime } from '../helpers';

/** A browser whose open requests never answer. */
const pendingForever = (): globalThis.IDBFactory =>
  ({ open: () => ({}) as IDBOpenDBRequest }) as unknown as globalThis.IDBFactory;

describe('a places database that never opens', () => {
  it('counts as refused storage after the timeout: cleared, and nothing loaded', async () => {
    const t = simTime();
    const store = createIdbPlacesStore(pendingForever, UNTRACKED_WORK, t.clock);
    let cleared: string | null = null;
    void store.clear().then((r) => (cleared = r));
    const loaded = store.load();
    await t.advance(OPEN_TIMEOUT_MS - 1);
    expect(cleared).toBeNull();
    await t.advance(1);
    expect(cleared).toBe('cleared');
    expect(await loaded).toEqual({ places: [], answers: [] });
  });

  it('a database that opens in time works as before', async () => {
    const t = simTime();
    const factory = new IDBFactory();
    const store = createIdbPlacesStore(() => factory, UNTRACKED_WORK, t.clock);
    const place = { key: 'N1', lat: 46.5, lon: 7.9, receivedAt: 1, name: 'Eiger' };
    expect(await store.saveAnswer({ text: 'eiger', lat: 46.5, lon: 7.9, receivedAt: 1, places: ['N1'] }, [place])).toBe(
      true,
    );
    expect((await store.load()).places.map((p) => p.key)).toEqual(['N1']);
    expect(await store.clear()).toBe('cleared');
    expect((await store.load()).places).toEqual([]);
    await t.advance(OPEN_TIMEOUT_MS);
    expect((await store.load()).places).toEqual([]);
  });
});
