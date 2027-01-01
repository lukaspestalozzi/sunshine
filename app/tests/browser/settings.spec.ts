import { COORDINATE_FORMATS, type CoordinateFormat, formatPosition } from '../../src/core/coordinates.ts';
import { MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';

const ALPS = '46.8182° N, 8.2275° E';
const ALPS_IN = {
  Decimal: ALPS,
  'Degrees, minutes, seconds': '46°49′05.5″ N, 8°13′39.0″ E',
  'Swiss grid LV95': formatPosition({ lat: 46.8182, lon: 8.2275 }, 'Swiss grid LV95'),
};
const LV95 = /^\d'\d{3}'\d{3}, \d'\d{3}'\d{3}$/;

/** The view and the settings that the website has kept. */
const kept = (sunshine: MapPage, name: 'state' | 'settings') =>
  sunshine.page.evaluate((key) => JSON.parse(localStorage.getItem(key) as string), `sunshine2:${name}`);

test('E02-REQ-08, E02-REQ-09: a tap on a value changes the setting and the map at once', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  for (const format of [...COORDINATE_FORMATS].reverse()) {
    await sunshine.entry('Coordinates').click();
    await sunshine.page.getByRole('radio', { name: format }).click();
    await expect(sunshine.page.getByRole('dialog')).toHaveCount(0);
    await expect(sunshine.entry('Coordinates')).toHaveText(`Coordinates${format}`);
    await expect(sunshine.coordinates).toHaveText(ALPS_IN[format]);
  }
  await sunshine.switch('Keep screen on').click();
  await expect(sunshine.switch('Keep screen on')).toBeChecked();
  await sunshine.switch('Keep screen on').click();
  await expect(sunshine.switch('Keep screen on')).not.toBeChecked();
});

test('STATE-4, SITE-1: two tabs of the website take over each other’s settings, and neither writes over the other', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  const other = new MapPage(await sunshine.page.context().newPage());
  await other.openMap();
  await other.settings.click();
  await other.choose('Coordinates', 'Swiss grid LV95');
  await expect(sunshine.entry('Coordinates')).toHaveText('CoordinatesSwiss grid LV95');
  await sunshine.choose('Start at', 'Alps overview');
  await expect(other.entry('Start at')).toHaveText('Start atAlps overview');
  expect(await kept(sunshine, 'settings')).toMatchObject({ coordinates: 'Swiss grid LV95', startAt: 'Alps overview' });

  // A tab with another version of the website keeps what it knows: nothing goes back and forth.
  await other.page.evaluate(() => {
    const settings = JSON.parse(localStorage.getItem('sunshine2:settings') as string);
    localStorage.setItem('sunshine2:settings', JSON.stringify({ ...settings, coordinates: 'Decimal', later: 'unknown' }));
  });
  await expect(sunshine.entry('Coordinates')).toHaveText('CoordinatesDecimal');
  await sunshine.page.waitForTimeout(300);
  expect(await kept(sunshine, 'settings')).toMatchObject({ coordinates: 'Decimal', later: 'unknown' });
  // The settings cleared elsewhere are the first ones.
  await other.page.evaluate(() => localStorage.removeItem('sunshine2:settings'));
  await expect(sunshine.entry('Start at')).toHaveText('Start atLast view');
});

