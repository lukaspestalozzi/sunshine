import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ALPS_OVERVIEW } from '../../src/core/map';
import type { Port, Shelf, Shelves } from '../../src/platform/port';
import { type Entry, Search } from '../../src/state/search';
import { settings } from '../../src/state/settings';
import { camera, viewSize } from '../../src/state/view';
import { answerOf, answerTo, LAUTERBRUNNEN, result } from '../photon-answers';

const WENGEN = { lat: 46.58, lon: 7.964, zoom: 14 };
const NOW = Date.UTC(2026, 11, 28, 17);
const DAY = 24 * 3_600_000;
/** Past the pause after typing, whose limit is 250 ms to 1 s (GEN-3). */
const PAUSE = 1000;
const LAU = 'q=lauterbrunnen&lat=46.6&lon=8.0&limit=10&lang=default';

/** Shelves as the platforms have them, in memory. */
class MemoryShelves implements Shelves {
  readonly kept: Record<Shelf, Map<string, string>> = { places: new Map(), answers: new Map(), recent: new Map() };
  isClearing = true;
  all = async (shelf: Shelf) => [...this.kept[shelf].values()];
  get = async (shelf: Shelf, key: string) => this.kept[shelf].get(key) ?? null;
  put = (shelf: Shelf, limit: number, rows: readonly (readonly [string, string])[]) => {
    const all = this.kept[shelf];
    for (const [key, text] of rows) {
      all.delete(key);
      all.set(key, text);
    }
    for (const key of [...all.keys()].slice(0, Math.max(0, all.size - limit))) all.delete(key);
  };
  clear = async () => {
    if (this.isClearing) for (const all of Object.values(this.kept)) all.clear();
    return this.isClearing;
  };
}

let shelves: MemoryShelves;
let isOnline: Port['isOnline'] & { value: boolean };
let steps: Port['trail']['steps'] & { value: readonly string[] };
let asked: { question: string; signal: AbortSignal; answer: (text: string | null) => void }[];

/** The app after a start. What the shelves hold stays. */
function start(): Search {
  isOnline = signal(true);
  steps = signal<readonly string[]>([]);
  asked = [];
  const trail = {
    steps,
    open: (step: string) => {
      steps.value = [...steps.value, step];
    },
    back: () => {
      steps.value = steps.value.slice(0, -1);
    },
    close: () => {
      steps.value = [];
    },
    replace: (step: string) => {
      steps.value = [step];
    },
  };
  const search: Port['search'] = (question, aborted) =>
    new Promise((resolve, reject) => {
      asked.push({ question, signal: aborted, answer: resolve });
      aborted.addEventListener('abort', () => reject(aborted.reason));
    });
  return new Search({ search, shelves, isOnline, trail });
}

const open = async () => {
  steps.value = ['search'];
  await vi.advanceTimersByTimeAsync(50);
};
const close = async () => {
  steps.value = [];
  await vi.advanceTimersByTimeAsync(0);
};
const type = async (search: Search, text: string, ms = PAUSE) => {
  search.text.value = text;
  await vi.advanceTimersByTimeAsync(ms);
};
const answer = async (text: string | null) => {
  asked.at(-1)?.answer(text);
  await vi.advanceTimersByTimeAsync(0);
};
const titleOf = (entry: Entry) => ('place' in entry ? entry.place.title : 'text' in entry ? entry.text : entry.coordinates);
const titles = (search: Search) => search.entries.value.map(titleOf);

/** Searches for a place, chooses it and closes the page. */
async function visit(search: Search, text: string, title: string): Promise<void> {
  await open();
  await type(search, text);
  const id = [...title].reduce((sum, letter) => 31 * sum + (letter.codePointAt(0) as number), 7);
  await answer(answerOf([result(7.9, 46.6, { name: title, osm_type: 'N', osm_id: id })]));
  search.choose(search.entries.value.find((entry) => titleOf(entry) === title) as Entry);
  await close();
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  shelves = new MemoryShelves();
  camera.value = WENGEN;
  viewSize.value = { width: 411, height: 891, crosshair: { x: 205.5, y: 365.3 } };
  settings.reuseSearches.value = '30 days';
});
afterEach(() => {
  vi.useRealTimers();
  camera.value = ALPS_OVERVIEW;
  viewSize.value = null;
});

