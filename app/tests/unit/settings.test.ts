import { expect, test } from 'vitest';
import { keepSettings, limitKeptTiles, restoreSettings, settings } from '../../src/state/settings';

const now = () => Object.fromEntries(Object.entries(settings).map(([name, { value }]) => [name, value]));
const DEFAULTS = {
  coordinates: 'Decimal',
  keepScreenOn: false,
  startAt: 'Last view',
  browsedTilesLimit: '512 MiB',
  reuseSearches: '30 days',
  overlayOpacity: 60,
  shadeResolution: 'Normal',
  customCell: 2,
  customStep: 5,
  timings: false,
  tiles: false,
  dayState: false,
  agreementCheck: false,
  map: 'OpenTopoMap',
  skiRoutes: false,
  overlay: false,
  detailsOpen: false,
  hintDismissed: false,
};
const OTHERS = {
  coordinates: 'Swiss grid LV95',
  keepScreenOn: true,
  startAt: 'Alps overview',
  browsedTilesLimit: '128 MiB',
  reuseSearches: '365 days',
  overlayOpacity: 90,
  shadeResolution: 'Custom',
  customCell: 8,
  customStep: 30,
  timings: true,
  tiles: true,
  dayState: true,
  agreementCheck: true,
  map: 'Swiss winter map',
  skiRoutes: true,
  overlay: true,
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
  '{"coordinates":"decimal","keepScreenOn":"true","startAt":"Here","browsedTilesLimit":"64 MiB","reuseSearches":"2 days","overlayOpacity":65,"shadeResolution":"Slow","customCell":9,"customStep":"5","timings":"on","tiles":0,"dayState":"yes","agreementCheck":1,"map":"Winter","skiRoutes":"on","overlay":"on","detailsOpen":"yes","hintDismissed":1}',
  '{"coordinates":null,"keepScreenOn":1,"startAt":["Alps overview"],"browsedTilesLimit":128,"reuseSearches":30,"overlayOpacity":"60","shadeResolution":2,"customCell":2.5,"customStep":25,"timings":null,"tiles":{},"dayState":null,"agreementCheck":[],"map":1,"skiRoutes":1,"overlay":null,"detailsOpen":null,"hintDismissed":[]}',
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

test('E04-REQ-38: each of the new values falls back on its own', () => {
  restoreSettings(JSON.stringify({ ...OTHERS, customCell: 9, overlayOpacity: 100 }));
  expect(now()).toEqual({ ...OTHERS, customCell: 2, overlayOpacity: 60 });
});

test('E04-REQ-03, E04-REQ-38: the settings of 0.9.0 stay, and what is new begins with its default', () => {
  const { coordinates, keepScreenOn, startAt, browsedTilesLimit, timings, tiles, detailsOpen, hintDismissed } = OTHERS;
  const old = { coordinates, keepScreenOn, startAt, browsedTilesLimit, timings, tiles, detailsOpen, hintDismissed };
  restoreSettings(JSON.stringify(old));
  expect(now()).toEqual({ ...DEFAULTS, ...old });
});

test('E05-REQ-32: the settings of 0.11.0 stay, and `Reuse searches for` begins with its default', () => {
  const { reuseSearches: _, ...old } = OTHERS;
  restoreSettings(JSON.stringify(old));
  expect(now()).toEqual({ ...OTHERS, reuseSearches: '30 days' });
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
  settings.reuseSearches.value = '1 hour';
  settings.timings.value = true;
  settings.tiles.value = true;
  settings.overlayOpacity.value = 20;
  settings.shadeResolution.value = 'Detailed';
  settings.customCell.value = 1;
  settings.customStep.value = 20;
  settings.dayState.value = true;
  settings.agreementCheck.value = true;
  settings.map.value = 'Swiss winter map';
  settings.skiRoutes.value = true;
  settings.overlay.value = true;
  settings.detailsOpen.value = true;
  settings.hintDismissed.value = true;
  expect(kept.length).toBe(18);
  const chosen = now();
  restoreSettings(null);
  expect(now()).toEqual(DEFAULTS);
  restoreSettings(kept[17] as string);
  expect(now()).toEqual(chosen);
});

test('E02-REQ-19, E02-REQ-29: the phone hears the limit at the start and at every change of it alone', () => {
  restoreSettings('{"browsedTilesLimit":"256 MiB"}');
  const told: number[] = [];
  limitKeptTiles({ keptTiles: { limit: (mebibytes) => told.push(mebibytes) } });
  expect(told).toEqual([256]);
  settings.tiles.value = true;
  settings.browsedTilesLimit.value = '2048 MiB';
  expect(told).toEqual([256, 2048]);
});
