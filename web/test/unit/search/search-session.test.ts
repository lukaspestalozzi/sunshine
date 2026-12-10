/**
 * One opening of the Search page on the simulated clock (SRCH-5, SRCH-6, SRCH-17, SRCH-19 to
 * SRCH-21, NET-8, NET-10, WEB-10): what it shows after each change and which requests it sends.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import type { PlacesStore, SavedAnswer, SavedPlace, SavedSearchData } from '../../../src/ports/storage';
import { createNetworkService } from '../../../src/services/net/network';
import { createSavedSearch } from '../../../src/services/search/saved-search';
import { SEARCH_PAUSE_MS, createSearchSession } from '../../../src/services/search/search-session';
import type { CameraView } from '../../../src/app/camera';
import { createSearchFeature } from '../../../src/app/search';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/schema';
import type { Reply } from '../helpers';
import { FakeTransport, SEARCH, START, simTime } from '../helpers';

const DAY = 86_400_000;
const INTERLAKEN = { lat: 46.6863, lon: 7.8632, zoom: 12, widthPt: 400, heightPt: 800 };

/** A store in memory: what the browser keeps, or refuses (WEB-10). */
class MemoryStore implements PlacesStore {
  places = new Map<string, SavedPlace>();
  answers = new Map<string, SavedAnswer>();
  refuse = false;
  failClear = false;

  constructor(seed: { answer: SavedAnswer; places: SavedPlace[] }[] = []) {
    for (const s of seed) this.put(s.answer, s.places);
  }

  private put(answer: SavedAnswer, places: readonly SavedPlace[]): void {
    for (const p of places) this.places.set(p.key, p);
    this.answers.set(`${answer.text}|${answer.lat}|${answer.lon}`, answer);
  }

  load(): Promise<SavedSearchData> {
    return Promise.resolve({ places: [...this.places.values()], answers: [...this.answers.values()] });
  }

  saveAnswer(answer: SavedAnswer, places: readonly SavedPlace[]): Promise<boolean> {
    if (this.refuse) return Promise.resolve(false);
    this.put(answer, places);
    return Promise.resolve(true);
  }

  clear(): Promise<'cleared' | 'failed'> {
    if (this.failClear) return Promise.resolve('failed');
    this.places.clear();
    this.answers.clear();
    return Promise.resolve('cleared');
  }
}

const eiger: SavedPlace = {
  key: 'N31664302',
  name: 'Eiger',
  osmKey: 'natural',
  osmValue: 'peak',
  lat: 46.57763,
  lon: 8.00547,
  receivedAt: START - DAY,
};
const eigerAnswer = (receivedAt: number): SavedAnswer => ({
  text: 'eiger',
  lat: 46.7,
  lon: 7.9,
  receivedAt,
  places: [eiger.key],
});

function photon(...features: { key: string; name: string; lat: number; lon: number }[]): string {
  return JSON.stringify({
    type: 'FeatureCollection',
    features: features.map((f) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
      properties: {
        osm_type: f.key[0],
        osm_id: Number(f.key.slice(1)),
        name: f.name,
        osm_key: 'place',
        osm_value: 'locality',
      },
    })),
  });
}

async function setup(
  options: { reply?: (url: string) => Reply; store?: MemoryStore; online?: boolean; reuseMs?: number } = {},
) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, options.reply ?? (() => ({ body: photon() })));
  const network = createNetworkService({ clock: t.clock, transport });
  const store = options.store ?? new MemoryStore();
  const saved = createSavedSearch(store);
  await saved.loaded;
  const online = signal(options.online ?? true);
  const session = createSearchSession({
    clock: t.clock,
    network,
    saved,
    online,
    reuseMs: () => options.reuseMs ?? 30 * DAY,
    area: INTERLAKEN,
  });
  const titles = () => session.view.value.entries.map((e) => e.title);
  const searches = () => transport.sentTo('photon.komoot.io');
  return { ...t, transport, store, saved, online, session, titles, searches };
}

