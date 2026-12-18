import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Signal, signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import type { Place } from '../core/search.ts';
import type { LatLon } from '../core/types.ts';
import { createConnectivity } from '../data/connectivity.ts';
import { createPlaceStore } from '../data/places.ts';
import { answerKey, PLACE_DB, savedPlace } from '../data/places-format.ts';
import { createRequestScheduler } from '../data/scheduler.ts';
import { DEFAULT_SETTINGS, type Settings } from '../data/settings-format.ts';
import { createFakePlatform, type FakeAnswer, type FakePlatform } from '../platform/testing.ts';
import type { Camera } from './camera.ts';
import { createRouter } from './router.ts';
import {
  chosenZoom,
  createSearchController,
  fitZoom,
  NOTICE_OFFLINE,
  NOTICE_SEARCHING,
  NOTICE_UNAVAILABLE,
  type SearchController,
} from './search.ts';

const INTERLAKEN: LatLon = { lat: 46.6863, lon: 7.8632 };
const DAY = 86_400_000;
const PHOTON = /^https:\/\/photon\.komoot\.io\/api\//;

interface Setup {
  p: FakePlatform;
  ctx: AppContext;
  search: SearchController;
  jumps: Partial<Camera>[];
  settings: Signal<Settings>;
  /** Opens `Search` as the search pill does. */
  openPage(): Promise<void>;
  /** Types the text one character after the other, each a change, as step 84 does. */
  type(text: string): Promise<void>;
  titles(): string[];
  searches(): string[];
}

function setup(
  options: { online?: boolean; centre?: LatLon; zoom?: number; storage?: FakePlatform['storage'] } = {},
): Setup {
  const p = createFakePlatform({ env: { online: options.online ?? true }, storage: options.storage });
  const settings = signal<Settings>({ ...DEFAULT_SETTINGS });
  const camera = signal<Camera>({ centre: options.centre ?? INTERLAKEN, zoom: options.zoom ?? 12 });
  const jumps: Partial<Camera>[] = [];
  const ctx = { platform: p } as Record<string, unknown>;
  const c = ctx as unknown as AppContext;
  ctx.settings = { values: settings };
  ctx.router = createRouter(c);
  ctx.connectivity = createConnectivity(c);
  ctx.scheduler = createRequestScheduler(c);
  ctx.places = createPlaceStore(c);
  ctx.camera = {
    camera,
    viewSize: signal({ widthPt: 400, heightPt: 850 }),
    jumpTo(to: Partial<Camera>): void {
      jumps.push(to);
      camera.value = { ...camera.value, ...to };
    },
  };
  const search = createSearchController(c);
  ctx.search = search;
  return {
    p,
    ctx: c,
    search,
    jumps,
    settings,
    async openPage() {
      c.router.open('search');
      await p.settle();
    },
    async type(text: string) {
      for (const ch of text) search.setText(search.text.peek() + ch);
      await p.settle();
    },
    titles: () => search.entries.value.map((e) => e.title),
    searches: () =>
      p.net.requests.filter((r) => PHOTON.test(r.url)).map((r) => new URL(r.url).searchParams.get('q') ?? ''),
  };
}

function feature(osm: string, name: string, lat: number, lon: number, extra: Record<string, unknown> = {}): unknown {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: {
      osm_type: osm[0],
      osm_id: Number(osm.slice(1)),
      osm_key: 'natural',
      osm_value: 'peak',
      name,
      ...extra,
    },
  };
}
const answerOf = (...features: unknown[]): FakeAnswer => ({
  json: { type: 'FeatureCollection', features },
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' },
});
const EIGER = feature('N1', 'Eiger', 46.57763, 8.00547);
const EIGERSTRASSE = feature('W2', 'Eigerstrasse', 46.68377, 7.84393, { osm_key: 'highway', osm_value: 'residential' });

function place(id: string, title: string, lat: number, lon: number): Place {
  return { id, title, line: 'peak', position: { lat, lon }, extent: null };
}

/** Saves an answer before the launch, as step 36 does. */
async function saveBefore(
  p: FakePlatform,
  text: string,
  bias: LatLon,
  places: Place[],
  receivedAt: number,
): Promise<void> {
  const db = (await p.db.open(PLACE_DB))!;
  await db.put(
    'places',
    places.map((x) => savedPlace(x, receivedAt)),
  );
  await db.put('answers', [{ key: answerKey(text, bias), receivedAt, placeIds: places.map((x) => x.id) }]);
}