for (const format of COORDINATE_FORMATS) {
  test(`E02-REQ-04, E02-REQ-10, VIEW-10: ${format} follows the map in every frame`, async ({ sunshine }) => {
    await sunshine.openMap();
    await sunshine.settings.click();
    await sunshine.choose('Coordinates', format);
    await sunshine.back.click();
    await expect(sunshine.front).toHaveCount(0);
    await sunshine.page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      const look = () => {
        seen.push(document.querySelector('.coordinates')?.textContent as string);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await sunshine.fingers([(t) => [340 - 300 * t, 500 - 100 * t]], 30);
    await sunshine.rest();
    const seen = await sunshine.page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    // One place at the start, and one for each of the 30 steps.
    expect(new Set(seen).size).toBe(31);
    const { view } = await kept(sunshine, 'state');
    await expect(sunshine.coordinates).toHaveText(formatPosition(view, format));
  });
}

test('E02-REQ-11: outside the area of the Swiss grid the map shows `Decimal`, and inside the grid again', async ({ sunshine }) => {
  await sunshine.remember({ settings: { coordinates: 'Swiss grid LV95' }, view: { lat: 46.6, lon: 10.4, zoom: 10 } });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText(LV95);
  // 300 pt are 0.21°.
  await sunshine.fingers([(t) => [345 - 300 * t, 500]]);
  await expect(sunshine.coordinates).toHaveText(/^46\.6000° N, 10\.6\d{3}° E$/);
  // The dialog shows what the map would show.
  await sunshine.settings.click();
  await sunshine.entry('Coordinates').click();
  await expect(sunshine.page.getByRole('radio', { name: 'Swiss grid LV95' })).toHaveText(/^Swiss grid LV9546\.6000° N, 10\.6/);
  await sunshine.page.keyboard.press('Escape');
  await expect(sunshine.page.getByRole('dialog')).toHaveCount(0);
  await sunshine.back.click();
  await expect(sunshine.front).toHaveCount(0);
  await sunshine.fingers([(t) => [45 + 300 * t, 500]]);
  await expect(sunshine.coordinates).toHaveText(LV95);
});

/** A wake lock of our own, which writes down what the page asks for. */
const fakeWakeLock = (refuses: string) => `
  window.locks = { held: 0, asked: 0 };
  let isTapped = false;
  addEventListener('pointerup', () => { isTapped = true; }, true);
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: {
    request: async (type) => {
      locks.asked++;
      if (${refuses} || type !== 'screen') throw new DOMException('The battery is low', 'NotAllowedError');
      locks.held++;
      const lock = new EventTarget();
      const end = () => { locks.held--; lock.dispatchEvent(new Event('release')); };
      window.endLock = end;
      return Object.assign(lock, { release: async () => end() });
    },
  } });
  let visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => visibility });
  window.see = (value) => { visibility = value; document.dispatchEvent(new Event('visibilitychange')); };`;
const locks = (sunshine: MapPage) => sunshine.page.evaluate('locks') as Promise<{ held: number; asked: number }>;

test('E02-REQ-12, SITE-1: the screen stays on only while the setting is on and the map is in front', async ({ sunshine }) => {
  await sunshine.page.addInitScript(fakeWakeLock('false'));
  await sunshine.openMap();
  expect(await locks(sunshine)).toEqual({ held: 0, asked: 0 });
  await sunshine.settings.click();
  const keep = sunshine.page.getByRole('switch', { name: 'Keep screen on' });
  await keep.click();
  await expect(keep).toBeChecked();
  // The page covers the map.
  expect(await locks(sunshine)).toEqual({ held: 0, asked: 0 });
  await sunshine.back.click();
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 1 });

  // The user turns to another tab and comes back.
  await sunshine.page.evaluate('see("hidden")');
  await expect.poll(() => locks(sunshine)).toEqual({ held: 0, asked: 1 });
  await sunshine.page.evaluate('see("visible")');
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 2 });

  await sunshine.settings.click();
  await expect.poll(() => locks(sunshine)).toEqual({ held: 0, asked: 2 });
  // Beside the panel the map is in front.
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 3 });
  await keep.click();
  await expect.poll(() => locks(sunshine)).toEqual({ held: 0, asked: 3 });

  await keep.click();
  await sunshine.page.reload();
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 1 });
});

test('E02-REQ-12, SITE-1: when the browser ends the lock by itself, the next tap asks for it again', async ({ sunshine }) => {
  await sunshine.remember({ settings: { keepScreenOn: true } });
  await sunshine.page.addInitScript(fakeWakeLock('false'));
  await sunshine.openMap();
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 1 });
  // As when the battery runs low. The page stays visible.
  await sunshine.page.evaluate('endLock()');
  expect(await locks(sunshine)).toEqual({ held: 0, asked: 1 });
  await sunshine.tap(300, 600);
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 2 });
});

test('E02-REQ-12, SITE-1: when the browser refuses to keep the screen on, all else works', async ({ sunshine }) => {
  const errors: Error[] = [];
  sunshine.page.on('pageerror', (error) => errors.push(error));
  await sunshine.remember({ settings: { keepScreenOn: true } });
  await sunshine.page.addInitScript(fakeWakeLock('true'));
  await sunshine.openMap();
  expect(await locks(sunshine)).toEqual({ held: 0, asked: 1 });
  await sunshine.page.evaluate('see("hidden"); see("visible")');
  expect(await locks(sunshine)).toEqual({ held: 0, asked: 2 });
  await sunshine.settings.click();
  await expect(sunshine.switch('Keep screen on')).toBeChecked();
  expect(errors).toEqual([]);
});

