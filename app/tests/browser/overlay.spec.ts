import { CROSSHAIR, INTERLAKEN as AT_13, type MapPage } from './map-page.ts';
import { cellsAt, type Look, NOON, open, OverlayPage, samplesOf } from './overlay.ts';
import { expect, test } from './test.ts';
import { boxOf, dress, overlap, WINDOWS } from './windows.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const INTERLAKEN = { ...AT_13, zoom: 12 };
const AFTERNOON = '2025-12-21T14:00:00Z';
/** What the page draws in its next frame, a picture of the screen has in the one after: Firefox shows WebGL that much later. */
const SHOWN = 2;

test.describe('E04-REQ-05, E04-REQ-08: each cell stands at its place, over the whole window, and its edges are sharp', () => {
  for (const [scale, time, zoom] of [[1, AFTERNOON, 12], [2, NOON, 12.6], [3, AFTERNOON, 13.3]] as const) {
    test.describe(`at ${scale} pixels a pt`, () => {
      test.use({ deviceScaleFactor: scale });

      test(`${time} at zoom ${zoom}`, async ({ sunshine }) => {
        const overlay = await OverlayPage.of(sunshine);
        await sunshine.openAt(time, { zoom, settings: { overlay: true } });
        await overlay.isThere();
        const view = await overlay.view({ ...INTERLAKEN, zoom });
        const { points, looks } = samplesOf(await cellsAt(view, time), view, 7);
        await overlay.onlyTheMap();
        const seen = await overlay.looksAt(points);
        expect(points.length).toBeGreaterThan(1500);
        for (const look of ['sun', 'shade'] as const) expect(looks.filter((one) => one === look).length).toBeGreaterThan(200);
        expect(seen.flatMap((look, i) => (look === looks[i] ? [] : [`${points[i]}: ${look} in place of ${looks[i]}`]))).toEqual([]);
        // No pixel lies between the two colours.
        const lines = [150, 300, 450, 600, 750].flatMap((y) => Array.from({ length: 390 * scale }, (_, x) => [x, y * scale] as const));
        expect(new Set(await overlay.looksAt(lines, { inPixels: true }))).toEqual(new Set(['sun', 'shade']));
      });
    });
  }
});

test.describe('E04-REQ-15, STATE-2, INV-1', () => {
  test.use({ deviceScaleFactor: 0.25 });

  test('held back by the website’s own limits, the overlay is still computed and nothing is hatched', async ({ sunshine }) => {
    // More tiles than 10 s allow.
    await sunshine.page.setViewportSize({ width: 3400, height: 3000 });
    await sunshine.withoutHorizon();
    const overlay = await OverlayPage.of(sunshine);
    await sunshine.openAt(NOON, { zoom: 12, settings: { overlay: true, shadeResolution: 'Fast' } });
    await expect(sunshine.notice).toHaveText(['Computing sun and shade …', 'Loading slowed to spare the free map servers.'], { timeout: 12_000 });
    expect(sunshine.elevation.requests.length).toBeLessThanOrEqual(400);
    await overlay.isThere();
    expect((await overlay.jobs())[0]).toMatchObject({ unknown: 0 });
    expect(sunshine.elevation.requests.length).toBeGreaterThan(400);
  });
});

test.describe('E04-REQ-21, AD-7: the memory of the heights', () => {
  test('at ten places, one after the other', async ({ sunshine }) => {
    const overlay = await open(sunshine, { settings: { tiles: true } });
    const used = [];
    for (let i = 0; i < 10; i++) {
      await sunshine.fingers([(t) => [200 + (i % 2 ? 700 : 100) * t, 300 - 900 * t]]);
      await sunshine.rest();
      await sunshine.sunIsThere();
      await overlay.isThere();
      used.push(Number.parseInt(await sunshine.debugValue('memory used'), 10));
    }
    expect(Math.max(...used)).toBeGreaterThan(128);
    expect(Math.max(...used)).toBeLessThanOrEqual(256);
  });

  test('in a large window, whose overlay is computed in parts', async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width: 1920, height: 1200 });
    const overlay = await open(sunshine, { settings: { shadeResolution: 'Fast' } });
    await sunshine.fingers([(t) => [300 + 1500 * t, 300]]);
    await sunshine.rest();
    await overlay.isThere();
    const bytes = (await overlay.jobs()).map((job) => job.bytes ?? 0);
    expect(Math.max(...bytes)).toBeGreaterThan(200 * 2 ** 19);
    expect(Math.max(...bytes)).toBeLessThanOrEqual(512 * 2 ** 19);
  });
});