describe('asking Photon', () => {
  test('E05-REQ-08, E05-REQ-34: one request after a pause, for the text as it is kept and a rounded place', async () => {
    const search = start();
    await open();
    await type(search, ' La', 2000);
    expect(asked).toEqual([]);
    await type(search, ' Lauter  BRUNNEN ', 249);
    expect(asked).toEqual([]);
    await vi.advanceTimersByTimeAsync(PAUSE - 249);
    expect(asked.map(({ question }) => question)).toEqual(['q=lauter%20brunnen&lat=46.6&lon=8.0&limit=10&lang=default']);
  });

  test('E05-REQ-08: the keyboard’s own key for searching ends the pause', async () => {
    const search = start();
    await open();
    await type(search, 'lauterbrunnen', 10);
    search.askNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked.length).toBe(1);
    search.askNow();
    await vi.advanceTimersByTimeAsync(PAUSE);
    expect(asked.length).toBe(1);
  });

  test('E05-REQ-09: a new text drops the request for the one before, whose answer never shows', async () => {
    const search = start();
    await open();
    await type(search, 'lauter');
    const [first] = asked;
    await type(search, 'lauterb', 0);
    expect(first?.signal.aborted).toBe(true);
    first?.answer(answerTo('lau'));
    await vi.advanceTimersByTimeAsync(PAUSE);
    expect(titles(search)).toEqual([]);
    expect(asked.length).toBe(2);
    await close();
    expect(asked[1]?.signal.aborted).toBe(true);
  });

  test('E05-REQ-10, E05-REQ-11, E05-REQ-12, E05-REQ-36: a failure is said, and asked again when the network returns', async () => {
    const search = start();
    await open();
    expect(search.state.value).toBe(null);
    await type(search, 'lauterbrunnen');
    expect(search.state.value).toBe('running');
    expect(search.isNothingFound.value).toBe(false);
    await answer(null);
    expect(search.state.value).toBe('failed');
    expect(search.isNothingFound.value).toBe(true);
    search.askNow();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked.length).toBe(1);

    isOnline.value = false;
    await vi.advanceTimersByTimeAsync(PAUSE);
    expect(search.state.value).toBe('offline');
    expect(asked.length).toBe(1);
    isOnline.value = true;
    await vi.advanceTimersByTimeAsync(PAUSE);
    expect(search.state.value).toBe('running');
    expect(asked.length).toBe(2);
    await answer('no JSON');
    expect(search.state.value).toBe('failed');

    await type(search, 'lauterbrunne');
    expect(asked.length).toBe(3);
    await answer(answerOf([]));
    expect(search.state.value).toBe(null);
    expect(search.isNothingFound.value).toBe(true);
  });

  test('E05-REQ-16: the list has Photon’s order', async () => {
    const search = start();
    await open();
    await type(search, 'lau');
    await answer(answerTo('lau'));
    expect(titles(search).slice(0, 3)).toEqual(['Lauterbrunnen', 'Lauberhorn', 'Lauteraarhorn']);
  });

  test('E05-REQ-19, E05-REQ-20: coordinates are an entry of their own, and other numbers are a name', async () => {
    const search = start();
    await open();
    await type(search, " 2'632'479  1'170'652 ");
    expect(asked).toEqual([]);
    expect(search.entries.value).toMatchObject([{ coordinates: "2'632'479 1'170'652" }]);
    await type(search, '91, 7.9');
    expect(asked.length).toBe(1);
  });
});

describe('choosing', () => {
  const PEAK = result(8.0053, 46.5776, { name: 'Eiger', osm_value: 'peak', osm_type: 'N', osm_id: 1 });
  const at = async (zoom: number, feature: ReturnType<typeof result>) => {
    camera.value = { ...WENGEN, zoom };
    const search = start();
    await open();
    await type(search, 'abc');
    await answer(answerOf([feature]));
    const found = search.choose(search.entries.value[0] as Entry);
    await close();
    return found;
  };

  test('E05-REQ-21, E05-REQ-22: a place without an extent, or with a small one, keeps the zoom within 13 to 17', async () => {
    const lake = JSON.parse(answerTo('oeschinensee')).features[0];
    for (const [before, after] of [[9, 13], [14, 14], [17, 17], [17.4, 17]] as const) {
      shelves = new MemoryShelves();
      expect(await at(before, PEAK)).toMatchObject({ zoom: after });
      shelves = new MemoryShelves();
      expect(await at(before, lake)).toEqual({ lat: lake.geometry.coordinates[1], lon: lake.geometry.coordinates[0], zoom: after });
    }
  });

  test('E05-REQ-22: a large place is seen as a whole, but never from farther out than zoom 12', async () => {
    const geneva = JSON.parse(answerTo('genf')).features[0];
    for (const before of [9, 14, 17]) {
      for (const place of [LAUTERBRUNNEN, geneva]) {
        shelves = new MemoryShelves();
        expect((await at(before, place))?.zoom).toBe(12);
      }
    }
    viewSize.value = { width: 1280, height: 800, crosshair: { x: 640, y: 320 } };
    shelves = new MemoryShelves();
    expect((await at(9, geneva))?.zoom).toBeCloseTo(12.3, 1);
  });
});