describe('handling the text (SRCH-5, SRCH-6)', () => {
  it('lists nothing for a blank text, and the offline notice only while offline', async () => {
    const s = await setup();
    s.session.setText('   ');
    await s.advance(2000);
    expect(s.session.view.value).toEqual({ entries: [], notice: null, noneFound: false });
    s.online.value = false;
    expect(s.session.view.value.notice).toBe('offline');
    expect(s.searches()).toEqual([]);
  });

  it('lists the coordinates entry only and sends nothing', async () => {
    const s = await setup();
    s.session.setText('46.57763, 8.00547');
    await s.advance(2000);
    expect(s.session.view.value.entries.map((e) => [e.title, e.line])).toEqual([
      ['46.5776° N, 8.0055° E', 'coordinates'],
    ]);
    expect(s.session.view.value.notice).toBeNull();
    expect(s.searches()).toEqual([]);
  });

  it('lists the saved matches at once, sends after the pause, then shows the answer', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const s = await setup({
      store,
      reply: () => ({ body: photon({ key: 'N1', name: 'Eigerstrasse', lat: 46.68377, lon: 7.84393 }), delayMs: 500 }),
    });
    s.session.setText('Eig');
    expect(s.titles()).toEqual(['Eiger']);
    expect(s.session.view.value.notice).toBeNull();
    await s.advance(SEARCH_PAUSE_MS - 1);
    expect(s.searches()).toEqual([]);
    await s.advance(1);
    expect(s.searches().map((r) => r.url)).toEqual([SEARCH('eig')]);
    expect(s.session.view.value).toMatchObject({ notice: 'searching', noneFound: false });
    expect(s.titles()).toEqual(['Eiger']);
    await s.advance(500);
    expect(s.titles()).toEqual(['Eigerstrasse']);
    expect(s.session.view.value.notice).toBeNull();
    // SRCH-20: saved with its places, also for the saved matches of later texts.
    expect([...store.answers.keys()]).toContain('eig|46.7|7.9');
    expect(store.places.get('N1')?.receivedAt).toBe(START + SEARCH_PAUSE_MS + 500);
    s.session.setText('eigers');
    expect(s.titles()).toEqual(['Eigerstrasse']);
  });

  it('needs 3 characters of the normalized text, a space between words included', async () => {
    const s = await setup();
    s.session.setText(' ab  ');
    await s.advance(2000);
    expect(s.searches()).toEqual([]);
    s.session.setText('a  b');
    await s.advance(2000);
    expect(s.searches().map((r) => r.url)).toEqual([SEARCH('a b')]);
  });

  it('cancels the pause and the request in progress at each change; the old answer is never shown', async () => {
    const s = await setup({
      reply: (url) =>
        url.includes('q=eig&')
          ? { body: photon({ key: 'N1', name: 'Eiger', lat: 46.58, lon: 8.0 }), delayMs: 3000 }
          : { body: photon({ key: 'N2', name: 'Eigerli', lat: 46.6, lon: 7.9 }), delayMs: 1000 },
    });
    s.session.setText('eig');
    await s.advance(200);
    s.session.setText('eige');
    await s.advance(200);
    s.session.setText('eig');
    await s.advance(SEARCH_PAUSE_MS + 100);
    expect(s.searches()).toHaveLength(1);
    s.session.setText('eigerl');
    await s.advance(5000);
    expect(s.searches().map((r) => r.end?.how)).toEqual(['aborted', 'answered']);
    expect(s.titles()).toEqual(['Eigerli']);
    expect(s.transport.maxInProgress('photon.komoot.io')).toBe(1);
  });

  it('shows the saved matches with the unavailable notice after a failure, and does not retry', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const s = await setup({ store, reply: () => ({ status: 503 }) });
    s.session.setText('eig');
    await s.advance(1000);
    expect(s.session.view.value).toMatchObject({ notice: 'unavailable', noneFound: false });
    expect(s.titles()).toEqual(['Eiger']);
    s.session.setText('xyz');
    await s.advance(1000);
    expect(s.session.view.value).toEqual({ entries: [], notice: 'unavailable', noneFound: true });
    await s.advance(60_000);
    expect(s.searches()).toHaveLength(2);
  });

  it('counts an unreadable answer and a request without an answer as failed (NET-6, NET-9)', async () => {
    const unreadable = await setup({ reply: () => ({ body: '<html>' }) });
    unreadable.session.setText('eig');
    await unreadable.advance(1000);
    expect(unreadable.session.view.value).toEqual({ entries: [], notice: 'unavailable', noneFound: true });

    const held = await setup({ reply: () => 'hold' });
    held.session.setText('eig');
    await held.advance(SEARCH_PAUSE_MS + 9_999);
    expect(held.session.view.value.notice).toBe('searching');
    await held.advance(1);
    expect(held.session.view.value.notice).toBe('unavailable');
  });

  it('sends nothing offline, says so, and handles the text again when the network returns', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const s = await setup({ store, online: false, reply: () => ({ body: photon() }) });
    s.session.setText('eig');
    expect(s.session.view.value).toMatchObject({ notice: 'offline', noneFound: false });
    expect(s.titles()).toEqual(['Eiger']);
    s.session.setText('xyz');
    expect(s.session.view.value).toEqual({ entries: [], notice: 'offline', noneFound: true });
    await s.advance(2000);
    expect(s.searches()).toEqual([]);
    s.online.value = true;
    expect(s.session.view.value).toEqual({ entries: [], notice: null, noneFound: false });
    await s.advance(SEARCH_PAUSE_MS);
    expect(s.searches().map((r) => r.url)).toEqual([SEARCH('xyz')]);
    await s.advance(100);
    expect(s.session.view.value).toEqual({ entries: [], notice: null, noneFound: true });
  });

  it('shows the saved matches at once when the network goes during a request', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const s = await setup({ store, reply: () => 'hold' });
    s.session.setText('eig');
    await s.advance(1000);
    s.online.value = false;
    expect(s.session.view.value).toMatchObject({ notice: 'offline' });
    expect(s.titles()).toEqual(['Eiger']);
    await s.advance(0);
    expect(s.searches()[0]?.end?.how).toBe('aborted');
  });

  it('ends everything when the page is left', async () => {
    const s = await setup({ reply: () => 'hold' });
    s.session.setText('eig');
    await s.advance(1000);
    s.session.dispose();
    await s.advance(0);
    expect(s.searches()[0]?.end?.how).toBe('aborted');
    s.session.setText('other');
    s.online.value = false;
    await s.advance(2000);
    expect(s.searches()).toHaveLength(1);
  });
});

