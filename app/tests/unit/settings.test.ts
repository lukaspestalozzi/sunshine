import { expect, test } from 'vitest';
import { keepSettings, limitKeptTiles, restoreSettings, settings } from '../../src/state/settings';

const now = () => Object.fromEntries(Object.entries(settings).map(([name, { value }]) => [name, value]));
const DEFAULTS = {
  coordinates: 'Decimal',
  keepScreenOn: false,
  startAt: 'Last view',
  browsedTilesLimit: '512 MiB',
  timings: false,
  tiles: false,
  detailsOpen: false,
  hintDismissed: false,
};
const OTHERS = {
  coordinates: 'Swiss grid LV95',
  keepScreenOn: true,
  startAt: 'Alps overview',
  browsedTilesLimit: '128 MiB',
  timings: true,
  tiles: true,
  detailsOpen: true,
  hintDismissed: true,
};

test.each([
  null,
  '',
  'Decimal',
  'null',
  '[]',
  '{}',
  '{"coordinates":"decimal","keepScreenOn":"true","startAt":"My location","browsedTilesLimit":"64 MiB","timings":"on","tiles":0,"detailsOpen":"yes","hintDismissed":1}',
  '{"coordinates":null,"keepScreenOn":1,"startAt":["Alps overview"],"browsedTilesLimit":128,"timings":null,"tiles":{},"detailsOpen":null,"hintDismissed":[]}',
])('E02-REQ-16, STATE-4: %s gives the defaults of CFG-1', (kept) => {
  restoreSettings(JSON.stringify(OTHERS));
  expect(now()).toEqual(OTHERS);
  restoreSettings(kept);
  expect(now()).toEqual(DEFAULTS);
});

test('E02-REQ-16: each value falls back on its own', () => {
  restoreSettings(JSON.stringify({ ...OTHERS, keepScreenOn: null, browsedTilesLimit: '100 MiB' }));
  expect(now()).toEqual({ ...OTHERS, keepScreenOn: false, browsedTilesLimit: '512 MiB' });
});

test('E03-REQ-35, E03-REQ-36: the settings of 0.7.0 stay, and what is new begins with its default', () => {
  restoreSettings(
    '{"coordinates":"Swiss grid LV95","keepScreenOn":true,"startAt":"Alps overview","browsedTilesLimit":"128 MiB","timings":true,"tiles":true}',
  );
  expect(now()).toEqual({ ...OTHERS, detailsOpen: false, hintDismissed: false });
});

test('E02-REQ-15: every change is kept at once, and comes back', () => {
  restoreSettings(null);
  const kept: string[] = [];
  keepSettings({ keepSettings: (text) => kept.push(text) });
  expect(kept).toEqual([]);
  settings.coordinates.value = 'Degrees, minutes, seconds';
  settings.keepScreenOn.value = true;
  settings.startAt.value = 'Alps overview';
  settings.browsedTilesLimit.value = '2048 MiB';
  settings.timings.value = true;
  settings.tiles.value = true;
  settings.detailsOpen.value = true;
  settings.hintDismissed.value = true;
  expect(kept.length).toBe(8);
  const chosen = now();
  restoreSettings(null);
  expect(now()).toEqual(DEFAULTS);
  restoreSettings(kept[7] as string);
  expect(now()).toEqual(chosen);
});

test('E02-REQ-19, E02-REQ-29: the phone hears the limit at the start and at every change of it alone', () => {
  restoreSettings('{"browsedTilesLimit":"256 MiB"}');
  const told: number[] = [];
  limitKeptTiles({ keptTiles: { limit: (mebibytes) => told.push(mebibytes), clear: async () => true } });
  expect(told).toEqual([256]);
  settings.tiles.value = true;
  settings.browsedTilesLimit.value = '2048 MiB';
  expect(told).toEqual([256, 2048]);
});