async function withSaved(
  text: string,
  places: Place[],
  age: number,
  options: Parameters<typeof setup>[0] = {},
): Promise<Setup> {
  const before = createFakePlatform();
  await saveBefore(before, text, { lat: 46.7, lon: 7.9 }, places, before.clock.now() - age);
  return setup({ ...options, storage: before.storage });
}

const eigerPlaces = [place('N1', 'Eiger', 46.57763, 8.00547), place('W2', 'Eigerstrasse', 46.68377, 7.84393)];

test('the page opens with an empty text that shows nothing, and sends nothing', async () => {
  const s = await withSaved('eiger', eigerPlaces, DAY);
  await s.openPage();
  await s.p.run(1000);
  assert.equal(s.search.text.value, '');
  assert.deepEqual(s.titles(), []);
  assert.equal(s.search.notice.value, null);
  assert.equal(s.search.noneFound.value, false);
  assert.deepEqual(s.searches(), []);
});

test('typing shows the saved matches at once, nearest first, then requests after a pause of 300 ms', async () => {
  const s = await withSaved('x', eigerPlaces, DAY);
  s.p.net.on(PHOTON, answerOf(EIGER, feature('N51', 'Eiger Guesthouse', 46.68783, 7.8632)));
  await s.openPage();
  await s.type('eig');
  assert.deepEqual(s.titles(), ['Eigerstrasse', 'Eiger']);
  assert.deepEqual(
    s.search.entries.value.map((e) => e.distance),
    ['1.5 km', '16 km'],
  );
  assert.deepEqual(s.searches(), []);
  await s.p.run(299);
  assert.deepEqual(s.searches(), []);
  await s.p.run(1);
  assert.deepEqual(s.searches(), ['eig']);
  assert.deepEqual(s.titles(), ['Eiger', 'Eiger Guesthouse']);
  assert.equal(s.search.notice.value, null);
  assert.equal(s.search.noneFound.value, false);
  // The request: the text, the bias of the centre when the page opened, a limit of 10 (NETW-7).
  const url = new URL(s.p.net.requests[0]!.url);
  assert.deepEqual(
    [...url.searchParams],
    [
      ['q', 'eig'],
      ['lat', '46.7'],
      ['lon', '7.9'],
      ['limit', '10'],
    ],
  );
  // The answer is saved with its places.
  // Eiger was saved before: once per map object.
  assert.deepEqual(await s.ctx.places.counts(), { places: 3, answers: 2 });
  assert.equal(s.p.busy.count(), 0);
});

test('a text typed in one go sends one request, for the whole text; a change during the pause restarts it', async () => {
  const s = setup();
  s.p.net.on(PHOTON, answerOf());
  await s.openPage();
  await s.type('eig');
  await s.p.run(200);
  await s.type('er');
  await s.p.run(240);
  assert.deepEqual(s.searches(), []);
  await s.p.run(760);
  assert.deepEqual(s.searches(), ['eiger']);
});

test('a change of text cancels the running request; its answer is neither shown nor saved', async () => {
  const s = setup();
  s.p.net.on((u) => u.includes('q=eig&'), { ...answerOf(EIGERSTRASSE), afterMs: 3000 });
  s.p.net.on((u) => u.includes('q=eige&'), answerOf(EIGER));
  await s.openPage();
  await s.type('eig');
  await s.p.run(1000);
  assert.equal(s.search.notice.value, NOTICE_SEARCHING);
  await s.type('e');
  await s.p.run(2000);
  assert.deepEqual(s.searches(), ['eig', 'eige']);
  assert.deepEqual(
    s.p.net.requests.map((r) => r.state),
    ['cancelled', 'answered'],
  );
  assert.deepEqual(s.titles(), ['Eiger']);
  await s.p.run(3000);
  assert.deepEqual(s.titles(), ['Eiger']);
  assert.equal(await s.ctx.places.answer(answerKey('eig', { lat: 46.7, lon: 7.9 })), null);
});

test('Searching… shows while the request runs; No places found after an empty answer', async () => {
  const s = setup();
  s.p.net.on(PHOTON, { hold: true });
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  assert.equal(s.search.notice.value, NOTICE_SEARCHING);
  assert.equal(s.search.noneFound.value, false);
  s.p.net.inProgress()[0]!.answer(answerOf());
  await s.p.settle();
  assert.equal(s.search.notice.value, null);
  assert.equal(s.search.noneFound.value, true);
});

