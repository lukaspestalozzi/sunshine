import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signal } from '@preact/signals';
import type { AppContext } from '../app/context.ts';
import { zoneRules } from '../core/time.ts';
import { DEFAULT_SETTINGS, type Settings } from '../data/settings-format.ts';
import { createFakePlatform, type FakePlatform } from '../platform/testing.ts';
import {
  createTimeSelection,
  earlierStep,
  laterStep,
  snapToStep,
  stepMinOf,
  type TimeSelection,
  wallTimeOn,
} from './selection.ts';

const MIN = 60_000;
const at = (iso: string): number => Date.parse(iso);

interface SetUp {
  platform: FakePlatform;
  selection: TimeSelection;
  overlayOn: ReturnType<typeof signal<boolean>>;
  settings: ReturnType<typeof signal<Settings>>;
}

async function setUp(start: string, zone = 'Europe/Zurich', s: Partial<Settings> = {}): Promise<SetUp> {
  const platform = createFakePlatform({ start: at(start), env: { zone } });
  const overlayOn = signal(false);
  const settings = signal<Settings>({ ...DEFAULT_SETTINGS, ...s });
  const ctx = {
    platform,
    settings: { values: settings },
    overlay: { on: overlayOn },
  } as unknown as AppContext;
  const selection = createTimeSelection(ctx);
  await platform.settle();
  return { platform, selection, overlayOn, settings };
}

test('at the launch the time is now truncated to the minute, on its date (INFO-4, CLOCK-2)', async () => {
  const { selection } = await setUp('2025-12-21T07:05:45Z');
  assert.equal(selection.time.value, at('2025-12-21T07:05:00Z'));
  assert.deepEqual(selection.date.value, { y: 2025, m: 12, d: 21 });
  assert.equal(selection.zone.value.id, 'Europe/Zurich');
  assert.equal(selection.followsNow.value, true);
  assert.equal(selection.stepMin.value, 5);
  assert.equal(selection.steps.value.length, 288);
  assert.equal(selection.steps.value[0], at('2025-12-20T23:00:00Z'));
});

test('the time does not follow the clock; Now takes the current minute and date (INFO-4)', async () => {
  const { platform, selection } = await setUp('2025-12-21T22:58:30Z');
  await platform.run(120_000);
  assert.equal(selection.time.value, at('2025-12-21T22:58:00Z'));
  assert.deepEqual(platform.clock.waiting(), []);
  selection.setNow();
  assert.equal(selection.time.value, at('2025-12-21T23:00:00Z'));
  assert.deepEqual(selection.date.value, { y: 2025, m: 12, d: 22 });
  assert.equal(selection.followsNow.value, true);
});

test('a time and a date set by the user leave Now (INFO-4)', async () => {
  const { selection } = await setUp('2025-12-21T11:00:00Z');
  selection.setTime(at('2025-12-21T14:47:31Z'));
  assert.equal(selection.time.value, at('2025-12-21T14:47:00Z'), 'to the minute');
  assert.equal(selection.followsNow.value, false);
  selection.setNow();
  assert.equal(selection.followsNow.value, true);
  selection.setDate({ y: 2026, m: 6, d: 21 });
  assert.equal(selection.followsNow.value, false);
});

test('a new date keeps the wall-clock time (INFO-4)', async () => {
  const { selection } = await setUp('2025-12-21T07:05:00Z');
  selection.setDate({ y: 2026, m: 6, d: 21 });
  assert.deepEqual(selection.date.value, { y: 2026, m: 6, d: 21 });
  assert.equal(selection.time.value, at('2026-06-21T06:05:00Z'), '08:05 UTC+2');
  assert.equal(selection.steps.value[0], at('2026-06-20T22:00:00Z'));
});

test('a date whose kept time is skipped moves forward by the gap; a repeated one is the first (CLOCK-2)', async () => {
  const skipped = await setUp('2025-03-29T01:30:00Z');
  skipped.selection.setDate({ y: 2025, m: 3, d: 30 });
  assert.equal(skipped.selection.time.value, at('2025-03-30T01:30:00Z'), '03:30 UTC+2');
  const twice = await setUp('2025-10-25T00:30:00Z');
  twice.selection.setDate({ y: 2025, m: 10, d: 26 });
  assert.equal(twice.selection.time.value, at('2025-10-26T00:30:00Z'), '02:30 UTC+2');
});

test('the days of a clock change have 276 and 300 steps (CLOCK-3, CLOCK-4)', async () => {
  const spring = await setUp('2025-03-30T10:00:00Z');
  assert.equal(spring.selection.steps.value.length, 276);
  const autumn = await setUp('2025-10-26T11:00:00Z');
  assert.equal(autumn.selection.steps.value.length, 300);
});