/** Points all over the map, 13 pt apart. */
const GRID = Array.from({ length: 30 * 60 }, (_, i) => [6 + 13 * (i % 30), 40 + 13 * Math.floor(i / 30)] as [number, number]);
const count = (looks: readonly Look[], look: Look) => looks.filter((one) => one === look).length;

test('E04-REQ-01, E04-REQ-03, INV-6: the switch by a tap on every part of it, by the keyboard and for a screen reader', async ({ sunshine }) => {
  const overlay = await OverlayPage.of(sunshine);
  await sunshine.openAt(NOON, { zoom: 12 });
  // A first launch
  await expect(overlay.switch).not.toBeChecked();
  const box = await boxOf(overlay.switch);
  expect([box.width, box.height]).toEqual([48, 84]);
  let isOn = false;
  for (const [x, y] of [[24, 3], [24, 42], [3, 42], [45, 42], [24, 81]] as const) {
    await sunshine.page.mouse.click(box.x + x, box.y + y);
    isOn = !isOn;
    await expect(overlay.switch).toBeChecked({ checked: isOn });
  }
  await sunshine.page.mouse.click(box.x + 24, box.y + 42);
  for (const key of ['Space', 'Enter']) {
    await overlay.switch.press(key);
    isOn = !isOn;
    await expect(overlay.switch).toBeChecked({ checked: !isOn });
  }
});

test('E04-REQ-02, INV-4: off, nothing is computed for the overlay and nothing is said about it', async ({ sunshine }) => {
  const overlay = await open(sunshine, { settings: { overlay: false } });
  await sunshine.fingers([(t) => [200 - 150 * t, 300]]);
  await sunshine.sun.press('ArrowRight');
  await sunshine.map.press('-');
  await sunshine.map.press('-');
  await sunshine.rest();
  await sunshine.rest();
  expect(await overlay.jobs()).toEqual([]);
  await expect(sunshine.notice).toHaveCount(0);
});

test('E04-REQ-02: switched off during a computation, it drops its requests, and shown shade is gone with the next frame', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const overlay = await open(sunshine, { settings: { overlay: false } });
  const { requests } = sunshine.elevation;
  sunshine.elevation.answer = () => ({ hang: true });
  await overlay.switch.click();
  await expect.poll(() => requests.filter(({ end }) => !end).length).toBeGreaterThan(0);
  await overlay.switch.click();
  await expect.poll(() => requests.filter(({ end }) => !end).length).toBe(0);
  sunshine.elevation.answer = () => ({});
  await overlay.switch.click();
  await overlay.isThere();
  await overlay.onlyTheMap();
  expect(count(await overlay.looksAt(GRID), 'shade')).toBeGreaterThan(200);
  await overlay.click();
  await sunshine.frames(SHOWN);
  expect(new Set(await overlay.looksAt(GRID))).toEqual(new Set(['sun']));
});

test('E04-REQ-03, STATE-4: the switch stays as it was left, and a stored value that is wrong means off', async ({ sunshine }) => {
  const overlay = await open(sunshine, { settings: { overlay: false } });
  await overlay.switch.click();
  await sunshine.page.reload();
  await expect(overlay.switch).toBeChecked();
  await overlay.isThere();
  await sunshine.page.evaluate(() => localStorage.setItem('sunshine2:settings', '{"overlay":"yes","timings":true}'));
  await sunshine.page.reload();
  await expect(sunshine.debug).toBeVisible();
  await expect(overlay.switch).not.toBeChecked();
});

test('E04-REQ-03, E04-REQ-18: a phone app starts with the overlay as it was left', async ({ sunshine }) => {
  const overlay = await OverlayPage.of(sunshine);
  await sunshine.becomePhoneApp({ settings: { overlay: true, overlayOpacity: 90 } });
  await sunshine.open();
  await expect(overlay.switch).toBeChecked();
  await sunshine.fingers([(t) => [150 - 100 * t, 300], (t) => [250 + 100 * t, 300]]);
  await sunshine.fingers([(t) => [150 - 100 * t, 300], (t) => [250 + 100 * t, 300]]);
  // The computing begins only when the map has come to rest.
  await expect.poll(async () => (await overlay.jobs()).at(-1)).toMatchObject({ kind: 'step' });
  await overlay.isThere();
  await overlay.click();
  await expect.poll(async () => JSON.parse((await sunshine.told('sunshineSettings')).at(-1) ?? '{}')).toMatchObject({ overlay: false, overlayOpacity: 90 });
});

