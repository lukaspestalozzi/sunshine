import type { Locator } from '@playwright/test';
import { styles } from './design.ts';
import { INTERLAKEN, type MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';
import { boxOf, dress, overlap, WINDOWS } from './windows.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const NOON = '2025-12-21T12:00:00+01:00';

const toggle = (sunshine: MapPage) => sunshine.page.getByRole('button', { name: 'Show details' });
const details = (sunshine: MapPage) => sunshine.page.locator('#details');
const values = (sunshine: MapPage): Promise<Record<string, string>> =>
  details(sunshine).evaluate((all) =>
    Object.fromEntries([...all.querySelectorAll('dl > div')].map((row) => [...row.children].map((part) => part.textContent))),
  );
const hint = (sunshine: MapPage) => sunshine.page.locator('.hint');

test('E03-REQ-34, INFO-9: the details at Interlaken on 21 December 2025 at noon', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await expect(toggle(sunshine)).toHaveAttribute('aria-expanded', 'false');
  await expect(details(sunshine).getByText('Day length')).toBeHidden();
  await toggle(sunshine).click();
  await expect(toggle(sunshine)).toHaveAttribute('aria-expanded', 'true');
  await expect(details(sunshine).getByText('Day length')).toBeVisible();
  // 10:09 to 14:51 and 15:11 to 15:52; the sun of `ref-1` and the times of `ref-9`.
  expect(await values(sunshine)).toEqual({
    Slope: '0°',
    // On level ground, the sun stands as high above the ground as above the horizon.
    'Sun on slope': '20°',
    'Sun in total': expect.stringMatching(/^5 h 2[234] min$/),
    'Day length': expect.stringMatching(/^8 h 3[345] min$/),
    'Sun height': expect.stringMatching(/^19\.[78]°$/),
    Direction: expect.stringMatching(/^17[34]° S$/),
    Sunrise: '08:10',
    Sunset: '16:43',
    'First light': '07:35',
    'Last light': '17:19',
    'Time zone': 'Europe/Zurich',
  });
  await toggle(sunshine).click();
  await expect(details(sunshine).getByText('Day length')).toBeHidden();
});

test('E03-REQ-34: a day without sunrise, and one without sunset', async ({ sunshine }) => {
  sunshine.elevation.answer = () => ({ status: 404 });
  await sunshine.openAt(NOON, { lat: 69.65, lon: 18.96, zoom: 12, settings: { detailsOpen: true } });
  expect(await values(sunshine)).toMatchObject({ Slope: '0°', 'Sun on slope': 'none', 'Sun in total': '0 h 0 min', 'Day length': '0 h 0 min', Sunrise: 'none this day', Sunset: 'none this day' });
  await expect(details(sunshine)).toContainText('Sun below the horizon all day');
  await expect(sunshine.headline).toHaveText(/^Night/);
  await expect(sunshine.periods).toHaveText('No sun on this day');
  await sunshine.page.clock.setFixedTime(new Date('2026-06-21T12:00:00+02:00'));
  await sunshine.now.click();
  expect(await values(sunshine)).toMatchObject({
    'Sun in total': '24 h 0 min',
    'Day length': '24 h 0 min',
    Sunrise: 'none this day',
    Sunset: 'none this day',
    'First light': 'none this day',
    'Last light': 'none this day',
  });
  await expect(details(sunshine)).toContainText('Sun above the horizon all day');
  await expect(sunshine.headline).toHaveText('In the sun until 00:00');
  await expect(sunshine.periods).toHaveText('Sun 00:00–00:00');
});

test('E03-REQ-34: a time of the other clock says its offset, and without heights only the slope and the total are unknown', async ({ sunshine }) => {
  await sunshine.openAt('2026-03-29T01:00:00+01:00', { settings: { detailsOpen: true } });
  expect((await values(sunshine)).Sunrise).toMatch(/^07:\d\d UTC\+2$/);
  await sunshine.page.clock.setFixedTime(new Date('2026-03-29T12:00:00+02:00'));
  await sunshine.now.click();
  expect((await values(sunshine)).Sunrise).toMatch(/^07:\d\d$/);
  const before = await values(sunshine);
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.page.reload();
  await expect(sunshine.periods).toHaveText('The height data for this place is missing.');
  expect(await values(sunshine)).toEqual({ ...before, Slope: 'unknown', 'Sun on slope': 'unknown', 'Sun in total': 'unknown' });
});