describe('reusing saved answers (SRCH-21, NET-8)', () => {
  it('reuses an answer younger than the period after the pause, without a request', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const s = await setup({ store });
    s.session.setText('EIGER ');
    await s.advance(SEARCH_PAUSE_MS);
    expect(s.titles()).toEqual(['Eiger']);
    expect(s.session.view.value.notice).toBeNull();
    expect(s.searches()).toEqual([]);
  });

  it('sends a request for an answer as old as the period, and its answer replaces the saved one', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const s = await setup({ store, reuseMs: DAY, reply: () => ({ body: photon() }) });
    s.session.setText('eiger');
    await s.advance(SEARCH_PAUSE_MS);
    expect(s.searches()).toHaveLength(1);
    await s.advance(100);
    expect(s.session.view.value).toEqual({ entries: [], notice: null, noneFound: true });
    expect(store.answers.get('eiger|46.7|7.9')?.places).toEqual([]);
  });

  it('reuses an empty answer as no places found', async () => {
    const store = new MemoryStore([{ answer: { ...eigerAnswer(START - DAY), text: 'xyz', places: [] }, places: [] }]);
    const s = await setup({ store });
    s.session.setText('xyz');
    await s.advance(SEARCH_PAUSE_MS);
    expect(s.session.view.value).toEqual({ entries: [], notice: null, noneFound: true });
    expect(s.searches()).toEqual([]);
  });

  it('does not reuse an answer of another rounded crosshair', async () => {
    const store = new MemoryStore([{ answer: { ...eigerAnswer(START - DAY), lat: 46.6 }, places: [eiger] }]);
    const s = await setup({ store });
    s.session.setText('eiger');
    await s.advance(SEARCH_PAUSE_MS);
    expect(s.searches()).toHaveLength(1);
  });

  it('works without saving when the browser refuses storage (WEB-10)', async () => {
    const store = new MemoryStore();
    store.refuse = true;
    const s = await setup({
      store,
      reply: () => ({ body: photon({ key: 'N1', name: 'Eiger', lat: 46.58, lon: 8.0 }) }),
    });
    s.session.setText('eiger');
    await s.advance(1000);
    expect(s.titles()).toEqual(['Eiger']);
    s.session.setText('eige');
    expect(s.titles()).toEqual([]);
    s.session.setText('eiger');
    await s.advance(1000);
    // Nothing was saved, so the same search is sent again.
    expect(s.searches().map((r) => r.url)).toEqual([SEARCH('eiger'), SEARCH('eiger')]);
  });
});

