import { INTERLAKEN as AT_13, LAUTERBRUNNEN, type MapPage } from './map-page.ts';
import { cellsAt, type Job, NOON, open, OverlayPage, samplesOf } from './overlay.ts';
import { ALONE, expect, test } from './test.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const INTERLAKEN = { ...AT_13, zoom: 12 };
const MINUTE_MS = 60_000;

/** Opens the map with the debug lines of the day. `Fast` has half the steps, with a quarter of the cells. */
const openDay = (sunshine: MapPage, settings: Record<string, unknown> = {}, time = NOON) =>
  open(sunshine, { time, settings: { dayState: true, timings: true, shadeResolution: 'Fast', ...settings } });

const stepsOf = (jobs: readonly Job[]) => jobs.filter(({ kind }) => kind === 'step');
const stepsSince = async (overlay: OverlayPage, count: number) => stepsOf((await overlay.jobs()).slice(count));

/** What the screen shows against the cells that are computed here. */
async function differences(overlay: OverlayPage, view: Parameters<typeof samplesOf>[1], found: Parameters<typeof samplesOf>[0]) {
  const { points, looks } = samplesOf(found, view, Math.round(22 / found.area.cellPt));
  await overlay.onlyTheMap();
  const seen = await overlay.looksAt(points);
  await overlay.onlyTheMap(false);
  expect(points.length).toBeGreaterThan(500);
  expect(new Set(looks).size).toBe(2);
  return seen.flatMap((look, i) => (look === looks[i] ? [] : [`${points[i]}: ${look} in place of ${looks[i]}`]));
}

test('E04-REQ-25: every step of the day becomes ready, the nearest first, with the cells that it has by itself', async ({ sunshine }) => {
  const overlay = await openDay(sunshine, { shadeResolution: 'Normal' });
  await overlay.dayIsReady();
  expect(await sunshine.debugValue('Steps ready')).toBe('101 of 101');
  expect(await sunshine.debugValue('Whole day')).toMatch(/^\d+ s$/);
  const steps = await overlay.steps();
  expect(steps.slice(0, 7)).toEqual(['12:00', '12:05', '11:55', '12:10', '11:50', '12:15', '11:45']);
  expect(new Set(steps).size).toBe(101);
  const far = steps.map((time) => Math.abs(Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) - 720));
  expect(far).toEqual(far.toSorted((a, b) => a - b));
  const view = await overlay.view(INTERLAKEN);
  for (const [key, count, time] of [['ArrowLeft', 30, '09:30'], ['ArrowRight', 65, '14:55']] as const) {
    for (let i = 0; i < count; i++) await sunshine.sun.press(key);
    await expect(sunshine.time).toHaveText(time);
    expect(await differences(overlay, view, await cellsAt(view, `2025-12-21T${time}:00+01:00`))).toEqual([]);
  }
  expect((await overlay.steps()).length).toBe(101);
});