test('E04-REQ-04, OVL-2: below zoom 11 there is a notice in place of the overlay, by a double tap and by a pinch', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const overlay = await open(sunshine, { zoom: 10.9 });
  const notice = 'Zoom in to see sun and shade';
  await expect(sunshine.notice).toHaveText(notice);
  await sunshine.rest();
  expect(await overlay.jobs()).toEqual([]);
  // One tile is for the height.
  expect(sunshine.elevation.requests.length).toBe(1);
  const { crosshair: { x, y } } = await overlay.view(INTERLAKEN);
  await sunshine.tap(x, y);
  await sunshine.tap(x, y);
  await overlay.isThere();
  await expect(sunshine.notice).toHaveCount(0);
  expect((await overlay.jobs())[0]?.zoom).toBeCloseTo(11.9, 2);
  const pinch = (factor: number) =>
    sunshine.fingers([(t) => [x - 60 * factor ** t, y], (t) => [x + 60 * factor ** t, y]]);
  await pinch(0.5);
  await expect(sunshine.notice).toHaveText(notice);
  await overlay.onlyTheMap();
  expect(new Set(await overlay.looksAt(GRID))).toEqual(new Set(['sun']));
  await overlay.onlyTheMap(false);
  const before = (await overlay.jobs()).length;
  await pinch(2 ** 0.12);
  await overlay.isThere();
  await expect(sunshine.notice).toHaveCount(0);
  const [next] = (await overlay.jobs()).slice(before);
  expect(next?.zoom).toBeGreaterThanOrEqual(11);
  expect(next?.zoom).toBeLessThan(11.1);
});

test('E04-REQ-12: a zoom about the crosshair brings cells of the same size, and no new horizon', async ({ sunshine }) => {
  const overlay = await open(sunshine, { settings: { timings: true } });
  const horizon = await sunshine.debugValue('Horizon (tiles)');
  const { x, y } = CROSSHAIR;
  const doubleTap = async () => {
    await sunshine.tap(x, y);
    await sunshine.tap(x, y);
  };
  for (const [zoomTo, zoom] of [
    [() => sunshine.map.press('+'), 13],
    [() => sunshine.fingers([(t) => [x - 100 + 50 * t, y], (t) => [x + 100 - 50 * t, y]]), 12],
    [doubleTap, 13],
  ] as const) {
    await zoomTo();
    await expect.poll(async () => (await overlay.jobs()).at(-1)?.zoom).toBeCloseTo(zoom, 6);
    await overlay.isThere();
    expect((await overlay.jobs()).at(-1)?.cellPt).toBe(2);
    await expect(sunshine.coordinates).toHaveText('46.6863° N, 7.8632° E');
    expect(await sunshine.debugValue('Horizon (tiles)')).toBe(horizon);
  }
});

test('E04-REQ-40, INV-4: while the map moves, the overlay asks for nothing', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const overlay = await OverlayPage.of(sunshine);
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.openAt(NOON, { zoom: 12, settings: { overlay: true } });
  const { requests } = sunshine.elevation;
  // As many as may be in progress at once, for a job that wants more.
  await expect.poll(() => requests.length).toBe(5);
  const before = (await overlay.jobs()).length;
  sunshine.elevation.answer = () => ({});
  await sunshine.fingers([(t) => [300 - 3000 * t, 300 - 1500 * t]], 60, 0);
  // The height at the crosshair is another matter (INFO-1).
  expect(requests.slice(5).filter(({ z }) => z !== 12)).toEqual([]);
  await expect.poll(async () => (await overlay.jobs()).length).toBeGreaterThan(before);
  await overlay.isThere();
});

test('E04-REQ-41, NETW-8: a tile that fails is asked for again elsewhere, at another zoom and when the network returns', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const tile = '14/8549/5783';
  sunshine.elevation.answer = (z, x, y) => (`${z}/${x}/${y}` === tile ? { status: 503 } : {});
  const overlay = await open(sunshine);
  const asked = () => sunshine.elevation.requests.filter(({ z, x, y }) => `${z}/${x}/${y}` === tile).length;
  expect(asked()).toBe(1);
  await sunshine.sun.press('ArrowRight');
  await overlay.isThere();
  await sunshine.chooseDate('Mon 22 December 2025');
  await overlay.isThere();
  await sunshine.rest();
  expect(asked()).toBe(1);
  await sunshine.fingers([(t) => [200 + 30 * t, 300]]);
  await expect.poll(asked).toBe(2);
  await sunshine.map.press('+');
  await expect.poll(asked).toBe(3);
  await overlay.isThere();
  await sunshine.goOffline();
  await sunshine.goOnline();
  await expect.poll(asked).toBe(4);
});

