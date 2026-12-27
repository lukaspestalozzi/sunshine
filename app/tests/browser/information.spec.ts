import type { Locator } from '@playwright/test';
import { colour, size, styles } from './design.ts';
import { expect, test } from './test.ts';

/** SRC-2, word for word. */
const LINES = [
  'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)',
  'Elevation: © Mapterhorn and its sources',
];
const LINKS = {
  OpenStreetMap: 'https://www.openstreetmap.org/copyright',
  OpenTopoMap: 'https://opentopomap.org/',
  'CC-BY-SA': 'https://creativecommons.org/licenses/by-sa/3.0/',
  Mapterhorn: 'https://mapterhorn.com/attribution/',
};

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Not on the screen: ${locator}`);
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
};
type Box = Awaited<ReturnType<typeof boxOf>>;
/** Firefox rounds the edges of two boxes that touch to within a hair of each other. */
const HAIR = 0.01;
const overlap = (a: Box, b: Box) =>
  a.x < b.right - HAIR && b.x < a.right - HAIR && a.y < b.bottom - HAIR && b.y < a.bottom - HAIR;

test('E01-REQ-21: a tap on the line opens the card with the sources, another one closes it', async ({ sunshine }) => {
  await sunshine.openMap();
  await expect(sunshine.card).toHaveCount(0);
  await expect(sunshine.information).toHaveAttribute('aria-expanded', 'false');
  await sunshine.information.click();
  await expect(sunshine.card.locator('p')).toHaveText(LINES);
  await expect(sunshine.information).toHaveAttribute('aria-expanded', 'true');
  await sunshine.card.click({ position: { x: 150, y: 125 } });
  await sunshine.card.getByText('contributors').click({ position: { x: 5, y: 5 } });
  await sunshine.rest();
  await expect(sunshine.card).toBeVisible();
  await sunshine.information.click();
  await expect(sunshine.card).toHaveCount(0);
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
});

test('E01-REQ-21: a tap on the map closes the card and leaves the map where it is; the next one moves it', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.information.click();
  await sunshine.tap(300, 600);
  await expect(sunshine.card).toHaveCount(0);
  await sunshine.rest();
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  await sunshine.tap(300, 600);
  await sunshine.rest();
  await sunshine.rest();
  await expect(sunshine.coordinates).not.toHaveText('46.8182° N, 8.2275° E');
});

test('E01-REQ-21: moving the map leaves the card open; a double tap still zooms', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.information.click();
  await sunshine.fingers([(t) => [300 - 100 * t, 500]]);
  await expect(sunshine.card).toBeVisible();
  await sunshine.fingers([(t) => [200 + 100 * t, 500]]);
  await sunshine.tap(195, 346);
  await sunshine.tap(195, 346);
  await sunshine.rest();
  await sunshine.rest();
  expect(await sunshine.zoom()).toBeCloseTo(11, 1);
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
});

test('E01-REQ-21, VIEW-2: each link opens its address in a new tab, and the app stays as it was', async ({ sunshine, context }) => {
  // No test asks a real server.
  await context.route((url) => url.hostname !== 'localhost', (route) => route.fulfill({ contentType: 'text/html', body: 'Our page' }));
  await sunshine.openMap();
  const address = sunshine.page.url();
  await sunshine.information.click();
  await expect(sunshine.card.getByRole('link')).toHaveText(Object.keys(LINKS));
  for (const [name, to] of Object.entries(LINKS)) {
    const [tab] = await Promise.all([context.waitForEvent('page'), sunshine.card.getByRole('link', { name }).click()]);
    await expect(tab).toHaveURL(to);
    expect(await tab.evaluate(() => window.opener)).toBeNull();
    await tab.close();
  }
  expect(sunshine.page.url()).toBe(address);
  await expect(sunshine.card).toBeVisible();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
});

/** Windows with the edges that a phone covers: at the top, at both sides and at the bottom. */
const WINDOWS = [
  { width: 390, height: 844, percents: [100, 200] },
  { width: 844, height: 390, percents: [100, 200] },
  { width: 1280, height: 800, percents: [100, 200] },
  { width: 390, height: 480, percents: [100, 200] },
  { width: 640, height: 360, percents: [100, 200] },
  { width: 1024, height: 500, percents: [200] },
  { width: 360, height: 720, covered: [24, 0, 0], percents: [200] },
  // An iPhone 17 and an iPhone SE with some of Apple's sizes of text, up to the largest one.
  { width: 402, height: 874, covered: [62, 0, 34], percents: [100, 160, 194, 235, 312] },
  { width: 874, height: 402, covered: [0, 62, 21], percents: [100, 235, 312] },
  { width: 375, height: 667, covered: [20, 0, 0], percents: [100, 194, 312] },
];

/** The longest text in the pill (EARTH-5). */
const LONGEST = {
  settings: { coordinates: 'Degrees, minutes, seconds' },
  view: { lat: -46.81819, lon: -179.98765, zoom: 10 },
};

const STATES = [
  { state: '', isOnline: true, isLongest: false },
  { state: ', offline,', isOnline: false, isLongest: false },
  { state: ', offline and with the longest coordinates,', isOnline: false, isLongest: true },
];

for (const { width, height, covered = [0, 0, 0], percent, state, isOnline, isLongest } of WINDOWS.flatMap((window) =>
  window.percents.flatMap((percent) => STATES.map((state) => ({ ...window, percent, ...state }))),
  // With the iPhone's largest text, degrees, minutes and seconds leave no room for everything else.
).filter(({ percent, isLongest }) => !(percent === 312 && isLongest))) {
  test(`E01-REQ-21, E01-REQ-22, E02-REQ-10, VIEW-11: the card at ${width} × ${height} and ${percent} %${state} covers nothing and can be read`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    if (isLongest) {
      await sunshine.remember(LONGEST);
      await sunshine.open();
      await expect(sunshine.coordinates).toHaveText('46°49′05.5″ S, 179°59′15.5″ W');
    } else {
      await sunshine.openMap();
    }
    await expect(sunshine.altitude).toHaveText(/ m$/);
    const [top, side, bottom] = covered as [number, number, number];
    await sunshine.page.evaluate((style) => {
      for (const [name, value] of Object.entries(style)) document.documentElement.style.setProperty(name, value);
    }, {
      'font-size': `${percent}%`,
      '--inset-top': `${top}px`,
      '--inset-right': `${side}px`,
      '--inset-bottom': `${bottom}px`,
      '--inset-left': `${side}px`,
    });
    if (!isOnline) await sunshine.goOffline();
    await expect(sunshine.notice).toHaveCount(isOnline ? 0 : 1);
    const crosshair = await boxOf(sunshine.page.locator('.crosshair'));
    const free = async () => {
      const { altitude, coordinates, settings, information, notice, card, pause } = sunshine;
      const boxes: [string, Box][] = [];
      for (const [name, part] of Object.entries({ altitude, coordinates, settings, information, notice, card, pause })) {
        if (await part.isVisible()) boxes.push([name, await boxOf(part)]);
      }
      const wrong: unknown[] = [];
      for (const [i, [name, box]] of boxes.entries()) {
        const isInside = box.x >= side && box.y >= top && box.right <= width - side && box.bottom <= height - bottom;
        if (!isInside) wrong.push([name, 'outside', box]);
        for (const [other, otherBox] of boxes.slice(0, i)) if (overlap(box, otherBox)) wrong.push([name, box, other, otherBox]);
        // Beyond 200 % the pill and the line need the place of the crosshair themselves. The notice never gives way,
        // and in a very low window it comes close to the crosshair (VIEW-11).
        const mayCover = percent > 200 || (name === 'notice' && height < 22 * 16 * (percent / 100));
        if (!mayCover && overlap(box, crosshair)) wrong.push([name, box, 'crosshair', crosshair]);
      }
      for (const text of [coordinates, altitude]) {
        const isCut = await text.evaluate((element) => element.scrollHeight > element.clientHeight + 1);
        if (isCut) wrong.push([await text.innerText(), 'is cut']);
      }
      expect(wrong).toEqual([]);
      return boxes.length;
    };
    expect(await free()).toBeGreaterThanOrEqual(isOnline ? 4 : 5);
    await sunshine.information.click();
    expect(await free()).toBe(isOnline ? 5 : 6);

    const readable = await sunshine.sources.evaluate((sources) => {
      const line = 1.6 * Number.parseFloat(getComputedStyle(sources).fontSize);
      return { lines: (sources.clientHeight - 6) / line, fits: sources.scrollWidth <= sources.clientWidth };
    });
    expect(readable.fits).toBe(true);
    expect(readable.lines).toBeGreaterThanOrEqual(percent <= 200 ? 2 : 1);
    const seen = async (part: Locator) => {
      await part.scrollIntoViewIfNeeded();
      const [box, sources] = [await boxOf(part), await boxOf(sunshine.sources)];
      expect(box.y).toBeGreaterThanOrEqual(sources.y - 1);
      expect(Math.min(box.bottom, box.y + box.height)).toBeLessThanOrEqual(sources.bottom + 1);
    };
    for (const link of await sunshine.card.getByRole('link').all()) await seen(link);
    await sunshine.sources.evaluate((sources) => sources.scrollTo(0, sources.scrollHeight));
    expect((await boxOf(sunshine.card.locator('p').last())).bottom).toBeLessThanOrEqual((await boxOf(sunshine.sources)).bottom + 1);
  });
}

test('E01-REQ-21, VIEW-13: a tap on the upper edge of a link opens the link, also when the card is scrolled', async ({ sunshine, context }) => {
  await context.route((url) => url.hostname !== 'localhost', (route) => route.fulfill({ contentType: 'text/html', body: 'Our page' }));
  await sunshine.page.setViewportSize({ width: 390, height: 480 });
  await sunshine.openMap();
  await sunshine.page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'));
  await sunshine.information.click();
  const link = sunshine.card.getByRole('link', { name: 'OpenTopoMap' });
  await link.evaluate((element) => element.scrollIntoView({ block: 'start' }));
  const [tab] = await Promise.all([context.waitForEvent('page'), link.click({ position: { x: 20, y: 2 } })]);
  await expect(tab).toHaveURL(LINKS.OpenTopoMap);
  await expect(sunshine.card).toBeVisible();
});

test('E01-REQ-34: the altitude and the card look as DESIGN.md says', async ({ sunshine }) => {
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText(/ m$/);
  await sunshine.information.click();
  const looks = ['font-family', 'color', 'background-color', 'box-shadow', 'font-size', 'font-weight', 'border-radius'];
  const surface = {
    'font-family': expect.stringContaining('Atkinson Hyperlegible Next'),
    color: colour('ink'),
    'background-color': colour('paper'),
    'box-shadow': 'rgba(20, 32, 43, 0.28) 0px 1px 4px 0px',
  };
  expect(await styles(sunshine.altitude, [...looks, 'line-height', 'font-variant-numeric'])).toEqual({
    ...surface,
    'font-size': size('small', 'fontSize'),
    'font-weight': size('small', 'fontWeight'),
    'line-height': size('small', 'lineHeight'),
    'border-radius': '12px',
    'font-variant-numeric': 'tabular-nums',
  });
  expect(await styles(sunshine.card, looks)).toEqual({
    ...surface,
    'font-size': size('secondary', 'fontSize'),
    'font-weight': size('secondary', 'fontWeight'),
    'border-radius': '20px',
  });
  expect(await styles(sunshine.card.getByRole('link').first(), ['color', 'text-decoration-line'])).toEqual({
    color: colour('link'),
    'text-decoration-line': 'underline',
  });

  // At the upper right of the ring, without touching it.
  const crosshair = await boxOf(sunshine.page.locator('.crosshair'));
  const [centreX, centreY] = [crosshair.x + 12, crosshair.y + 12];
  const altitude = await boxOf(sunshine.altitude);
  expect(altitude.x - centreX).toBeCloseTo(15, 0);
  expect(centreY - altitude.bottom).toBeCloseTo(9, 0);
  const [line, card] = [await boxOf(sunshine.information), await boxOf(sunshine.card)];
  expect([card.x, card.y - line.bottom]).toEqual([line.x, 8]);
});

test('E01-REQ-34, LOOK-5: the line can be tapped on 48 × 48 pt and a link on 24 × 24 pt', async ({ sunshine }) => {
  await sunshine.openMap();
  /** How far up and down from its middle a control takes taps. */
  const reach = (control: Locator) =>
    control.evaluate((element) => {
      const { left, right, top, bottom } = element.getClientRects()[0] as DOMRect;
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      const count = (dx: number, dy: number) => {
        let pt = 0;
        // The middle of the next half pt decides.
        while (element.contains(document.elementFromPoint(x + dx * (pt + 0.25), y + dy * (pt + 0.25)))) pt += 0.5;
        return pt;
      };
      return { width: count(1, 0) + count(-1, 0), height: count(0, 1) + count(0, -1) };
    });
  for (const open of [false, true]) {
    if (open) await sunshine.information.click();
    const { width, height } = await reach(sunshine.information);
    expect(width).toBeGreaterThanOrEqual(48);
    expect(height).toBeGreaterThanOrEqual(48);
  }
  for (const link of await sunshine.card.getByRole('link').all()) {
    const { width, height } = await reach(link);
    expect(width).toBeGreaterThanOrEqual(24);
    expect(height).toBeGreaterThanOrEqual(24);
  }
});

test('E01-REQ-34, INV-6: the card works with the keyboard, and a screen reader hears it and the altitude', async ({ sunshine }) => {
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText('Altitude 1446 m');
  await expect(sunshine.page.locator('main')).toMatchAriaSnapshot(`
    - application "Map"
    - paragraph: Altitude 1446 m
    - paragraph: 46.8182° N, 8.2275° E
    - button "Settings"
    - button "Map information" [expanded=false]
  `);
  for (let i = 0; i < 3; i++) await sunshine.page.keyboard.press('Tab');
  await expect(sunshine.information).toBeFocused();
  await sunshine.page.keyboard.press('Enter');
  await expect(sunshine.page.locator('main')).toMatchAriaSnapshot(`
    - button "Map information" [expanded]
    - paragraph:
      - link "OpenStreetMap"
      - link "OpenTopoMap"
      - link "CC-BY-SA"
    - paragraph:
      - link "Mapterhorn"
  `);
  for (const name of Object.keys(LINKS)) {
    await sunshine.page.keyboard.press('Tab');
    const link = sunshine.card.getByRole('link', { name });
    await expect(link).toBeFocused();
    expect(await styles(link, ['outline-style', 'outline-width'])).toEqual({ 'outline-style': 'solid', 'outline-width': '3px' });
  }
  for (let i = 0; i < 4; i++) await sunshine.page.keyboard.press('Shift+Tab');
  await expect(sunshine.information).toBeFocused();
  await sunshine.page.keyboard.press('Space');
  await expect(sunshine.card).toHaveCount(0);
});