describe('what is kept', () => {
  test('E05-REQ-07, E05-REQ-24: a place that was found is there at once', async () => {
    const search = start();
    await open();
    await type(search, 'lau');
    await answer(answerTo('lau'));
    await type(search, 'LAUT', 0);
    expect(titles(search)[0]).toBe('Lauterbrunnen');
    expect(search.state.value).toBe(null);
    await close();

    const again = start();
    await open();
    await type(again, 'lauterb', 0);
    expect(titles(again)).toEqual(['Lauterbrunnen']);
    isOnline.value = false;
    await type(again, 'l', 0);
    expect(titles(again)[0]).toBe('Lauberhorn');
    expect(again.state.value).toBe('offline');
  });

  test('E05-REQ-25: a kept answer is used while it is young enough, for the same text and area', async () => {
    const search = start();
    const askAgain = async (text = 'lauterbrunnen') => {
      await open();
      const before = asked.length;
      await type(search, text);
      const isAsked = asked.length > before;
      if (isAsked) await answer(answerOf([LAUTERBRUNNEN]));
      expect(titles(search)).toEqual(['Lauterbrunnen']);
      await close();
      return isAsked;
    };
    expect(await askAgain()).toBe(true);
    expect(await askAgain()).toBe(false);
    expect(await askAgain(' LAUTERbrunnen')).toBe(false);
    camera.value = { ...WENGEN, lat: WENGEN.lat + 0.018 };
    expect(await askAgain()).toBe(false);
    camera.value = { ...WENGEN, lat: WENGEN.lat + 0.27 };
    expect(await askAgain()).toBe(true);
    camera.value = WENGEN;

    vi.setSystemTime(NOW + 29 * DAY);
    expect(await askAgain()).toBe(false);
    vi.setSystemTime(NOW + 31 * DAY);
    expect(await askAgain()).toBe(true);
    for (const [time, ms] of [['1 hour', DAY / 24], ['1 day', DAY], ['7 days', 7 * DAY], ['365 days', 365 * DAY]] as const) {
      settings.reuseSearches.value = time;
      const { at } = JSON.parse(shelves.kept.answers.get(LAU) as string);
      vi.setSystemTime(at + ms - 60_000);
      expect(await askAgain()).toBe(false);
      vi.setSystemTime(at + ms + 1000);
      expect(await askAgain()).toBe(true);
    }
    // A clock that was wrong once.
    vi.setSystemTime(NOW);
    expect(await askAgain()).toBe(true);
  });

  test('E05-REQ-25: an empty answer is kept, too, and one whose places are gone is asked for again', async () => {
    const search = start();
    await open();
    await type(search, 'xyzxyz');
    await answer(answerOf([]));
    await type(search, 'xyzxy', 0);
    await type(search, 'xyzxyz');
    expect(asked.length).toBe(1);
    expect(search.isNothingFound.value).toBe(true);
    await type(search, 'lau');
    await answer(answerTo('lau'));
    await close();

    shelves.kept.places.clear();
    const again = start();
    await open();
    await type(again, 'lau');
    expect(asked.length).toBe(1);
  });

  test('E05-REQ-26: the shelves hear the limits', async () => {
    const put = vi.spyOn(shelves, 'put');
    await visit(start(), 'eiger', 'Eiger');
    expect(put.mock.calls.map(([shelf, limit]) => [shelf, limit])).toEqual([['places', 20_000], ['answers', 20_000], ['recent', 5]]);
  });

  test('E05-REQ-27, E05-REQ-28: the five newest entries, each once', async () => {
    const search = start();
    await open();
    expect(search.entries.value).toEqual([]);
    expect(search.isNothingFound.value).toBe(false);
    await close();
    for (const title of ['Eiger', 'Mönch', 'Jungfrau']) await visit(search, title, title);
    for (const text of [' Lob   horn ', '46.5, 7.9', '', 'Wengen', 'lob HORN']) {
      await open();
      await type(search, text, 0);
      await close();
    }
    await open();
    expect(titles(search)).toEqual(['Lob horn', 'Wengen', 'Jungfrau', 'Mönch', 'Eiger']);
    await type(search, '46.5, 7.9', 0);
    expect(search.choose(search.entries.value[0] as Entry)).toMatchObject({ lat: 46.5, lon: 7.9 });
    await close();
    await visit(search, 'monch', 'Mönch');
    await visit(search, 'schild', 'Schilthorn');
    const expected = ['Schilthorn', 'Mönch', 'Lob horn', 'Wengen', 'Jungfrau'];
    await open();
    expect(titles(search)).toEqual(expected);

    const again = start();
    await open();
    expect(titles(again)).toEqual(expected);
  });

  test('E05-REQ-29: a recent place is gone to, and a recent text is searched', async () => {
    const search = start();
    await visit(search, 'eiger', 'Eiger');
    await open();
    await type(search, 'lobhorn', 0);
    await close();
    await open();
    const [text, place] = search.entries.value as [Entry, Entry];
    expect(search.choose(text)).toBe(null);
    expect(search.text.value).toBe('lobhorn');
    await vi.advanceTimersByTimeAsync(PAUSE);
    expect(asked.at(-1)?.question).toContain('q=lobhorn&');
    expect(search.choose(place)).toMatchObject({ zoom: 14 });
  });

  test('E07-REQ-12: the recent places are known without a search, the newest first', async () => {
    const search = start();
    await visit(search, 'eiger', 'Eiger');
    await open();
    await type(search, 'lobhorn', 0);
    await close();
    await visit(search, 'lauterbrunnen', 'Lauterbrunnen');
    expect(search.recentPlaces.value.map(({ title }) => title)).toEqual(['Lauterbrunnen', 'Eiger']);
    const again = start();
    expect(again.recentPlaces.value).toEqual([]);
    again.readKept();
    again.readKept();
    await vi.advanceTimersByTimeAsync(PAUSE);
    expect(again.recentPlaces.value.map(({ title }) => title)).toEqual(['Lauterbrunnen', 'Eiger']);
  });

  test('E05-REQ-30: what is damaged is left out, and the rest stays', async () => {
    await visit(start(), 'eiger', 'Eiger');
    for (const [shelf, all] of Object.entries(shelves.kept)) {
      all.set('a', '{');
      all.set('b', 'null');
      all.set('c', '{"place":{"id":"N1"},"title":"x"}');
      expect(shelf).toBeTruthy();
    }
    shelves.kept.answers.set(LAU, '{"at":"yesterday"}');
    const again = start();
    await open();
    expect(titles(again)).toEqual(['Eiger']);
    await type(again, 'lauterbrunnen');
    expect(asked.length).toBe(1);
  });

  test('E05-REQ-07, E05-REQ-30: a storage that never answers holds nothing up', async () => {
    const never = () => new Promise<never>(() => undefined);
    Object.assign(shelves, { all: never, get: never, clear: never });
    const search = start();
    await open();
    await type(search, 'lauterbrunnen', 400 + 500);
    expect(asked.length).toBe(1);
    await answer(answerOf([LAUTERBRUNNEN]));
    expect(titles(search)).toEqual(['Lauterbrunnen']);
    await type(search, 'laut', 0);
    expect(titles(search)).toEqual(['Lauterbrunnen']);
    await close();
    const cleared = search.clear();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await cleared).toBe(false);
  });

  test('E05-REQ-33: clearing forgets everything, or nothing when it fails', async () => {
    const search = start();
    await visit(search, 'eiger', 'Eiger');
    shelves.isClearing = false;
    expect(await search.clear()).toBe(false);
    await open();
    expect(titles(search)).toEqual(['Eiger']);
    await close();
    shelves.isClearing = true;
    expect(await search.clear()).toBe(true);
    for (const one of [search, start()]) {
      await open();
      expect(titles(one)).toEqual([]);
      await type(one, 'eig', 0);
      expect(titles(one)).toEqual([]);
    }
  });

  test('E05-REQ-33: clearing waits for what is still being read', async () => {
    await visit(start(), 'eiger', 'Eiger');
    const search = start();
    steps.value = ['search'];
    steps.value = ['settings'];
    const cleared = search.clear();
    await vi.advanceTimersByTimeAsync(100);
    expect(await cleared).toBe(true);
    await open();
    expect(titles(search)).toEqual([]);
  });

  test('E05-REQ-39: 20 000 kept places are read in pieces, and what is found meanwhile stays', async () => {
    const text = (i: number) => JSON.stringify({ id: `N${i}`, title: `Alp ${i}`, detail: '', lat: 46, lon: 7 + i / 20_000 });
    for (let i = 0; i < 20_000; i++) shelves.kept.places.set(`N${i}`, text(i));
    const search = start();
    steps.value = ['search'];
    search.text.value = 'lauterbrunnen';
    search.askNow();
    await vi.advanceTimersByTimeAsync(5);
    await vi.advanceTimersByTimeAsync(PAUSE);
    await answer(answerOf([LAUTERBRUNNEN]));
    await type(search, 'laut', 0);
    expect(titles(search)).toEqual(['Lauterbrunnen']);
    await type(search, 'alp 19999', 0);
    expect(titles(search)).toEqual(['Alp 19999']);
  });
});