test('E04-REQ-08, OVL-5: the shade goes along with the terrain in the same frame, also when the map zooms', async ({ sunshine }) => {
  const overlay = await open(sunshine, { time: AFTERNOON });
  const view = await overlay.view(INTERLAKEN);
  const { points, looks } = samplesOf(await cellsAt(view, AFTERNOON), view, 8);
  await overlay.onlyTheMap();
  const { x, y } = view.crosshair;
  const isInside = ([left, top]: readonly number[]) => (left as number) > 1 && (left as number) < 389 && (top as number) > 1 && (top as number) < 843;
  /** Where the cells stand after a gesture that isn't over. */
  const check = async (moved: (point: readonly [number, number]) => [number, number]) => {
    const now = points.map(moved);
    const seen = await overlay.looksAt(now.map((point) => (isInside(point) ? point : [x, y])));
    const wrong = seen.filter((look, i) => isInside(now[i] as [number, number]) && look !== looks[i]);
    expect(now.filter(isInside).length).toBeGreaterThan(500);
    expect(wrong).toEqual([]);
  };
  await sunshine.fingers([(t) => [300 - 120 * t, 200 + 90 * t]], 12, 0, 'pointermove');
  await sunshine.frames(SHOWN);
  await check(([left, top]) => [left - 120, top + 90]);
  await sunshine.fingers([(t) => [180 + 120 * t, 290 - 90 * t]], 12, 80);
  await sunshine.rest();
  await overlay.isThere();
  await sunshine.fingers([(t) => [x - 60 * 1.5 ** t, y], (t) => [x + 60 * 1.5 ** t, y]], 12, 0, 'pointermove');
  await sunshine.frames(SHOWN);
  await check(([left, top]) => [x + 1.5 * (left - x), y + 1.5 * (top - y)]);
});

test.describe('E04-REQ-08, E04-REQ-16: a tile is missing', () => {
  /** It lies under the crosshair, 110 pt to the left of it and 18 pt to the right. */
  const TILE = '14/8549/5783';
  const without = (sunshine: MapPage) => {
    sunshine.elevation.answer = (z, x, y) => (`${z}/${x}/${y}` === TILE ? { status: 500 } : {});
  };
  const isHatched = (look: Look) => look !== 'sun' && look !== 'shade';

  test('the cells that need it are hatched, and only they', async ({ sunshine }) => {
    without(sunshine);
    const overlay = await open(sunshine, { time: AFTERNOON });
    const view = await overlay.view(INTERLAKEN);
    const { points, looks } = samplesOf(await cellsAt(view, AFTERNOON, { missing: TILE }), view, 7);
    await overlay.onlyTheMap();
    const seen = await overlay.looksAt(points);
    expect(seen.flatMap((look, i) => (isHatched(look) === isHatched(looks[i] as Look) ? [] : [`${points[i]}: ${look}, ${looks[i]}`]))).toEqual([]);
    // Some of them lie outside the tile, away from the sun.
    expect(seen.filter(isHatched).length).toBeGreaterThan(90);
    expect([count(seen, 'fog'), count(seen, 'hatch')].map((one) => one > 10)).toEqual([true, true]);
  });

  test('the stripes go on over cells and from one time to the next, and stay on the terrain', async ({ sunshine }) => {
    without(sunshine);
    const overlay = await open(sunshine);
    const { crosshair: { x, y } } = await overlay.view(INTERLAKEN);
    const near = Array.from({ length: 1600 }, (_, i) => [Math.round(x) - 60 + (i % 40), Math.round(y) - 20 + Math.floor(i / 40)] as [number, number]);
    await overlay.onlyTheMap();
    const before = await overlay.looksAt(near);
    expect(before.every(isHatched)).toBe(true);
    // Across the stripes, 2.5 of 8 pt are dark, and 1.5 to 3.5 without their edges.
    expect(count(before, 'hatch') / near.length).toBeGreaterThan(0.12);
    expect(count(before, 'hatch') / near.length).toBeLessThan(0.36);
    // Along a stripe nothing changes.
    const along = Array.from({ length: 20 }, (_, i) => before[40 * i + 39 - i]);
    expect(new Set(along).size).toBe(1);

    await overlay.onlyTheMap(false);
    await sunshine.sun.press('ArrowRight');
    await overlay.isThere();
    await overlay.onlyTheMap();
    expect(await overlay.looksAt(near)).toEqual(before);
    await sunshine.fingers([(t) => [200 + 30 * t, 300 + 10 * t]]);
    await sunshine.rest();
    await overlay.isThere();
    expect(await overlay.looksAt(near.map(([left, top]) => [left + 30, top + 10] as const))).toEqual(before);
  });

  for (const opacity of [20, 90]) {
    test(`hatching and shade differ at ${opacity} %`, async ({ sunshine }) => {
      without(sunshine);
      const overlay = await open(sunshine, { settings: { overlayOpacity: opacity } });
      await overlay.onlyTheMap();
      const looks = await overlay.looksAt(GRID, { opacity });
      for (const look of ['sun', 'shade', 'fog', 'hatch'] as const) expect(count(looks, look)).toBeGreaterThan(5);
    });
  }

  test('E04-REQ-17: when the network returns, the shade is there without a touch', async ({ sunshine }) => {
    const overlay = await open(sunshine, { settings: { overlay: false } });
    await sunshine.goOffline();
    await overlay.switch.click();
    await overlay.isThere();
    await overlay.onlyTheMap();
    expect((await overlay.looksAt(GRID)).some(isHatched)).toBe(true);
    await sunshine.goOnline();
    await expect.poll(async () => (await overlay.looksAt(GRID)).some(isHatched), { timeout: 20_000 }).toBe(false);
  });
});