test('E03-REQ-35: the details stay as they were left, from start to start', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await toggle(sunshine).click();
  await sunshine.page.reload();
  await expect(toggle(sunshine)).toHaveAttribute('aria-expanded', 'true');
  await expect(details(sunshine).getByText('Day length')).toBeVisible();
  await toggle(sunshine).click();
  await sunshine.page.reload();
  await expect(toggle(sunshine)).toHaveAttribute('aria-expanded', 'false');
});

test('LOOK-4: the details open within 300 ms, and at once with reduced motion', ALONE, async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const open = async () => {
    const heights = sunshine.panel.evaluate(async (panel) => {
      const body = panel.querySelector('.body') as HTMLElement;
      const all: [number, number][] = [];
      const start = performance.now();
      (panel.querySelector('.show-details') as HTMLElement).click();
      while (performance.now() - start < 600) {
        await new Promise(requestAnimationFrame);
        all.push([performance.now() - start, body.getBoundingClientRect().height]);
      }
      const last = all.at(-1)?.[1];
      return { ends: all.find(([, height]) => height === last)?.[0] as number, count: new Set(all.map(([, height]) => height)).size };
    });
    return heights;
  };
  const ends: number[] = [];
  for (let i = 0; i < 3; i++) {
    const moving = await open();
    expect(moving.count).toBeGreaterThan(2);
    ends.push(moving.ends);
  }
  // Two frames until the browser says so. Other programs on the computer make the last frame late now and then.
  expect(Math.min(...ends)).toBeLessThanOrEqual(334);
  await sunshine.reduceMotion();
  expect((await open()).count).toBeLessThanOrEqual(2);
});

/** Whether a text is whole: not cut by its own box, and not by one around it unless that scrolls. */
const isCut = (part: Locator) =>
  part.evaluateAll((all) =>
    all
      .filter((one) => one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).display !== 'inline')
      .map((one) => one.textContent),
  );

for (const { width, height, covered, percent } of WINDOWS.flatMap((window) => window.percents.map((percent) => ({ ...window, percent })))) {
  test(`E03-REQ-14, E03-REQ-34, E03-REQ-37: the panel with its details at ${width} × ${height} and ${percent} %`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openAt(NOON);
    const [top, side, bottom] = covered;
    await dress(sunshine, covered, percent);
    await sunshine.rest();
    const { page, panel, date } = sunshine;
    const crosshair = await boxOf(page.locator('.crosshair'));
    for (const isOpen of [false, true]) {
      if (isOpen) {
        await toggle(sunshine).click();
        await page.waitForTimeout(400);
      }
      const body = await boxOf(panel.locator('.body'));
      expect(body.bottom).toBeLessThanOrEqual(height + 1);
      // The row with date, time and `Now` stays whole, inside the phone's edges.
      for (const button of [date, sunshine.time, sunshine.now]) {
        const one = await boxOf(button);
        expect([one.x >= side, one.y >= body.y, one.right <= width - side, one.bottom <= height - bottom]).toEqual([true, true, true, true]);
        expect([one.width, one.height].every((pt) => pt >= 48)).toBe(true);
      }
      expect(await isCut(panel.locator('h2, .answer p, .when button, dt, dd'))).toEqual([]);
      // Everything can be read, if need be by scrolling between the upper edge and the row.
      const scrollTo = (end: 'top' | 'bottom') =>
        panel.locator('.body').evaluate((element, to) => element.scrollTo(0, to === 'top' ? 0 : element.scrollHeight), end);
      await scrollTo('top');
      expect((await boxOf(sunshine.headline)).y).toBeGreaterThanOrEqual(body.y);
      const row = await boxOf(date);
      const isBeside = row.y < body.y + 10;
      const free = (isBeside ? height - bottom : row.y) - body.y;
      expect(free).toBeGreaterThanOrEqual(1.5 * 16 * (percent / 100));
      await scrollTo('bottom');
      const last = await boxOf(isOpen ? details(sunshine).locator('dd').last() : sunshine.periods);
      expect(last.bottom).toBeLessThanOrEqual(height - bottom + 1);
      const [first, now] = [await boxOf(date), await boxOf(sunshine.now)];
      // A browser may round an edge to another part of a pixel.
      expect(overlap({ ...last, bottom: last.bottom - 0.5 }, { ...first, right: now.right, bottom: Math.max(first.bottom, now.bottom) })).toBe(false);
      // What stands beside the row stays with it, so that nothing shows below them.
      const [lines, stays] = [await boxOf(sunshine.headline), await panel.locator('.body').getAttribute('data-row-stays')];
      if (isBeside && stays === 'true') expect(lines.y).toBeGreaterThanOrEqual(body.y);
      await scrollTo('top');
      // With the largest texts, the panel needs the place of the crosshair itself.
      if (percent <= 200) expect([await boxOf(panel.locator('.body')), await boxOf(page.locator('.sun .time'))].filter((box) => overlap(box, crosshair))).toEqual([]);
      expect(crosshair.y).toBeGreaterThan(top);
    }
  });
}