test('a failed request keeps the saved matches, says so and is not retried', async () => {
  const s = await withSaved('x', eigerPlaces, DAY);
  s.p.net.on(PHOTON, { status: 500 });
  await s.openPage();
  await s.type('eiger');
  await s.p.run(60_000);
  assert.deepEqual(s.searches(), ['eiger']);
  assert.equal(s.search.notice.value, NOTICE_UNAVAILABLE);
  assert.deepEqual(s.titles(), ['Eigerstrasse', 'Eiger']);
  assert.equal(s.search.noneFound.value, false);
});

test('a failure without a saved match shows No places found', async () => {
  const s = setup();
  s.p.net.on(PHOTON, { text: '<html>busy</html>' });
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  assert.equal(s.search.notice.value, NOTICE_UNAVAILABLE);
  assert.equal(s.search.noneFound.value, true);
  assert.deepEqual(s.titles(), []);
});

test('offline: the saved matches with the offline notice, no request, saved answers not used', async () => {
  const s = await withSaved('sphinx', [place('N93', 'Jungfraujoch', 46.5475, 7.9852)], DAY, { online: false });
  await s.openPage();
  await s.type('jung');
  await s.p.run(2000);
  assert.deepEqual(s.titles(), ['Jungfraujoch']);
  assert.equal(s.search.notice.value, NOTICE_OFFLINE);
  assert.equal(s.search.noneFound.value, false);
  s.search.setText('sphinx');
  await s.p.run(2000);
  assert.deepEqual(s.titles(), []);
  assert.equal(s.search.noneFound.value, true);
  assert.deepEqual(s.searches(), []);
});

test('the text is handled again when the device goes online, and when it goes offline', async () => {
  const s = setup({ online: false });
  s.p.net.on(PHOTON, { hold: true });
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  assert.deepEqual(s.searches(), []);
  s.p.env.set({ online: true });
  await s.p.run(1000);
  assert.deepEqual(s.searches(), ['eiger']);
  assert.equal(s.search.notice.value, NOTICE_SEARCHING);
  s.p.env.set({ online: false });
  await s.p.settle();
  assert.equal(s.search.notice.value, NOTICE_OFFLINE);
  assert.equal(s.p.net.requests[0]!.state, 'cancelled');
  await s.p.run(2000);
  assert.deepEqual(s.searches(), ['eiger']);
  assert.equal(s.search.notice.value, NOTICE_OFFLINE);
});

test('a saved answer younger than Reuse searches for is shown after the pause without a request; an older one is requested again', async () => {
  const s = await withSaved('eig', eigerPlaces, 29 * DAY);
  s.p.net.on(PHOTON, answerOf(feature('N92', 'Eigergletscher', 46.5747, 7.9736)));
  await s.openPage();
  await s.type('eig');
  assert.deepEqual(s.titles(), ['Eigerstrasse', 'Eiger']);
  await s.p.run(1000);
  assert.deepEqual(s.titles(), ['Eiger', 'Eigerstrasse']);
  assert.deepEqual(s.searches(), []);
  assert.equal(s.search.notice.value, null);
  // `1 hour`: the same answer is too old now.
  s.settings.value = { ...s.settings.value, reuseSearches: '1-hour' };
  s.search.setText('');
  await s.type('eig');
  await s.p.run(1000);
  assert.deepEqual(s.searches(), ['eig']);
  assert.deepEqual(s.titles(), ['Eigergletscher']);
  // The new answer replaces the old one and is reused.
  s.search.setText('');
  await s.type(' EIG ');
  await s.p.run(1000);
  assert.deepEqual(s.searches(), ['eig']);
  assert.deepEqual(s.titles(), ['Eigergletscher']);
});

test('an answer of 31 days is requested again with the default of 30 days', async () => {
  const s = await withSaved('eiger', eigerPlaces, 31 * DAY);
  s.p.net.on(PHOTON, answerOf());
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  assert.deepEqual(s.searches(), ['eiger']);
  assert.equal(s.search.noneFound.value, true);
});

test('a saved answer for another bias is not reused', async () => {
  const s = await withSaved('eiger', eigerPlaces, DAY, { centre: { lat: 46.5935, lon: 7.9091 } });
  s.p.net.on(PHOTON, answerOf());
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  assert.deepEqual(s.searches(), ['eiger']);
  assert.match(s.p.net.requests[0]!.url, /lat=46\.6&lon=7\.9/);
});

test('fewer than 3 characters show the saved matches and send nothing; No places found does not stand', async () => {
  const s = await withSaved('x', eigerPlaces, DAY);
  await s.openPage();
  await s.type('ei');
  await s.p.run(2000);
  assert.deepEqual(s.titles(), ['Eigerstrasse', 'Eiger']);
  await s.type('z');
  s.search.setText('zz');
  await s.p.run(2000);
  assert.deepEqual(s.titles(), []);
  assert.equal(s.search.noneFound.value, false);
  assert.equal(s.search.notice.value, null);
  assert.deepEqual(s.searches(), []);
});