test('E04-REQ-07, SKY-4: at night all of the map is in shade at once, whatever the tiles do', async ({ sunshine }) => {
  const overlay = await OverlayPage.of(sunshine);
  sunshine.elevation.answer = (z) => (z === 12 ? {} : { hang: true });
  await sunshine.page.clock.setFixedTime(new Date('2025-12-21T01:00:00Z'));
  await sunshine.remember({ settings: {}, view: INTERLAKEN });
  await sunshine.open();
  await expect(sunshine.altitude).toHaveText(/ m$/);
  await sunshine.rest();
  await overlay.onlyTheMap();
  await overlay.click();
  await sunshine.frames(SHOWN);
  expect(new Set(await overlay.looksAt(GRID))).toEqual(new Set(['shade']));
  await overlay.onlyTheMap(false);
  await expect(sunshine.notice).toHaveCount(0);
  await expect(sunshine.page.locator('.overlay-switch')).toHaveAttribute('data-computing', 'false');
});

test('E04-REQ-07, INV-4: on a day without sun, the overlay asks for nothing', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const overlay = await OverlayPage.of(sunshine);
  await sunshine.openAt(NOON, { lat: 75, lon: 20, zoom: 12, settings: { overlay: true } });
  await overlay.isThere();
  await sunshine.rest();
  await overlay.onlyTheMap();
  expect(new Set(await overlay.looksAt(GRID))).toEqual(new Set(['shade']));
  expect(await overlay.jobs()).toEqual([]);
  expect(sunshine.elevation.requests.length).toBeLessThanOrEqual(2);
});

test('E04-REQ-09, E04-REQ-38, INV-6: the opacity by finger and keyboard, without a computation, and it stays', async ({ sunshine }) => {
  const overlay = await open(sunshine, { time: AFTERNOON });
  const slider = sunshine.page.getByRole('slider', { name: 'Overlay opacity', exact: true });
  const looks = async (opacity: number) => {
    await sunshine.back.click();
    await expect(sunshine.front).toHaveCount(0);
    await sunshine.rest();
    await overlay.onlyTheMap();
    const seen = await overlay.looksAt(GRID, { opacity });
    await overlay.onlyTheMap(false);
    await sunshine.settings.click();
    return new Set(seen);
  };
  await sunshine.settings.click();
  await expect(slider).toHaveAttribute('aria-valuetext', '60 %');
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', '70 %');
  await expect(sunshine.front.locator('.slider p')).toHaveText('Overlay opacity 70 %');
  expect(await looks(70)).toEqual(new Set(['sun', 'shade']));
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', '90 %');
  await slider.press('Home');
  await expect(slider).toHaveAttribute('aria-valuetext', '20 %');
  // By a finger: the knob goes along with it. While the page still slides in, the tests' mouse loses a slider in Firefox. A
  // real mouse doesn't.
  await sunshine.rest();
  const { x, y, width, height } = await boxOf(slider);
  await sunshine.page.mouse.move(x + 12, y + height / 2);
  await sunshine.page.mouse.down();
  await sunshine.page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
  await expect(slider).toHaveAttribute('aria-valuetext', /^[56]0 %$/);
  await sunshine.page.mouse.move(x + width - 12, y + height / 2, { steps: 5 });
  await sunshine.page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuetext', '90 %');
  expect(await looks(90)).toEqual(new Set(['sun', 'shade']));
  expect((await overlay.steps()).filter((step) => step === '15:00')).toHaveLength(1);
  await sunshine.page.reload();
  await overlay.isThere();
  await sunshine.settings.click();
  await expect(slider).toHaveAttribute('aria-valuetext', '90 %');
});