test('INFO-3: the row with the buttons stays when the details grow on after the panel has reached its limit', async ({ sunshine }) => {
  const [width, height, bottom] = [402, 874, 34];
  await sunshine.page.setViewportSize({ width, height });
  await sunshine.reduceMotion();
  await sunshine.openAt(NOON);
  await dress(sunshine, [62, 0, bottom], 160);
  await sunshine.rest();
  // One frame of the opening details in which the texts are just as high as the panel can be.
  await sunshine.panel.evaluate((panel) => {
    const [body, all] = [panel.querySelector('.body') as HTMLElement, panel.querySelector('.details') as HTMLElement];
    all.style.height = `${Number.parseFloat(getComputedStyle(body).maxHeight) - body.getBoundingClientRect().height}px`;
  });
  await toggle(sunshine).click();
  await sunshine.frames(2);
  const before = await boxOf(sunshine.panel.locator('.body'));
  await details(sunshine).evaluate((all) => all.style.removeProperty('height'));
  await sunshine.frames(2);
  expect(await boxOf(sunshine.panel.locator('.body'))).toEqual(before);
  expect((await boxOf(sunshine.date)).bottom).toBeLessThanOrEqual(height - bottom);
});

for (const [width, height, percent] of [[1280, 800, 100], [1280, 800, 200], [840, 900, 100], [840, 900, 200], [1024, 500, 100]] as const) {
  test(`E03-REQ-14, VIEW-11: the panel beside the open settings at ${width} × ${height} and ${percent} %`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openAt(NOON, { settings: { detailsOpen: true } });
    await dress(sunshine, [0, 0, 0], percent);
    await sunshine.settings.click();
    await sunshine.page.waitForTimeout(500);
    const { page, panel, date, time, now, headline, periods } = sunshine;
    const settings = await boxOf(sunshine.front);
    const crosshair = await boxOf(page.locator('.crosshair'));
    expect(overlap(await boxOf(panel), settings)).toBe(false);
    for (const part of [headline, periods, date, time, now, page.locator('.sun .time'), page.locator('.crosshair')]) {
      const box = await boxOf(part);
      expect([box.x >= 0, box.right <= width, overlap(box, settings)]).toEqual([true, true, false]);
    }
    expect(await isCut(panel.locator('h2, .answer p, .when button, dt, dd'))).toEqual([]);
    for (const part of [panel.locator('.body'), page.locator('.sun .time')]) expect(overlap(await boxOf(part), crosshair)).toBe(false);
  });
}