describe('clearing saved places (SRCH-29)', () => {
  it('forgets places and answers, and keeps them when the removal fails', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const saved = createSavedSearch(store);
    await saved.loaded;
    const crosshair = { lat: 46.6863, lon: 7.8632 };
    store.failClear = true;
    expect(await saved.clear()).toBe('failed');
    expect(saved.matches('eig', crosshair)).toHaveLength(1);
    store.failClear = false;
    expect(await saved.clear()).toBe('cleared');
    expect(saved.matches('eig', crosshair)).toEqual([]);
    expect(saved.reusable('eiger', { lat: 46.7, lon: 7.9 }, START, 30 * DAY, crosshair)).toBeNull();
  });

  it('does not bring back what was cleared before the load arrived', async () => {
    const store = new MemoryStore([{ answer: eigerAnswer(START - DAY), places: [eiger] }]);
    const saved = createSavedSearch(store);
    expect(await saved.clear()).toBe('cleared');
    await saved.loaded;
    expect(saved.matches('eig', { lat: 46.6863, lon: 7.8632 })).toEqual([]);
  });
});

describe('choosing a result (SRCH-27, SRCH-28, MAP-5)', () => {
  it('jumps the map to the entry as a move by the user, then leaves the page', () => {
    const t = simTime();
    const transport = new FakeTransport(t.clock, () => ({ body: photon() }));
    const calls: string[] = [];
    const jumps: { view: CameraView; byUser: boolean }[] = [];
    const feature = createSearchFeature({
      clock: t.clock,
      places: new MemoryStore(),
      network: createNetworkService({ clock: t.clock, transport }),
      settings: signal(DEFAULT_SETTINGS),
      online: signal(true),
      map: {
        jumpTo: (view, byUser) => {
          calls.push('jump');
          jumps.push({ view, byUser });
        },
      },
      navigation: { back: () => calls.push('back') },
    });
    feature.prepare(INTERLAKEN);
    const session = feature.openSession(() => {
      throw new Error('the prepared area is used');
    });
    session.setText('46.57763, 8.00547');
    const entry = session.view.value.entries[0]!;
    feature.choose(entry, session);
    // The map is at the result before the page goes back, so that its first frame is there.
    expect(calls).toEqual(['jump', 'back']);
    expect(jumps).toEqual([{ view: { lat: 46.57763, lon: 8.00547, zoom: 13 }, byUser: true }]);
    expect(transport.sentTo('photon.komoot.io')).toEqual([]);
  });
});