test('E04-REQ-11, INFO-5: with the switch on, the time stands on a step, wherever it comes from', async ({ sunshine }) => {
  const overlay = await open(sunshine, { time: '2025-12-21T11:03:00Z', settings: { overlay: false } });
  await expect(sunshine.time).toHaveText('12:03');
  await overlay.switch.click();
  await expect(sunshine.time).toHaveText('12:05');
  const choose = async (hour: string, minute: string) => {
    await sunshine.time.click();
    await sunshine.page.getByRole('textbox', { name: 'Hour', exact: true }).fill(hour);
    await sunshine.page.getByRole('textbox', { name: 'Minute', exact: true }).fill(minute);
    await sunshine.page.getByRole('button', { name: 'OK', exact: true }).click();
  };
  await choose('15', '32');
  await expect(sunshine.time).toHaveText('15:30');
  await sunshine.now.click();
  await expect(sunshine.time).toHaveText('12:05');
  // The last minutes of a day belong to its last step.
  await choose('23', '59');
  await expect(sunshine.time).toHaveText('23:55');
  await overlay.switch.click();
  await choose('15', '32');
  await expect(sunshine.time).toHaveText('15:32');
  await overlay.switch.click();
  await expect(sunshine.time).toHaveText('15:30');
  await sunshine.page.reload();
  await expect(sunshine.time).toHaveText('12:05');
});

test('E04-REQ-12, E04-REQ-14: one computation when the map rests, also after it is turned, and the newest time wins', async ({ sunshine }) => {
  const overlay = await open(sunshine);
  const visits = async () => (await overlay.jobs()).map(({ visit }) => visit);
  const last = (await visits()).at(-1) as number;
  // Stops shorter than 100 ms.
  await sunshine.fingers([(t) => {
    const step = Math.round(60 * t);
    return [40 + 5 * (8 * Math.floor(step / 12) + Math.min(8, step % 12)), 300];
  }], 60, 0);
  await expect.poll(async () => new Set((await visits()).filter((visit) => visit > last)).size).toBe(1);
  await overlay.isThere();
  await sunshine.page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => new Set((await visits()).filter((visit) => visit > last)).size).toBe(2);
  await overlay.isThere();
  await overlay.onlyTheMap();
  const right = Array.from({ length: 300 }, (_, i) => [500 + 17 * (i % 20), 20 + 24 * Math.floor(i / 20)] as [number, number]);
  expect(count(await overlay.looksAt(right), 'shade')).toBeGreaterThan(30);
  await overlay.onlyTheMap(false);
  for (let i = 0; i < 40; i++) await sunshine.sun.press('ArrowRight');
  await overlay.isThere();
  await expect(sunshine.time).toHaveText('15:20');
  expect(await overlay.steps()).toContain('15:20');
});

test('E04-REQ-12, INV-4, NETW-4: at most five requests at a time, each tile once, for all that needs it', async ({ sunshine }) => {
  const overlay = await OverlayPage.of(sunshine);
  sunshine.elevation.answer = () => ({ delay: 60 });
  await sunshine.openAt(NOON, { zoom: 12, settings: { overlay: true } });
  await overlay.isThere();
  const { requests } = sunshine.elevation;
  // Those of the whole day come, too.
  await expect.poll(async () => (await overlay.jobs()).filter(({ done }) => done).length).toBeGreaterThan(20);
  const now = Date.now();
  const together = requests.map(({ start }) => requests.filter((one) => one.start <= start && (one.end ?? now) > start).length);
  expect(Math.max(...together)).toBeLessThanOrEqual(5);
  expect(new Set(requests.map(({ z, x, y }) => `${z}/${x}/${y}`)).size).toBe(requests.length);
  expect(requests.slice(0, 5).map(({ z }) => z)).toContain(12);
});

test('E04-REQ-15, OVL-6: while the overlay is computed, a notice and a dashed sun; without network, its notice comes first', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const overlay = await open(sunshine);
  const isDashed = () => sunshine.page.locator('.overlay-switch circle').evaluate((circle) => getComputedStyle(circle).strokeDasharray !== 'none');
  expect(await isDashed()).toBe(false);
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.fingers([(t) => [350 - 300 * t, 300]]);
  await expect(sunshine.notice).toHaveText('Computing sun and shade …');
  expect(await isDashed()).toBe(true);
  // What was there stays in its place, and the rest is not hatched.
  await sunshine.rest();
  await overlay.onlyTheMap();
  expect(new Set(await overlay.looksAt(GRID))).toEqual(new Set(['sun', 'shade']));
  await overlay.onlyTheMap(false);
  await sunshine.goOffline();
  await expect(sunshine.notice.first()).toHaveText('You are offline. Map tiles may be missing.');
  await sunshine.goOnline();
  await overlay.isThere();
  await expect(sunshine.notice).toHaveCount(0);
  expect(await isDashed()).toBe(false);
});