test('E03-REQ-36, VIEW-12: the hint of the first start stays until `Got it`', async ({ sunshine }) => {
  sunshine.knowsHint = false;
  await sunshine.openAt(NOON);
  await expect(hint(sunshine)).toMatchAriaSnapshot(`
    - paragraph: Drag the map to choose a place.
    - paragraph: Drag the sun to choose the time.
    - button "Got it"
  `);
  await sunshine.page.reload();
  await expect(hint(sunshine)).toBeVisible();
  // A drag beside it moves the map, and the hint stays.
  await sunshine.fingers([(t) => [40 + 200 * t, 420]]);
  await expect(hint(sunshine)).toBeVisible();
  // The map information takes its place for as long as it is open.
  await sunshine.information.click();
  await expect(sunshine.sources).toBeVisible();
  await expect(hint(sunshine)).toHaveCount(0);
  await sunshine.information.click();
  await expect(hint(sunshine)).toBeVisible();
  const button = sunshine.page.getByRole('button', { name: 'Got it' });
  const size = await boxOf(button);
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(48);
  await button.click();
  await expect(hint(sunshine)).toHaveCount(0);
  // The focus goes to the line above it, not to nowhere. A tap leaves no ring there, the keyboard does.
  await expect(sunshine.information).toBeFocused();
  expect(await sunshine.information.evaluate((line) => line.matches(':focus-visible'))).toBe(false);
  await sunshine.page.evaluate(() => localStorage.removeItem('sunshine2:settings'));
  await sunshine.page.reload();
  await button.focus();
  await sunshine.page.keyboard.press('Enter');
  await expect(sunshine.information).toBeFocused();
  expect(await sunshine.information.evaluate((line) => line.matches(':focus-visible'))).toBe(true);
  await sunshine.page.reload();
  await sunshine.sunIsThere();
  await expect(hint(sunshine)).toHaveCount(0);
});

for (const { width, height, covered, percent } of WINDOWS.flatMap((window) => window.percents.map((percent) => ({ ...window, percent })))) {
  test(`E03-REQ-36, VIEW-11: the hint at ${width} × ${height} and ${percent} % is whole or not there`, async ({ sunshine }) => {
    sunshine.knowsHint = false;
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openAt(NOON);
    const [top, side] = covered;
    await dress(sunshine, covered, percent);
    const { page, coordinates, information, notice, settings, label } = sunshine;
    for (const isOnline of [true, false]) {
      if (!isOnline) await sunshine.goOffline();
      await expect(notice).toHaveCount(isOnline ? 0 : 1);
      await sunshine.rest();
      if ((await hint(sunshine).count()) === 0) {
        expect(percent === 100 && height > 560 && isOnline).toBe(false);
        continue;
      }
      const box = await boxOf(hint(sunshine));
      const button = await boxOf(page.getByRole('button', { name: 'Got it' }));
      expect([box.x >= side, box.y >= top, box.right <= width - side]).toEqual([true, true, true]);
      expect([button.y >= box.y, button.bottom <= box.bottom, button.x >= box.x, button.right <= box.right]).toEqual([true, true, true, true]);
      expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(48);
      const others = { coordinates, information, settings, label, crosshair: page.locator('.crosshair'), sun: page.locator('.sun .time'), body: page.locator('.body'), ...(!isOnline && { notice }) };
      const covers: string[] = [];
      for (const [name, part] of Object.entries(others)) if (overlap(box, await boxOf(part))) covers.push(name);
      expect(covers).toEqual([]);
      // Both sentences can be read, two lines at a time or more.
      const lines = await hint(sunshine).locator('.scrolls').evaluate((text) => (text.clientHeight - 6) / Number.parseFloat(getComputedStyle(text).lineHeight));
      expect(lines).toBeGreaterThanOrEqual(1.95);
    }
  });
}