test('coordinates show one entry without a request and are never saved', async () => {
  const s = setup();
  await s.openPage();
  await s.type("2'632'479, 1'170'652");
  await s.p.run(2000);
  assert.deepEqual(
    s.search.entries.value.map((e) => [e.title, e.line]),
    [["2'632'479, 1'170'652", 'coordinates']],
  );
  assert.deepEqual(s.searches(), []);
  assert.equal(s.search.noneFound.value, false);
  s.search.choose(0);
  await s.p.settle();
  assert.deepEqual(await s.ctx.places.counts(), { places: 0, answers: 0 });
  const centre = s.jumps[0]!.centre!;
  assert.ok(Math.abs(centre.lat - 46.6863) < 0.0001 && Math.abs(centre.lon - 7.8632) < 0.0001);
  assert.equal(s.jumps[0]!.zoom, 13);
  assert.equal(s.ctx.router.page.value, 'map');
});

test('the list holds at most 10 entries, and two of the same name within 300 m are one', async () => {
  const many = Array.from({ length: 12 }, (_, i) => place(`N${i + 1}`, `Generated place ${i + 1}`, 46, 8));
  const s = await withSaved(
    'x',
    [...many, place('N71', 'Mürren', 46.559, 7.892), place('N72', 'MURREN', 46.56035, 7.892)],
    DAY,
    {
      online: false,
    },
  );
  await s.openPage();
  await s.type('generated');
  assert.equal(s.search.entries.value.length, 10);
  // Sorted by distance from Interlaken first: MURREN is the nearer one, and the first is kept.
  s.search.setText('murren');
  await s.p.settle();
  assert.deepEqual(s.titles(), ['MURREN']);
});

test('choosing an entry jumps the camera to it, keeps a zoom within 13 to 17 and goes back to the map', async () => {
  for (const [zoom, expected] of [
    [10, 13],
    [15.5, 15.5],
    [17, 17],
  ] as const) {
    const s = setup({ zoom });
    s.p.net.on(PHOTON, answerOf(EIGER));
    await s.openPage();
    await s.type('eiger');
    await s.p.run(1000);
    s.search.choose(0);
    await s.p.settle();
    assert.deepEqual(s.jumps, [{ centre: { lat: 46.57763, lon: 8.00547 }, zoom: expected }]);
    assert.equal(s.ctx.router.page.value, 'map');
  }
});

test('an extent that does not fit at zoom 13 gets the largest zoom at which it fits, at least 5', () => {
  const view = { widthPt: 400, heightPt: 850 };
  const wide: Place = { ...place('R1', 'Wide area', 46.7, 8.0), extent: [7.45, 46.75, 8.55, 46.65] };
  assert.ok(Math.abs(chosenZoom(wide, 12, view) - 8) < 0.01);
  const earth: Place = { ...place('R2', 'Earth', 0, 0), extent: [-180, 85, 180, -85] };
  assert.equal(chosenZoom(earth, 12, view), 5);
  const small: Place = { ...place('N1', 'Eiger', 46.57763, 8.00547), extent: [8.005, 46.578, 8.006, 46.5772] };
  assert.equal(chosenZoom(small, 12, view), 13);
  assert.equal(chosenZoom(small, 15, view), 15);
  assert.equal(chosenZoom(small, 18, view), 17);
  // Centred on the entry: an off-centre position needs the larger half.
  assert.ok(
    Math.abs(fitZoom({ lat: 0, lon: 0 }, [-1, 0.1, 3, -0.1], 512, 512) - Math.log2(512 / ((6 / 360) * 512))) < 1e-9,
  );
  // Across the antimeridian.
  assert.ok(
    Math.abs(fitZoom({ lat: 0, lon: 180 }, [179, 0.1, -179, -0.1], 512, 512) - Math.log2(512 / ((2 / 360) * 512))) <
      1e-6,
  );
  assert.equal(fitZoom({ lat: 1, lon: 1 }, [1, 1, 1, 1], 400, 800), Number.POSITIVE_INFINITY);
});

test('leaving the page cancels its work; opening it again starts with an empty text and the centre of that moment', async () => {
  const s = setup();
  s.p.net.on(PHOTON, { hold: true });
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  s.ctx.router.back();
  await s.p.settle();
  assert.equal(s.p.net.requests[0]!.state, 'cancelled');
  s.ctx.camera.jumpTo({ centre: { lat: 46.5935, lon: 7.9091 } });
  await s.openPage();
  assert.equal(s.search.text.value, '');
  assert.deepEqual(s.titles(), []);
  assert.equal(s.search.notice.value, null);
  await s.type('eiger');
  await s.p.run(1000);
  assert.match(s.p.net.requests[1]!.url, /lat=46\.6&lon=7\.9/);
});

