// The steps of storage (openspec/STEPS.md 6.5: 33 to 36, 40 to 42, 207, 258; 6.14: 179, 180).
// Package 07.
//
// Stored data is written and read in the site's own storage on the harness's blank page, in the
// app's own format: the settings by `data/settings-format.ts`, the saved places and answers by
// `data/places-format.ts` (`PLACE_DB`, `answerKey`, `savedPlace`), the cache of the browser by
// `world.cache` (4.6 item 14). Faults are the stand-in of `harness/page/storage-faults.ts`. Every
// one takes no S; none waits.

import {
  alternatives,
  arg,
  args,
  count,
  countHolds,
  duration,
  key,
  num,
  optionals,
  text,
  whole,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import { whitePng } from '../harness/servers.ts';
import { answerText, generatedAnswers, generatedPlaces, placeRows, placesOfRows } from '../harness/storage.ts';
import type { World } from '../harness/world.ts';

type SettingsFormat = typeof import('../../src/data/settings-format.ts');
type PlacesFormat = typeof import('../../src/data/places-format.ts');

/** The app's formats, loaded when a step needs them, so that a format that cannot load fails that step only. */
async function load<T>(what: string, file: string, importer: () => Promise<T>): Promise<T> {
  try {
    return await importer();
  } catch (error) {
    throw new Error(
      `the format of ${what} cannot be loaded (web/src/data/${file}, D4.6): ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
const settingsFormat = (): Promise<SettingsFormat> =>
  load('the stored settings', 'settings-format.ts', () => import('../../src/data/settings-format.ts'));
const placesFormat = (): Promise<PlacesFormat> =>
  load('the saved places', 'places-format.ts', () => import('../../src/data/places-format.ts'));

/** The rows of a table with the columns `setting` and `value`. */
function settingRows(table: readonly (readonly string[])[] | null): { setting: string; value: string }[] {
  if (table === null) throw new Error('the step needs a table with the columns `setting` and `value`');
  const [header, ...rows] = table;
  const settingAt = header?.indexOf('setting') ?? -1;
  const valueAt = header?.indexOf('value') ?? -1;
  if (header?.length !== 2 || settingAt < 0 || valueAt < 0) {
    throw new Error(`the table's columns are \`setting\` and \`value\`, not ${JSON.stringify(header)}`);
  }
  return rows.map((row) => ({ setting: row[settingAt] ?? '', value: row[valueAt] ?? '' }));
}

function beforeLaunch(world: World, step: number): void {
  if (world.running) throw new Error(`step ${step} sets stored data before the launch: the app is running`);
}

async function storeSettings(world: World, rows: readonly { setting: string; value: string }[]): Promise<void> {
  const format = await settingsFormat();
  await world.storage.setEntries(format.entriesFromLabels(rows));
}

// 33: the stored settings are:
// Each row is one entry of `localStorage`, by `entriesFromLabels` of the settings' format: the value the
// Settings page shows (`on`, `off` for a switch), `Sun & shade cell` and `Sun & shade step`, `Last view` as
// `{position} at map zoom {zoom}`, `Details` and `First-run hint`. A value that is not allowed is stored as
// written; `unreadable` stores a text that no value can be read from. A setting of the apps only (such as
// `Browsed tiles limit`) fails the step: the website stores no such entry.
defineStep(33, async (world, call) => {
  beforeLaunch(world, 33);
  await storeSettings(world, settingRows(call.table));
});

// 34: the stored settings cannot be read as a whole
// From the next launch on, reading the site's `localStorage` throws an error in the app's page (its
// `getItem` and `key`), while writing still works (STATE-4: storage that cannot be read). Clearing the site's
// data (step 42) ends it.
defineStep(34, async (world) => {
  beforeLaunch(world, 34);
  world.storage.makeUnreadable();
});

// 35: the first-run hint has been dismissed
// As the row `First-run hint`, `dismissed` of step 33.
defineStep(35, async (world) => {
  beforeLaunch(world, 35);
  await storeSettings(world, [{ setting: 'First-run hint', value: 'dismissed' }]);
});

// 36: the app has saved the answer to {text} for the rounded crosshair {n}, {n}, received {duration} ago,
//     with these places:
// The table as step 18's. The places that FIND-4 keeps (`placesOfRows`: titles and second lines as the
// harness reads FIND-4) are saved by `savedPlace`, each once per map object, and the answer by `answerKey`
// of the text as written (it is the text as NETW-7 sends it) and the bias, with the kept places' ids in
// the rows' order; all received that long before S. An answer without places is saved too (FIND-5).
defineStep(36, async (world, call) => {
  beforeLaunch(world, 36);
  if (call.table === null) throw new Error('the step needs the table of step 18');
  const format = await placesFormat();
  const query = text(arg(call, 'text'));
  const bias = { lat: num(arg(call, 'n', 0)), lon: num(arg(call, 'n', 1)) };
  const receivedAt = world.clock.now() - duration(arg(call, 'duration'));
  const places = placesOfRows(placeRows(call.table));
  await world.storage.write(format.PLACE_DB, {
    places: places.map((p) => format.savedPlace(p, receivedAt)),
    answers: [{ key: format.answerKey(query, bias), receivedAt, placeIds: places.map((p) => p.id) }],
  });
});

// 40: the browser refuses storage for the site
// From now on, in the app's pages: reading `localStorage` throws a `SecurityError`, and `indexedDB.open`
// fails (D5.5). Before the launch, or while the app runs.
defineStep(40, async (world) => {
  await world.storage.refuse();
});

// 41: removing {stored} fails
// `the saved places`: the next removal of stored data in the app's page fails once: the transaction of the
// next `clear` or `delete` of an object store aborts (nothing of it is removed), or the next
// `deleteDatabase` fails. The website keeps no browsed tiles of its own (KEEP-1 is the apps'): `some browsed
// tiles` fails the step.
defineStep(41, async (world, call) => {
  const stored = arg(call, 'stored');
  if (stored !== 'the saved places') {
    throw new Error(
      `the website keeps no ${stored.replace(/^some /, '')} of its own: only the apps remove them (REG-7)`,
    );
  }
  await world.storage.failNextRemoval();
});

// 42: the user clears the app's data
// While the app is closed (the step fails while it runs): the site's data is cleared, in Chromium by CDP
// `Storage.clearDataForOrigin`, elsewhere `localStorage` and every database on the blank page; the
// harness's HTTP cache and the location access that the browser remembers go too. A fresh install.
defineStep(42, async (world) => {
  await world.storage.clear();
});

// 207: the browser has cached the map/elevation tile {key}, received {duration} ago( with the header {text})
// Before the launch: `world.cache.put` with the tile's address as the website requests it (SRC-1) and the
// answer of the simulated world: a map tile the white PNG of 4.1, an elevation tile from the scenario's
// terrain, which must answer HTTP 200; with the header added. The answer rules of 6.2 are not applied:
// the cache holds the default answer of 4.1 with the header of the step.
defineStep(207, async (world, call) => {
  beforeLaunch(world, 207);
  const tiles = alternatives(call)[0] as 'map' | 'elevation';
  const k = key(arg(call, 'key'));
  const receivedAt = world.clock.now() - duration(arg(call, 'duration'));
  const headers: Record<string, string> = {};
  if (optionals(call)[0] === true) {
    const written = text(arg(call, 'text'));
    const colon = written.indexOf(':');
    if (colon <= 0) throw new Error(`\`${written}\` is no header: it is written \`Name: value\``);
    headers[written.slice(0, colon).trim()] = written.slice(colon + 1).trim();
  }
  if (tiles === 'map') {
    const url = `https://tile.opentopomap.org/${k.z}/${k.x}/${k.y}.png`;
    world.cache.put(
      url,
      { status: 200, headers: { 'Content-Type': 'image/png', ...headers }, body: whitePng() },
      receivedAt,
    );
    return;
  }
  const answer = await world.terrain.tile(k);
  if (answer.status !== 200) {
    throw new Error(
      `the terrain answers the elevation tile ${k.z}/${k.x}/${k.y} with HTTP ${answer.status}: the browser caches only an answer of HTTP 200 here`,
    );
  }
  const url = `https://tiles.mapterhorn.com/${k.z}/${k.x}/${k.y}.webp`;
  world.cache.put(url, { ...answer, headers: { ...answer.headers, ...headers } }, receivedAt);
});

// 258: the app has saved {n} generated places and {n} generated answers, the newest received {duration} ago
// `Generated place 1` to `n` at 46.0° N, 8.0° E, each its own map object, without a second line, and answers
// without places to `generated 1` to `n` at the bias 46.8, 8.2, by `savedPlace` and `answerKey`; number 1 saved
// longest ago, each next one 1 s later, the last one that long before S. Written in batches.
defineStep(258, async (world, call) => {
  beforeLaunch(world, 258);
  const format = await placesFormat();
  const [placesN, answersN] = args(call, 'n').map(whole) as [number, number];
  const newestAt = world.clock.now() - duration(arg(call, 'duration'));
  await world.storage.write(format.PLACE_DB, {
    places: generatedPlaces(placesN, newestAt).map(({ savedAt, ...place }) => format.savedPlace(place, savedAt)),
    answers: generatedAnswers(answersN, newestAt).map((a) => ({
      key: format.answerKey(a.text, { lat: 46.8, lon: 8.2 }),
      receivedAt: a.receivedAt,
      placeIds: [],
    })),
  });
});

// 179: the app has saved {count} place/places( titled {text})
// The records of the store `places` of the site's database now, or those whose title is the text exactly;
// none where the database does not exist.
defineStep(179, async (world, call) => {
  const format = await placesFormat();
  const wanted = count(arg(call, 'count'));
  const titled = optionals(call)[0] === true ? text(arg(call, 'text')) : null;
  const found = await world.storage.count(format.PLACE_DB, 'places', titled);
  if (!countHolds(wanted, found)) {
    throw new Error(`the app has saved ${found} place(s)${titled === null ? '' : ` titled \`${titled}\``}`);
  }
});

// 180: the app has( not) saved an answer to {text}
// A record of the store `answers` whose key is `answerKey` of the text, as written (the text as NETW-7 sends
// it), at any bias.
defineStep(180, async (world, call) => {
  const format = await placesFormat();
  const not = optionals(call)[0] === true;
  const wanted = text(arg(call, 'text'));
  const keys = await world.storage.keys(format.PLACE_DB, 'answers');
  const odd = keys.filter((k) => answerText(k, format.answerKey) === null);
  if (odd.length > 0)
    throw new Error(`saved answers have keys that answerKey does not give: ${odd.slice(0, 3).join(', ')}`);
  const saved = keys.filter((k) => answerText(k, format.answerKey) === wanted);
  if (not && saved.length > 0) throw new Error(`the app has saved an answer to \`${wanted}\`: ${saved.join(', ')}`);
  if (!not && saved.length === 0) throw new Error(`the app has saved no answer to \`${wanted}\``);
});