test('INV-6: the controls of the panel are large, named, and seen while focused', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { sun, date, time, now, page } = sunshine;
  const luminance = ([r, g, b]: number[]) => {
    const [x, y, z] = [r, g, b].map((one) => {
      const part = (one as number) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * x + 0.7152 * y + 0.0722 * z;
  };
  const rgb = (text: string) => (text.match(/[\d.]+/g) ?? []).map(Number);
  for (const button of [toggle(sunshine), date, time, now]) {
    const box = await boxOf(button);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
    const [text, ground] = await button.evaluate((element) => {
      let behind: Element | null = element;
      while (behind && /, 0\)$/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement;
      return [getComputedStyle(element).color, getComputedStyle(behind as Element).backgroundColor];
    }) as [string, string];
    const [a, b] = [luminance(rgb(text)), luminance(rgb(ground))];
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(7);
  }
  const grip = await boxOf(sun);
  expect(Math.min(grip.width, grip.height)).toBeGreaterThanOrEqual(48);
  // Tab reaches them in the order of the screen reader, and each shows where the focus is.
  await sun.focus();
  const panel = await boxOf(sunshine.panel);
  for (const next of [page.getByRole('button', { name: 'Earlier', exact: true }), page.getByRole('button', { name: 'Later', exact: true }), toggle(sunshine), date, time, now]) {
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    // The panel stays as it is, and the outline is whole.
    expect(await boxOf(sunshine.panel)).toEqual(panel);
    expect((await boxOf(next)).x).toBeGreaterThanOrEqual(6);
    expect(await styles(next, ['outline-style', 'outline-width'])).toEqual({ 'outline-style': 'solid', 'outline-width': '3px' });
  }
});

test('STATE-4: details and hint start with their defaults where a value is wrong', async ({ sunshine }) => {
  sunshine.knowsHint = false;
  await sunshine.page.clock.setFixedTime(new Date(NOON));
  await sunshine.remember({ settings: { detailsOpen: 'yes', hintDismissed: 1 }, view: INTERLAKEN });
  await sunshine.open();
  await expect(toggle(sunshine)).toHaveAttribute('aria-expanded', 'false');
  await expect(hint(sunshine)).toBeVisible();
});

test('VIEW-4: with open details, a turned phone or a lower window has the layout of a fresh start', async ({ sunshine }) => {
  const { page } = sunshine;
  const layout = async () => {
    await page.waitForTimeout(400);
    return Promise.all([sunshine.panel, page.locator('.panel .body'), page.locator('.sun .time')].map(boxOf));
  };
  await sunshine.openAt(NOON, { settings: { detailsOpen: true } });
  for (const [width, height] of [[844, 390], [390, 844], [1280, 800], [1280, 600]] as const) {
    await page.setViewportSize({ width, height });
    const turned = await layout();
    await page.reload();
    await sunshine.sunIsThere();
    expect(turned).toEqual(await layout());
  }
});

test('E03-REQ-10: on a phone on its side, open details make the line to the sun shorter', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 844, height: 390 });
  await sunshine.openAt(NOON);
  const length = async () => {
    const [cross, sun] = [await boxOf(sunshine.page.locator('.crosshair')), await boxOf(sunshine.page.locator('.sun-line .disc'))];
    return Math.hypot(sun.x + sun.width / 2 - cross.x - cross.width / 2, sun.y + sun.height / 2 - cross.y - cross.height / 2);
  };
  const long = await length();
  expect(long).toBeLessThanOrEqual(70.5);
  await toggle(sunshine).click();
  await sunshine.page.waitForTimeout(400);
  expect(await length()).toBeLessThan(long);
  expect(await length()).toBeLessThanOrEqual(42.5);
});

test('INFO-6: at night, too, the ridge stays where it is while the sun of another place is computed', async ({ sunshine }) => {
  await sunshine.openAt('2025-12-21T20:00:00+01:00');
  await dress(sunshine, [0, 0, 0], 200);
  await sunshine.page.waitForTimeout(400);
  const before = await boxOf(sunshine.ridge);
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.fingers([(t) => [40 + 300 * t, 300]], 3);
  await expect(sunshine.periods).toBeEmpty();
  expect(await boxOf(sunshine.ridge)).toEqual(before);
});