test('E02-REQ-12, SITE-1: a browser that keeps the screen on only after a tap, as Safari, does it from the first tap on', async ({ sunshine }) => {
  await sunshine.remember({ settings: { keepScreenOn: true } });
  await sunshine.page.addInitScript(fakeWakeLock('!isTapped'));
  await sunshine.openMap();
  expect(await locks(sunshine)).toEqual({ held: 0, asked: 1 });
  await sunshine.tap(300, 600);
  await expect.poll(() => locks(sunshine)).toEqual({ held: 1, asked: 2 });
  await sunshine.tap(300, 600);
  expect(await locks(sunshine)).toEqual({ held: 1, asked: 2 });
});

test('E02-REQ-13: a browser that can’t keep the screen on doesn’t offer it', async ({ sunshine }) => {
  await sunshine.page.addInitScript('delete Navigator.prototype.wakeLock');
  await sunshine.openMap();
  await sunshine.settings.click();
  await expect(sunshine.entry('Coordinates')).toBeVisible();
  await expect(sunshine.switch('Keep screen on')).toHaveCount(0);
  await expect(sunshine.front).toHaveText(/^SettingsDisplayCoordinatesDecimalMapStart atLast view/);
});

test('E02-REQ-14, E02-REQ-28: a launch opens the view that `Start at` says', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [300 - 200 * t, 500 - 100 * t]]);
  const view = await sunshine.coordinates.innerText();
  // A page opens before the map has rested, and the visit ends on it.
  await sunshine.settings.click();
  expect(await kept(sunshine, 'state')).toMatchObject({ trail: ['settings'] });
  await sunshine.page.reload();
  await expect(sunshine.coordinates).toHaveText(view);
  await expect(sunshine.front).toHaveCount(0);

  await sunshine.settings.click();
  await sunshine.choose('Start at', 'Alps overview');
  // The setting is for the next start.
  await expect(sunshine.coordinates).toHaveText(view);
  await sunshine.page.reload();
  await expect(sunshine.coordinates).toHaveText(ALPS);
  await expect(sunshine.front).toHaveCount(0);
  await sunshine.tilesArrive();
  expect(await sunshine.zoom()).toBeCloseTo(10, 1);
});

test('E02-REQ-15: after the update from version 0.5.0 the last view is there, and settings stay from start to start', async ({ sunshine }) => {
  // This is how version 0.5.0 kept its state: without pages and settings.
  const old = '{"view":{"lat":46.7,"lon":8.3,"zoom":12},"informationOpen":true}';
  await sunshine.page.addInitScript((text) => {
    if (localStorage.getItem('sunshine2:state') === null) localStorage.setItem('sunshine2:state', text);
    const seen: (string | undefined)[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const now = document.querySelector('.coordinates')?.textContent;
      if (now && now !== seen.at(-1)) seen.push(now);
      requestAnimationFrame(look);
    };
    look();
  }, old);
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText('46.7000° N, 8.3000° E');
  await sunshine.settings.click();
  await sunshine.choose('Coordinates', 'Swiss grid LV95');
  await sunshine.choose('Start at', 'Last view');
  await sunshine.switch('Keep screen on').click();
  expect(await kept(sunshine, 'settings')).toEqual({
    coordinates: 'Swiss grid LV95',
    keepScreenOn: true,
    startAt: 'Last view',
    overlayOpacity: 60,
    shadeResolution: 'Normal',
    customCell: 2,
    customStep: 5,
    browsedTilesLimit: '512 MiB',
    reuseSearches: '30 days',
    timings: false,
    tiles: false,
    dayState: false,
    agreementCheck: false,
    map: 'OpenTopoMap',
    skiRoutes: false,
    overlay: false,
    detailsOpen: false,
    hintDismissed: true,
  });

  await sunshine.page.reload();
  const text = formatPosition({ lat: 46.7, lon: 8.3 }, 'Swiss grid LV95');
  await expect(sunshine.coordinates).toHaveText(text);
  await sunshine.rest();
  // From the first frame on.
  const seen = await sunshine.page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen).toEqual([text]);
  await sunshine.settings.click();
  await expect(sunshine.entry('Coordinates')).toHaveText('CoordinatesSwiss grid LV95');
  await expect(sunshine.switch('Keep screen on')).toBeChecked();
});

