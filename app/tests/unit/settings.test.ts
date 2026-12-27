import { expect, test } from 'vitest';
import { keepSettings, restoreSettings, settings } from '../../src/state/settings';

const now = () => Object.fromEntries(Object.entries(settings).map(([name, { value }]) => [name, value]));
const DEFAULTS = { coordinates: 'Decimal', keepScreenOn: false, startAt: 'Last view' };

test.each([
  null,
  '',
  'Decimal',
  'null',
  '[]',
  '{}',
  '{"coordinates":"decimal","keepScreenOn":"true","startAt":"My location"}',
  '{"coordinates":null,"keepScreenOn":1,"startAt":["Alps overview"]}',
])('E02-REQ-16, STATE-4: %s gives the defaults of CFG-1', (kept) => {
  restoreSettings('{"coordinates":"Swiss grid LV95","keepScreenOn":true,"startAt":"Alps overview"}');
  restoreSettings(kept);
  expect(now()).toEqual(DEFAULTS);
});

test('E02-REQ-16: each value falls back on its own', () => {
  restoreSettings('{"coordinates":"Swiss grid LV95","keepScreenOn":null,"startAt":"Alps overview"}');
  expect(now()).toEqual({ coordinates: 'Swiss grid LV95', keepScreenOn: false, startAt: 'Alps overview' });
});

test('E02-REQ-15: every change is kept at once, and comes back', () => {
  restoreSettings(null);
  const kept: string[] = [];
  keepSettings({ keepSettings: (text) => kept.push(text) });
  expect(kept).toEqual([]);
  settings.coordinates.value = 'Degrees, minutes, seconds';
  settings.keepScreenOn.value = true;
  settings.startAt.value = 'Alps overview';
  expect(kept.length).toBe(3);
  const chosen = now();
  restoreSettings(null);
  expect(now()).toEqual(DEFAULTS);
  restoreSettings(kept[2] as string);
  expect(now()).toEqual(chosen);
});