// --- FIND-8: recent entries (change web-0-13) ------------------------------------------------------------

const recentTitles = (s: Setup): string[] => s.search.recent.value.map((r) => r.title);

/** Opens the page, types the text and leaves it without a choice. */
async function leaveWith(s: Setup, text: string): Promise<void> {
  await s.openPage();
  s.search.setText(text);
  await s.p.settle();
  s.ctx.router.back();
  await s.p.settle();
}

test('a text left without a choice is recorded trimmed and collapsed; an empty one and coordinates are not', async () => {
  const s = setup({ online: false });
  await s.openPage();
  assert.deepEqual(s.search.recent.value, []);
  s.ctx.router.back();
  await s.p.settle();
  await leaveWith(s, '   ');
  await leaveWith(s, '46.6863, 7.8632');
  await leaveWith(s, " 2'632'479,  1'170'652 ");
  await leaveWith(s, ' jungfrau   joch ');
  await s.openPage();
  assert.deepEqual(
    s.search.recent.value.map(({ title, line, distance }) => ({ title, line, distance })),
    [{ title: 'jungfrau joch', line: 'search', distance: '' }],
  );
});

test('the most recent first, a repeated text moves to the top as first recorded, 5 at most', async () => {
  const s = setup({ online: false });
  for (const text of ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot']) await leaveWith(s, text);
  await s.openPage();
  assert.deepEqual(recentTitles(s), ['foxtrot', 'echo', 'delta', 'charlie', 'bravo']);
  s.ctx.router.back();
  await s.p.settle();
  await leaveWith(s, 'CHARLIE');
  await s.openPage();
  assert.deepEqual(recentTitles(s), ['charlie', 'foxtrot', 'echo', 'delta', 'bravo']);
});

test('a chosen place is recorded once, with its distance from the centre when the page opened; the text is not', async () => {
  const s = setup();
  s.p.net.on(PHOTON, answerOf(EIGER));
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  s.search.choose(0);
  await s.p.settle();
  await s.openPage();
  await s.type('eig');
  await s.p.run(1000);
  s.search.choose(0);
  await s.p.settle();
  s.ctx.camera.jumpTo({ centre: INTERLAKEN });
  await s.openPage();
  assert.deepEqual(
    s.search.recent.value.map(({ title, distance }) => ({ title, distance })),
    [{ title: 'Eiger', distance: '16 km' }],
  );
  // Typing hides them; emptying the field shows them again.
  await s.type('x');
  assert.deepEqual(s.search.recent.value, []);
  s.search.setText('');
  await s.p.settle();
  assert.deepEqual(recentTitles(s), ['Eiger']);
});

test('choosing a recent place jumps to it; choosing a recent text puts it into the field and searches', async () => {
  const s = setup();
  s.p.net.on(PHOTON, answerOf(EIGER));
  await s.openPage();
  await s.type('eiger');
  await s.p.run(1000);
  s.search.choose(0);
  await s.p.settle();
  await leaveWith(s, 'eig');
  await s.openPage();
  assert.deepEqual(recentTitles(s), ['eig', 'Eiger']);
  s.search.chooseRecent(0);
  await s.p.run(1000);
  assert.equal(s.search.text.value, 'eig');
  assert.deepEqual(s.search.recent.value, []);
  assert.deepEqual(s.titles(), ['Eiger']);
  s.search.setText('');
  await s.p.settle();
  s.search.chooseRecent(1);
  await s.p.settle();
  assert.equal(s.ctx.router.page.value, 'map');
  assert.deepEqual(s.jumps.at(-1), { centre: { lat: 46.57763, lon: 8.00547 }, zoom: 13 });
});

test('recent entries are kept across a restart, and Clear saved places removes them', async () => {
  const first = setup({ online: false });
  await leaveWith(first, 'eiger');
  const again = setup({ online: false, storage: first.p.storage });
  await again.openPage();
  assert.deepEqual(recentTitles(again), ['eiger']);
  assert.deepEqual(await again.ctx.places.clear(), { ok: true });
  assert.deepEqual(again.search.recent.value, []);
  const third = setup({ online: false, storage: first.p.storage });
  await third.openPage();
  assert.deepEqual(third.search.recent.value, []);
});
