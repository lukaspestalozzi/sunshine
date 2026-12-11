/**
 * Review B11 and the review of pull request #39 (SRCH-29, WEB-10, architecture D65): when the browser
 * has not opened the places database after OPEN_TIMEOUT_MS, the search goes on without saved places
 * and `Clear saved places` reports `failed`, instead of waiting without end. A slow open is no
 * refusal: the places may still be there, and an open that succeeds later shows them again.
 */
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { OPEN_TIMEOUT_MS, createIdbPlacesStore } from '../../../src/ports/places-idb';
import { UNTRACKED_WORK } from '../../../src/ports/work';
import { simTime } from '../helpers';

/** A browser whose open requests never answer. */
const pendingForever = (): globalThis.IDBFactory =>
  ({ open: () => ({}) as IDBOpenDBRequest }) as unknown as globalThis.IDBFactory;

type Handler = (() => void) | null;

/** A browser that answers the first open only when the test lets it, with a real database behind. */
function slowFirstOpen(real: IDBFactory) {
  let answer: (() => void) | null = null;
  let first = true;
  const open = (name: string, version?: number): IDBOpenDBRequest => {
    if (!first) return real.open(name, version);
    first = false;
    const held: { result: unknown; error: unknown; onupgradeneeded: Handler; onsuccess: Handler; onerror: Handler } = {
      result: undefined,
      error: null,
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
    };
    answer = () => {
      const request = real.open(name, version);
      request.onupgradeneeded = () => {
        held.result = request.result;
        held.onupgradeneeded?.();
      };
      request.onsuccess = () => {
        held.result = request.result;
        held.onsuccess?.();
      };
      request.onerror = () => {
        held.error = request.error;
        held.onerror?.();
      };
    };
    return held as unknown as IDBOpenDBRequest;
  };
  return {
    factory: () => ({ open }) as unknown as globalThis.IDBFactory,
    answer: () => answer?.(),
  };
}

const EIGER = { key: 'N1', lat: 46.5, lon: 7.9, receivedAt: 1, name: 'Eiger' };
const EIGER_ANSWER = { text: 'eiger', lat: 46.5, lon: 7.9, receivedAt: 1, places: ['N1'] };

describe('a places database that never opens', () => {
  it('after the timeout: the removal failed, and nothing loaded', async () => {
    const t = simTime();
    const store = createIdbPlacesStore(pendingForever, UNTRACKED_WORK, t.clock);
    let cleared: string | null = null;
    void store.clear().then((r) => (cleared = r));
    const loaded = store.load();
    await t.advance(OPEN_TIMEOUT_MS - 1);
    expect(cleared).toBeNull();
    await t.advance(1);
    expect(cleared).toBe('failed');
    expect(await loaded).toEqual({ places: [], answers: [] });
  });

  it('a slow open is no refusal: the removal failed, and a late open shows the places kept', async () => {
    const t = simTime();
    const real = new IDBFactory();
    expect(await createIdbPlacesStore(() => real, UNTRACKED_WORK, t.clock).saveAnswer(EIGER_ANSWER, [EIGER])).toBe(
      true,
    );
    // The next page load: the browser takes longer than the timeout to open the database.
    const slow = slowFirstOpen(real);
    const store = createIdbPlacesStore(slow.factory, UNTRACKED_WORK, t.clock);
    let cleared: string | null = null;
    void store.clear().then((r) => (cleared = r));
    await t.advance(OPEN_TIMEOUT_MS);
    expect(cleared).toBe('failed');
    slow.answer();
    await t.idle();
    const kept = await store.load();
    expect(kept.places.map((p) => p.key)).toEqual(['N1']);
    expect(kept.answers.map((a) => a.text)).toEqual(['eiger']);
    // Tried again, the removal works.
    expect(await store.clear()).toBe('cleared');
    expect(await store.load()).toEqual({ places: [], answers: [] });
  });

  it('a browser that refuses the open at once still reads as cleared (WEB-10)', async () => {
    const t = simTime();
    const refusing = (): globalThis.IDBFactory =>
      ({
        open: () => {
          throw new DOMException('The operation is insecure.', 'SecurityError');
        },
      }) as unknown as globalThis.IDBFactory;
    const store = createIdbPlacesStore(refusing, UNTRACKED_WORK, t.clock);
    expect(await store.clear()).toBe('cleared');
    expect(await store.load()).toEqual({ places: [], answers: [] });
    expect(await store.saveAnswer(EIGER_ANSWER, [EIGER])).toBe(false);
  });

  it('a database that opens in time works as before', async () => {
    const t = simTime();
    const factory = new IDBFactory();
    const store = createIdbPlacesStore(() => factory, UNTRACKED_WORK, t.clock);
    expect(await store.saveAnswer(EIGER_ANSWER, [EIGER])).toBe(true);
    expect((await store.load()).places.map((p) => p.key)).toEqual(['N1']);
    expect(await store.clear()).toBe('cleared');
    expect((await store.load()).places).toEqual([]);
    await t.advance(OPEN_TIMEOUT_MS);
    expect((await store.load()).places).toEqual([]);
  });
});