test('a time outside the selected day selects its date', async () => {
  const { selection } = await setUp('2025-12-21T11:00:00Z');
  selection.setTime(at('2025-12-22T11:00:00Z'));
  assert.deepEqual(selection.date.value, { y: 2025, m: 12, d: 22 });
});

test('Sun & shade moves the time to the nearest step of the resolution, and the move sticks (INFO-5)', async () => {
  const { selection, overlayOn, settings } = await setUp('2025-12-21T11:02:00Z');
  overlayOn.value = true;
  assert.equal(selection.time.value, at('2025-12-21T11:00:00Z'));
  overlayOn.value = false;
  assert.equal(selection.time.value, at('2025-12-21T11:00:00Z'));
  selection.setTime(at('2025-12-21T11:03:00Z'));
  overlayOn.value = true;
  assert.equal(selection.time.value, at('2025-12-21T11:05:00Z'));
  settings.value = { ...settings.value, shadeResolution: 'fast' } as Settings;
  assert.equal(selection.stepMin.value, 10);
  assert.equal(selection.steps.value.length, 144);
  assert.equal(selection.time.value, at('2025-12-21T11:10:00Z'), 'a half goes to the later step');
  selection.setTime(at('2025-12-21T22:58:00Z'));
  assert.equal(selection.time.value, at('2025-12-21T22:50:00Z'), 'after the last step: the last step');
});

test('Now with Sun & shade selects the step nearest the current time (INFO-5)', async () => {
  const { platform, selection, overlayOn } = await setUp('2025-12-21T11:00:00Z');
  overlayOn.value = true;
  await platform.run(7 * MIN);
  selection.setNow();
  assert.equal(selection.time.value, at('2025-12-21T11:05:00Z'));
});

test('a custom step applies with Sun & shade only (OVL-9)', () => {
  const custom = { ...DEFAULT_SETTINGS, shadeResolution: 'custom', customStepMin: 30 } as Settings;
  assert.equal(stepMinOf(custom, false), 5);
  assert.equal(stepMinOf(custom, true), 30);
  assert.equal(stepMinOf({ ...DEFAULT_SETTINGS, shadeResolution: 'detailed' }, true), 5);
  assert.equal(stepMinOf({ ...DEFAULT_SETTINGS, shadeResolution: 'fast' }, true), 10);
});

test('the zone is read again at the return to the front; the instant stays (CLOCK-1)', async () => {
  const { platform, selection } = await setUp('2025-12-21T11:00:00Z');
  platform.env.set({ zone: 'America/New_York' });
  assert.equal(selection.zone.value.id, 'Europe/Zurich', 'not before the return');
  platform.env.set({ visible: false });
  platform.env.set({ visible: true });
  assert.equal(selection.zone.value.id, 'America/New_York');
  assert.equal(selection.time.value, at('2025-12-21T11:00:00Z'));
  assert.deepEqual(selection.date.value, { y: 2025, m: 12, d: 21 });
  assert.equal(selection.steps.value[0], at('2025-12-21T05:00:00Z'));
});

test('a day whose 00:00 is skipped starts after the gap (CLOCK-3)', async () => {
  const { selection } = await setUp('2025-03-30T09:00:00Z', 'Asia/Beirut');
  assert.equal(selection.steps.value.length, 276);
  const z = zoneRules('Asia/Beirut');
  selection.setTime(wallTimeOn(selection.date.value, 0, 0, z));
  assert.equal(selection.time.value, at('2025-03-29T22:00:00Z'), '01:00 UTC+3');
});

test('Earlier and Later go one step, also from a time between steps, and stop at the ends (INFO-5)', () => {
  const steps = [0, 5, 10, 15].map((m) => m * MIN);
  assert.equal(laterStep(5 * MIN, steps), 10 * MIN);
  assert.equal(earlierStep(5 * MIN, steps), 0);
  assert.equal(laterStep(7 * MIN, steps), 10 * MIN);
  assert.equal(earlierStep(7 * MIN, steps), 5 * MIN);
  assert.equal(earlierStep(0, steps), null);
  assert.equal(laterStep(15 * MIN, steps), null);
  assert.equal(laterStep(18 * MIN, steps), null);
  assert.equal(earlierStep(18 * MIN, steps), 15 * MIN);
  assert.equal(laterStep(0, []), null);
  assert.equal(snapToStep(7.5 * MIN, steps, 5), 10 * MIN);
});

test('an unknown zone of the browser is read as UTC', async () => {
  const { selection } = await setUp('2025-12-21T11:00:00Z', 'Nowhere/Atlantis');
  assert.equal(selection.zone.value.id, 'UTC');
});