test('E04-REQ-22, E04-REQ-23, E04-REQ-24, E04-REQ-34: what the debug box says about the overlay', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 840, height: 900 });
  const overlay = await open(sunshine, { settings: { timings: true, tiles: true, dayState: true, agreementCheck: true } });
  await expect.poll(() => sunshine.debugValue('Agreement')).toMatch(/^(99\.[5-9]|100\.0) % of 2000$/);
  expect(await sunshine.debugValue('Overlay (tiles)')).toMatch(/^\d+ \(\d+\) ms$/);
  expect(await sunshine.debugValue('Whole day')).toBe('…');
  await expect.poll(async () => (await overlay.jobs()).filter(({ done }) => done).length, { timeout: 30_000 }).toBeGreaterThan(20);
  const [network, memory, unavailable] = (await Promise.all(
    ['network/cache', 'memory', 'unavailable'].map((name) => sunshine.debugCounts(name)),
  )) as [number[], number[], number[]];
  // The height needs one tile, and what two need at the same time counts for both.
  const { requests } = sunshine.elevation;
  expect(network[0]).toBe(1);
  expect(network.reduce((sum, one) => sum + one, 0)).toBeGreaterThanOrEqual(requests.length);
  for (const one of network) expect(one).toBeLessThanOrEqual(requests.length);
  expect(network[1]).toBeGreaterThan(10);
  expect(memory).toHaveLength(3);
  expect(unavailable).toEqual([0, 0, 0]);
  expect(Number.parseInt(await sunshine.debugValue('memory used'), 10)).toBeGreaterThan(60);
  expect(await sunshine.debugValue('Steps ready')).toMatch(/^\d+ of 101$/);
  expect(await sunshine.debugValue('Cell and step')).toBe('2 pt, 5 min');
  expect(await sunshine.debugValue('Area and zoom')).toBe('11 × 12 km, 12.0');
  expect(await sunshine.debugValue('Cells reused')).toBe('0 %');
  expect(await sunshine.debugValue('Kept days')).toBe('1');
});

test('E04-REQ-39: the sun of the switch rises and sets within 300 ms, and at once with reduced motion', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  const overlay = await open(sunshine, { settings: { overlay: false } });
  const motions = () =>
    overlay.switch.evaluate((button) => button.getAnimations({ subtree: true }).map((one) => Number(one.effect?.getComputedTiming().endTime)));
  await sunshine.rest();
  expect(await motions()).toEqual([]);
  await overlay.switch.click();
  const all = await motions();
  expect(all.length).toBeGreaterThan(0);
  expect(Math.max(...all)).toBeLessThanOrEqual(300);
  await overlay.isThere();
  await sunshine.rest();
  await sunshine.reduceMotion();
  await overlay.switch.click();
  expect(await motions()).toEqual([]);
});

test('AD-12: when the system takes the graphics from the page, map and shade are there again', async ({ sunshine }) => {
  const overlay = await open(sunshine, { time: AFTERNOON });
  await overlay.onlyTheMap();
  const before = await overlay.looksAt(GRID);
  expect(count(before, 'shade')).toBeGreaterThan(200);
  await sunshine.page.locator('.map canvas').evaluate(async (canvas: HTMLCanvasElement) => {
    const lost = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!lost) throw new Error('The graphics can’t be taken away');
    lost.loseContext();
    await new Promise((resolve) => setTimeout(resolve, 300));
    lost.restoreContext();
  });
  await expect.poll(() => overlay.looksAt(GRID)).toEqual(before);
});

