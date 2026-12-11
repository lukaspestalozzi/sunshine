/**
 * A search opened after a pan across the 180° meridian (DOM-1, SRCH-8, SRCH-21): the camera's
 * longitude runs on past 180° (MAP-1), but the request, the saved answer's key and the distances
 * use the longitude within −180° to 180°.
 */
import { signal } from '@preact/signals';
import { expect, it } from 'vitest';
import type { PlacesStore, SavedAnswer, SavedPlace, SavedSearchData } from '../../../src/ports/storage';
import { createNetworkService } from '../../../src/services/net/network';
import { createSavedSearch } from '../../../src/services/search/saved-search';
import { SEARCH_PAUSE_MS, createSearchSession } from '../../../src/services/search/search-session';
import { FakeTransport, START, simTime } from '../helpers';

const DAY = 86_400_000;

class MemoryStore implements PlacesStore {
  readonly answers: SavedAnswer[] = [];
  constructor(private readonly seed: SavedSearchData = { places: [], answers: [] }) {}
  load(): Promise<SavedSearchData> {
    return Promise.resolve(this.seed);
  }
  saveAnswer(answer: SavedAnswer, _places: readonly SavedPlace[]): Promise<boolean> {
    this.answers.push(answer);
    return Promise.resolve(true);
  }
  clear(): Promise<'cleared' | 'failed'> {
    return Promise.resolve('cleared');
  }
}

const EMPTY_ANSWER = JSON.stringify({ type: 'FeatureCollection', features: [] });

async function openAt(lon: number, store = new MemoryStore()) {
  const t = simTime();
  const transport = new FakeTransport(t.clock, () => ({ body: EMPTY_ANSWER }));
  const saved = createSavedSearch(store);
  await saved.loaded;
  // Launched at 46.6863° N, 179.00° E at zoom 5 and dragged 100 pt to the left: the pill reads
  // `178.8027° W` while the camera's own longitude is 181.197…
  const session = createSearchSession({
    clock: t.clock,
    network: createNetworkService({ clock: t.clock, transport }),
    saved,
    online: signal(true),
    reuseMs: () => 30 * DAY,
    area: { lat: 46.6863, lon, zoom: 5, widthPt: 400, heightPt: 800 },
  });
  return { ...t, transport, store, session };
}

const PAST_180 = 179 + (100 * 360) / (512 * 2 ** 5);

it('sends the rounded crosshair within −180° to 180° (SRCH-8)', async () => {
  const s = await openAt(PAST_180);
  expect(s.session.area.lon).toBeCloseTo(-178.8027, 4);
  s.session.setText('Eiger');
  await s.advance(SEARCH_PAUSE_MS + 100);
  expect(s.transport.sentTo('photon.komoot.io').map((r) => r.url)).toEqual([
    'https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=-178.8&limit=10',
  ]);
  // SRCH-20: the answer is saved under the rounded crosshair that was sent.
  expect(s.store.answers.map((a) => [a.text, a.lat, a.lon])).toEqual([['eiger', 46.7, -178.8]]);
});

it('reuses an answer saved at the same place before the pan (SRCH-21)', async () => {
  const saved: SavedAnswer = { text: 'eiger', lat: 46.7, lon: -178.8, receivedAt: START - DAY, places: [] };
  const s = await openAt(PAST_180, new MemoryStore({ places: [], answers: [saved] }));
  s.session.setText('Eiger');
  await s.advance(SEARCH_PAUSE_MS + 100);
  expect(s.transport.sentTo('photon.komoot.io')).toEqual([]);
  expect(s.session.view.value).toEqual({ entries: [], notice: null, noneFound: true });
});