for (const [damaged, format] of [
  ['nonsense', 'Decimal'],
  ['null', 'Decimal'],
  ['{"coordinates":"Swiss grid LV95","keepScreenOn":"yes","startAt":"Here"}', 'Swiss grid LV95'],
] as const satisfies [string, CoordinateFormat][]) {
  test(`E02-REQ-16, STATE-4: with the kept settings ${damaged} the website starts, with defaults for what is wrong`, async ({ sunshine }) => {
    await sunshine.page.addInitScript((text) => localStorage.setItem('sunshine2:settings', text), damaged);
    await sunshine.open();
    await expect(sunshine.coordinates).toHaveText(ALPS_IN[format]);
    await sunshine.settings.click();
    await expect(sunshine.entry('Coordinates')).toHaveText(`Coordinates${format}`);
    await expect(sunshine.switch('Keep screen on')).not.toBeChecked();
    await expect(sunshine.entry('Start at')).toHaveText('Start atLast view');
  });
}

test('E02-REQ-18, SRC-2: the sources, the licences and their links, which open outside the app', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.settings.click();
  await sunshine.entry('Sources and licences').click();
  await expect(sunshine.front.locator('> p')).toHaveText([
    'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)',
    'Swiss winter map: © swisstopo',
    'Ski routes: © swisstopo, Swiss Alpine Club SAC',
    'Elevation: © Mapterhorn and its sources',
    'Search: Photon by komoot, © OpenStreetMap contributors',
    'Icons: Material Symbols (Apache License 2.0)',
    'Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)',
  ]);
  const links = await sunshine.front.locator('a').evaluateAll((all) => all.map((a) => [a.textContent, (a as HTMLAnchorElement).href, (a as HTMLAnchorElement).target]));
  expect(links).toEqual([
    ['OpenStreetMap', 'https://www.openstreetmap.org/copyright', '_blank'],
    ['OpenTopoMap', 'https://opentopomap.org/', '_blank'],
    ['CC-BY-SA', 'https://creativecommons.org/licenses/by-sa/3.0/', '_blank'],
    ['swisstopo', 'https://www.swisstopo.admin.ch/', '_blank'],
    ['swisstopo', 'https://www.swisstopo.admin.ch/', '_blank'],
    ['Swiss Alpine Club SAC', 'https://www.sac-cas.ch/', '_blank'],
    ['Mapterhorn', 'https://mapterhorn.com/attribution/', '_blank'],
    ['Photon', 'https://photon.komoot.io/', '_blank'],
    ['OpenStreetMap', 'https://www.openstreetmap.org/copyright', '_blank'],
  ]);
  // That no library of the build is missing, the build itself checks (licences.ts).
  const names = await sunshine.front.locator('summary').allInnerTexts();
  expect([...new Set(names)]).toEqual(names);
  const maplibre = sunshine.front.getByText(/^maplibre-gl \d/);
  await expect(sunshine.front.getByText('Redistribution and use in source and binary forms', { exact: false }).first()).toBeHidden();
  await maplibre.click();
  await expect(sunshine.front.locator('details[open]')).toContainText('MapLibre contributors');
  await expect(sunshine.front.locator('details[open]')).toContainText('THIS SOFTWARE IS PROVIDED');
});

test('E01-REQ-10, E02-REQ-02, E02-REQ-26: no pause of more than 100 ms beside the panel, with the Swiss grid and the debug box', ALONE, async ({ sunshine }) => {
  // The smallest window with a panel: without a graphics chip, a bigger map measures the computer and not the app.
  await sunshine.page.setViewportSize({ width: 840, height: 480 });
  await sunshine.remember({ settings: { coordinates: 'Swiss grid LV95', timings: true, tiles: true } });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText(LV95);
  await sunshine.tilesArrive();
  await sunshine.settings.click();
  await sunshine.rest();
  const pause = await sunshine.quietestPause(async () => {
    await sunshine.fingers([(t) => [400 - 350 * t, 400]], 30);
    await sunshine.fingers([(t) => [50 + 350 * t, 400]], 30);
  });
  expect(pause).toBeLessThanOrEqual(100);
});