for (const { width, height, covered, percent } of WINDOWS.flatMap((window) => window.percents.map((percent) => ({ ...window, percent })))) {
  test(`E04-REQ-39, E06-REQ-01, E09-REQ-01, VIEW-11: the switch and the round buttons at ${width} × ${height} and ${percent} % cover nothing, and nothing covers them`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.withoutHorizon();
    const overlay = await open(sunshine, { zoom: 10.9, settings: { overlay: false, timings: true, tiles: true, dayState: true } });
    await expect(sunshine.altitude).toHaveText(/ m$/);
    await dress(sunshine, covered, percent);
    const [top, side, bottom] = covered;
    const crosshair = sunshine.page.locator('.crosshair');
    const { label, coordinates, settings, information, notice, card, debug, panel, location, layers, sunLine } = sunshine;
    const check = async (state: string) => {
      await sunshine.frames(3);
      const box = await boxOf(overlay.switch);
      const edge = width >= 840 && height >= 480 ? 24 : 12;
      const sizes = [box.width, box.height, width - box.right].map((one) => Math.round(100 * one) / 100);
      expect(sizes, state).toEqual([48, 84, Math.max(edge, side + (side ? edge : 0))]);
      // Under the switch, and at its left on a phone on its side, 10 pt apart. There, large text needs the whole row: then the
      // button stands under the pill, which keeps its one line.
      const button = await boxOf(location);
      const isSide = height < 480;
      const head = await boxOf(sunshine.pill);
      const isUnderPill = isSide && width - 2 * side < 22 * 16 * (percent / 100);
      const apart = isUnderPill
        ? [box.x - button.right, button.y - head.bottom - 8]
        : isSide
          ? [box.x - button.right, button.y - box.y]
          : [button.y - box.bottom, box.x - button.x];
      expect([button.width, button.height, ...apart].map((one) => Math.round(one) + 0), state).toEqual([48, 48, 10, 0]);
      // The button of the maps stands under the location button, or under the switch on a phone on its side.
      const third = await boxOf(layers);
      const above = isSide ? box : button;
      expect([third.width, third.height, third.y - above.bottom, third.x - above.x].map((one) => Math.round(one) + 0), state).toEqual([48, 48, 10, 0]);
      const others = { label, coordinates, settings, information, card, debug, panel, crosshair, sunLine: sunLine.locator('span') };
      const covers: string[] = [];
      for (const [name, part] of Object.entries(others)) {
        if (!(await part.isVisible())) continue;
        const place = await boxOf(part);
        if (overlap(box, place)) covers.push(name);
        if (overlap(button, place)) covers.push(`${name} (location)`);
        // With the largest text on the smallest iPhone, it stands over the sun's path, and on no text of the panel.
        const isOnPath = name === 'panel' && width === 375 && percent === 312;
        const texts = isOnPath ? await Promise.all((await panel.locator('.ridge text, .body').all()).map(boxOf)) : [place];
        if (texts.some((one) => overlap(third, one))) covers.push(`${name} (layers)`);
      }
      const notices = await Promise.all((await notice.all()).map(async (one) => ((await one.isVisible()) ? boxOf(one) : null)));
      const seen = notices.filter((one) => one !== null);
      if (seen.some((one) => [box, button, third].some((control) => overlap(control, one)))) covers.push('notice');
      expect(covers, state).toEqual([]);
      expect(box.y >= top && Math.max(box.bottom, button.bottom, third.bottom) <= height - bottom, state).toBe(true);
      // As in `information.spec.ts`, where a low window can't keep it free.
      if (percent <= 200 && height >= 22 * 16 * (percent / 100)) {
        const place = await boxOf(crosshair);
        for (const one of seen) expect(overlap(one, place), `${state}: a notice on the crosshair`).toBe(false);
      }
      // The text of a notice breaks. Where very large text leaves no room, it scrolls.
      for (const one of seen) expect(one.x >= side && one.right <= width - side && one.bottom <= height - bottom, state).toBe(true);
      const isCut = await notice.evaluateAll((all) => all.some(
        (one) => one.scrollWidth > one.clientWidth + 1 || (one.scrollHeight > one.clientHeight + 1 && getComputedStyle(one).overflowY !== 'auto'),
      ));
      expect(isCut, state).toBe(false);
      if (percent <= 200) for (const one of await notice.all()) expect(await one.evaluate((text) => text.scrollHeight - text.clientHeight)).toBeLessThanOrEqual(1);
      return { box, seen };
    };
    const { box } = await check('off');
    const head = await boxOf(sunshine.pill);
    const button = await boxOf(settings);
    // Under the pill on an upright phone, under the button of the settings in a wide window, else beside the pill.
    if (width >= 840 && height >= 480) expect(box.y - button.bottom).toBeCloseTo(10, 0);
    else if (width < height) expect(box.y - head.bottom).toBeCloseTo(10, 0);
    else expect(box.y).toBeCloseTo(head.y, 0);
    await overlay.switch.click();
    expect((await check('zoomed out')).seen).toHaveLength(1);
    await information.click();
    await check('with the card');
    await information.click();
    await sunshine.goOffline();
    const { seen } = await check('zoomed out and offline');
    expect(seen.length).toBeGreaterThan(0);
    await expect(notice.first()).toHaveText('You are offline. Map tiles may be missing.');
    if (width < 840 || height < 480) return;
    await settings.click();
    await sunshine.rest();
    const beside = await boxOf(overlay.switch);
    const page = await boxOf(sunshine.front);
    expect([overlap(beside, page), overlap(beside, await boxOf(crosshair)), beside.height]).toEqual([false, false, 84]);
  });
}
