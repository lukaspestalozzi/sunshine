/** STEPS.md 6.5 Storage: steps 33–36, 40–42 and 207 (37–39, 43 and 208 are for the apps). */
import type { TileKind } from '../../../src/e2e/test-api';
import { given, unavailable } from '../support/define';
import type { TileKeyValue } from '../support/params';
import { placeRows } from '../support/places-table';
import { addSettings } from '../support/storage-seed';
import type { ScenarioWorld } from '../support/world';

/** "Before the launch": while the app is not running; the data reach it at its next launch. */
function beforeLaunch(w: ScenarioWorld, step: number): void {
  if (w.running) throw new Error(`step ${step} is only allowed before the launch (the app is running)`);
}

given(33, 'the stored settings are:', async (w, { rows, header }) => {
  beforeLaunch(w, 33);
  if (header.length !== 2 || header[0] !== 'setting' || header[1] !== 'value')
    throw new Error('the columns are setting and value');
  addSettings(
    w,
    rows.map((r) => ({ setting: r['setting']!, value: r['value']! })),
  );
});

given(34, 'the stored settings cannot be read as a whole', async (w) => {
  beforeLaunch(w, 34);
  (w.storage.seed ??= {}).settingsUnreadable = true;
});

given(35, 'the first-run hint has been dismissed', async (w) => {
  beforeLaunch(w, 35);
  addSettings(w, [{ setting: 'First-run hint', value: 'dismissed' }]);
});

given(
  36,
  'the app has saved the answer to {text} for the rounded crosshair {n}, {n}, received {duration} ago, with these places:',
  async (w, { p: [text, lat, lon, ago], rows, header }) => {
    beforeLaunch(w, 36);
    // Saved places and a saved answer (SRCH-20), as if Photon had answered the normalized text at
    // that rounded crosshair that long before S at the launch.
    w.storage.answersAgo.push({
      text: text as string,
      rounded: { lat: lat as number, lon: lon as number },
      places: placeRows(rows, header),
      agoMs: ago as number,
    });
  },
);

given(40, 'the browser refuses storage for the site', async (w) => {
  beforeLaunch(w, 40);
  w.storage.refused = true;
});

given(41, 'removing {stored} fails', async (w, { p: [what] }) => {
  if (what === 'some browsed tiles') unavailable('the website keeps no browsed tiles (STORE-6)');
  w.storage.failNextRemoval = 'saved-places';
  if (w.running) await w.seam((api) => api.world.failNextRemoval('saved-places'), null);
});

given(42, "the user clears the app's data", async (w) => {
  if (w.running) throw new Error('step 42 happens while the app is closed (close it first)');
  // Web: the site's data cleared, a fresh install; what earlier steps stored is gone with it, the
  // browser's HTTP cache too (the e2e build clears the site's storage at the next launch).
  w.storage.clearBeforeLaunch = true;
  w.storage.seed = null;
  w.storage.answersAgo = [];
  w.httpCache = [];
  w.httpCacheAgo = [];
});

given(
  207,
  'the browser has cached the map/elevation tile {key}, received {duration} ago( with the header {text})',
  async (w, { alt: [kind], p: [k, ago, header] }) => {
    beforeLaunch(w, 207);
    w.httpCacheAgo.push({
      kind: (kind === 'map' ? 'map' : 'dem') as TileKind,
      key: (k as TileKeyValue).key,
      header: (header as string | undefined) ?? null,
      agoMs: ago as number,
    });
  },
);