test('E04-REQ-26: a ready step is there within 100 ms and without a notice, also when the switch comes on', ALONE, async ({ sunshine }) => {
  const overlay = await openDay(sunshine, { shadeResolution: 'Normal' });
  await overlay.dayIsReady();
  const count = (await overlay.jobs()).length;
  await sunshine.page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    new MutationObserver(() => {
      const isComputing = document.querySelector('.overlay-switch[aria-checked=true][data-computing=true]');
      if (isComputing || document.querySelector('.notice')) said.push('It says that it computes');
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  const took = [];
  for (let i = 0; i < 40; i++) took.push(await overlay.timeToShow(sunshine.sun, i % 8 < 6 ? 'ArrowRight' : 'ArrowLeft'));
  expect(Math.max(...took)).toBeLessThanOrEqual(100);
  await overlay.switch.click();
  await expect(overlay.switch).not.toBeChecked();
  expect(await overlay.timeToShow(overlay.switch)).toBeLessThanOrEqual(100);
  // Dragged there and back, each step is drawn.
  const draws = () => sunshine.page.evaluate(() => (window as unknown as { overlayDraws: number[] }).overlayDraws.length);
  const before = await draws();
  const { mouse } = sunshine.page;
  const { x, y } = await sunshine.page.locator('.grip').evaluate((grip) => grip.getBoundingClientRect().toJSON());
  await mouse.move(x + 24, y + 24);
  await mouse.down();
  for (let i = 0; i <= 60; i++) {
    await mouse.move(x + 24 - 4 * Math.min(i, 60 - i), y + 24);
    await sunshine.frames(1);
  }
  await mouse.up();
  expect((await draws()) - before).toBeGreaterThan(40);
  expect(await sunshine.page.evaluate(() => (window as unknown as { said: string[] }).said)).toEqual([]);
  expect((await overlay.jobs()).length).toBe(count);
});

test('E04-REQ-27: a time far away comes before the rest of the day, then those near it, and no kept step comes again', async ({ sunshine }) => {
  const overlay = await openDay(sunshine, { shadeResolution: 'Normal' });
  await sunshine.sun.evaluate((sun) => {
    for (let i = 0; i < 40; i++) sun.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  });
  await overlay.isThere();
  await expect(sunshine.time).toHaveText('15:20');
  await overlay.dayIsReady();
  const jobs = stepsOf(await overlay.jobs());
  const done = jobs.filter(({ done }) => done).map(({ instant }) => Math.round(instant / (5 * MINUTE_MS)));
  expect(new Set(done).size).toBe(101);
  // The answer that is on its way while the time is chosen counts for nothing, and its step comes again.
  expect(done.length).toBeLessThanOrEqual(102);
  const steps = await overlay.steps();
  const at = steps.indexOf('15:20');
  expect(at).toBeLessThan(60);
  expect(steps.slice(at, at + 5)).toEqual(['15:20', '15:25', '15:15', '15:30', '15:10']);
});

for (const [what, leave, comeBack] of [
  ['switched off', (_: MapPage, overlay: OverlayPage) => overlay.click(), (_: MapPage, overlay: OverlayPage) => overlay.click()],
  ['on another date', (sunshine: MapPage) => sunshine.chooseDate('Mon 22 December 2025'), (sunshine: MapPage) => sunshine.chooseDate('Sun 21 December 2025')],
  ['with another resolution', (sunshine: MapPage) => sunshine.choose('Shade resolution', 'Fast'), (sunshine: MapPage) => sunshine.choose('Shade resolution', 'Normal')],
  ['in another area', (sunshine: MapPage) => sunshine.fingers([(t) => [200 + 900 * t, 300]]), (sunshine: MapPage) => sunshine.fingers([(t) => [200 - 900 * t, 300]])],
] as const) {
  test(`E04-REQ-28, E04-REQ-30: ${what}, the work on the day stops, and it goes on where it was`, async ({ sunshine }) => {
    // The settings stand beside the map.
    await sunshine.page.setViewportSize({ width: 840, height: 480 });
    const overlay = await openDay(sunshine, { shadeResolution: 'Normal' });
    if (what === 'with another resolution') await sunshine.settings.click();
    await expect.poll(async () => stepsOf(await overlay.jobs()).filter(({ done }) => done).length).toBeGreaterThan(5);
    // An answer that comes when the work has just been stopped is dropped.
    const ready = stepsOf(await overlay.jobs()).filter(({ done }) => done).map(({ instant }) => instant);
    await leave(sunshine, overlay);
    const left = await overlay.jobs();
    if (what !== 'switched off') await expect.poll(async () => (await stepsSince(overlay, left.length)).length).toBeGreaterThan(0);
    await sunshine.page.waitForTimeout(600);
    if (what === 'switched off') expect(await stepsSince(overlay, left.length)).toEqual([]);
    const count = (await overlay.jobs()).length;
    await comeBack(sunshine, overlay);
    await overlay.isThere();
    await overlay.dayIsReady();
    const { area } = left[0] as Job;
    const later = (await stepsSince(overlay, count)).filter((job) => job.area === area).map(({ instant }) => instant);
    expect(later.length).toBeGreaterThan(20);
    expect(later.filter((instant) => ready.includes(instant))).toEqual([]);
  });
}

test('E04-REQ-30, E04-REQ-21, INV-4: each of the last four days is there again within 100 ms, without a request', ALONE, async ({ sunshine }) => {
  const overlay = await openDay(sunshine, { tiles: true, timings: false });
  const DATES = ['Mon 22', 'Tue 23', 'Wed 24', 'Thu 25', 'Fri 26'];
  await overlay.dayIsReady();
  for (const date of DATES) {
    await sunshine.chooseDate(`${date} December 2025`);
    await overlay.isThere();
    await overlay.dayIsReady();
  }
  expect(await sunshine.debugValue('Kept days')).toBe('6');
  const [count, requests] = [(await overlay.jobs()).length, sunshine.elevation.requests.length];
  for (const date of [...DATES.slice(1, 4), 'Fri 26']) {
    await sunshine.date.click();
    await sunshine.page.getByRole('button', { name: `${date} December 2025`, exact: true }).click();
    expect(await overlay.timeToShow(sunshine.page.getByRole('button', { name: 'OK', exact: true }))).toBeLessThanOrEqual(100);
    await expect(sunshine.date).toHaveText(`${date} Dec`);
    await expect(sunshine.notice).toHaveCount(0);
  }
  expect((await overlay.jobs()).length).toBe(count);
  expect(sunshine.elevation.requests.length).toBe(requests);
  // The heights of the three workers and the kept days, on a phone
  expect(Number.parseInt(await sunshine.debugValue('memory used'), 10)).toBeLessThanOrEqual(256 + 128);
});

test('E04-REQ-30, INV-4: a day is there again after a move away and back, without a request', async ({ sunshine }) => {
  const overlay = await openDay(sunshine);
  await overlay.dayIsReady();
  await sunshine.fingers([(t) => [200 + 900 * t, 300]]);
  await sunshine.rest();
  await overlay.isThere();
  await overlay.dayIsReady();
  await sunshine.sunIsThere();
  const [count, requests] = [(await overlay.jobs()).length, sunshine.elevation.requests.length];
  await sunshine.fingers([(t) => [200 - 900 * t, 300]]);
  await sunshine.rest();
  await overlay.isThere();
  await overlay.dayIsReady();
  expect((await overlay.jobs()).length).toBe(count);
  expect(sunshine.elevation.requests.length).toBe(requests);
  const view = await overlay.view(INTERLAKEN);
  expect(await differences(overlay, view, await cellsAt(view, NOON, { cellPt: 4 }))).toEqual([]);
});

test('E04-REQ-31, E04-REQ-41: when the network returns, unknown cells are computed again, on another day once it is shown', async ({ sunshine }) => {
  const tile = '14/8549/5783';
  const answer = (z: number, x: number, y: number) => (`${z}/${x}/${y}` === tile ? { status: 503 } : {});
  sunshine.elevation.answer = answer;
  const overlay = await openDay(sunshine);
  const asked = () => sunshine.elevation.requests.filter(({ z, x, y }) => `${z}/${x}/${y}` === tile).length;
  await overlay.dayIsReady();
  await sunshine.chooseDate('Mon 22 December 2025');
  await overlay.isThere();
  await overlay.dayIsReady();
  // During all of the work on two days
  expect(asked()).toBe(1);
  const days = stepsOf(await overlay.jobs());
  expect(days.every(({ unknown }) => unknown !== 0)).toBe(true);

  const known = async (since: number, day: string) => {
    const jobs = (await stepsSince(overlay, since)).filter(({ done }) => done);
    return jobs.filter(({ instant, unknown }) => new Date(instant).toISOString().startsWith(day) && unknown === 0).length;
  };
  let count = (await overlay.jobs()).length;
  await sunshine.goOffline();
  await sunshine.goOnline();
  await expect.poll(() => known(count, '2025-12-22')).toBe(days.length / 2);
  expect(await known(count, '2025-12-21')).toBe(0);
  expect(asked()).toBe(2);
  count = (await overlay.jobs()).length;
  await sunshine.chooseDate('Sun 21 December 2025');
  await expect.poll(() => known(count, '2025-12-21')).toBe(days.length / 2);
  await overlay.isThere();
  const view = await overlay.view(INTERLAKEN);
  expect(await differences(overlay, view, await cellsAt(view, NOON, { cellPt: 4 }))).toEqual([]);
});

for (const [where, x, y] of [['up', 0, 422], ['to the side', 195, 0]] as const) {
  test(`E04-REQ-32, E04-REQ-34: half a screen ${where}, the day takes at most 80 % of the time, and no border can be seen`, ALONE, async ({ sunshine }) => {
    const overlay = await openDay(sunshine, { shadeResolution: 'Normal' });
    await overlay.dayIsReady();
    const count = (await overlay.jobs()).length;
    await sunshine.fingers([(t) => [150 + x * t, 150 + y * t]]);
    await sunshine.rest();
    await overlay.isThere();
    await overlay.dayIsReady();
    const jobs = stepsOf(await overlay.jobs());
    const work = (some: readonly Job[]) => some.reduce((sum, { ms }) => sum + (ms ?? 0), 0);
    const second = await stepsSince(overlay, count);
    expect(second.length).toBe(101);
    expect(work(second)).toBeLessThanOrEqual(0.8 * (work(jobs) - work(second)));
    expect(await sunshine.debugValue('Cells reused')).toMatch(/^(4[5-9]|5[0-5]) %$/);
    // The sun stays that of the first centre.
    const view = await overlay.view({ ...(await sunshine.position()), zoom: 12 });
    expect(await differences(overlay, view, await cellsAt(view, NOON, { origin: INTERLAKEN }))).toEqual([]);
    // Another zoom has another grid.
    const last = (await overlay.jobs()).length;
    await sunshine.fingers([(t) => [150 - 5 * t, 300], (t) => [250 + 5 * t, 300]]);
    await sunshine.rest();
    await overlay.isThere();
    expect((await stepsSince(overlay, last)).filter(({ done }) => done).every(({ reused }) => reused === 0)).toBe(true);
  });
}

for (const [name, place] of Object.entries({ Interlaken: INTERLAKEN, Lauterbrunnen: { ...LAUTERBRUNNEN, zoom: 12 } })) {
  for (const [day, steps] of [['2025-12-21', 101], ['2025-06-21', 189]] as const) {
    test(`E04-REQ-33, BUDGET-4: the whole day in ${name} on ${day}`, ALONE, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width: 400, height: 850 });
      const overlay = await OverlayPage.of(sunshine);
      const settings = { overlay: true, dayState: true, timings: true };
      await sunshine.openAt(`${day}T12:00:00+01:00`, { ...place, settings });
      await overlay.dayIsReady();
      expect(await sunshine.debugValue('Steps ready')).toBe(`${steps} of ${steps}`);
      expect(Number.parseInt(await sunshine.debugValue('Whole day'), 10)).toBeLessThanOrEqual(110);
    });
  }
}
