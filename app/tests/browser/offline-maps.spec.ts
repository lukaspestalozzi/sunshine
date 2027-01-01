import type { Locator } from '@playwright/test';
import type { KeptRegion, RegionState } from '../../src/platform/port.ts';
import { tileColour } from '../tile-picture.ts';
import { colour, size, styles } from './design.ts';
import { CROSSHAIR, LAUTERBRUNNEN, type MapPage } from './map-page.ts';
import { expect, test } from './test.ts';
import { boxOf, dress, WINDOWS } from './windows.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const HERE = { ...LAUTERBRUNNEN, zoom: 12 };
/** The window is 390 × 844 pt, and a pt is 13.13 m there. */
const COST = /^46\.\d{4}° N, 7\.9091° E, 5\.1 × 11\.1 km, about \d+ MiB, about \d+ min$/;
const TOO_LARGE = 'Zoom in to map zoom 11 or more to download an area';
const MIB = 2 ** 20;

/** A region as the phone keeps it, 0.1° wide and high. */
const region = (id: number, name: string | null, state: RegionState, rest: Partial<KeptRegion> = {}): KeptRegion => ({
  id,
  text: JSON.stringify({ name, area: [7.8, 46.6, 7.9, 46.5] }),
  state,
  done: 0,
  all: 1000,
  ...rest,
});
const DONE = region(1, 'Lauterbrunnen', 'complete', { completedAt: Date.parse('2025-12-20T23:30:00Z'), bytes: 131.4 * MIB, done: 1000 });
const DONE_AT = { completedAt: DONE.completedAt, bytes: DONE.bytes };
/** One in each state, the first one added first. */
const EACH = [
  DONE,
  region(2, 'Adelboden', 'downloading', { done: 419 }),
  region(3, 'Wengen', 'waiting'),
  region(4, 'Grindelwald', 'no network', { done: 555 }),
  region(5, 'Mürren', 'no storage', { done: 999 }),
  region(6, 'Kandersteg', 'no server', { done: 1 }),
  region(7, null, 'paused', { done: 300 }),
];

const button = (sunshine: MapPage) => sunshine.front.getByRole('button', { name: 'Download visible area', exact: true });
/** What it costs, or why it isn't possible. */
const line = (sunshine: MapPage) => sunshine.front.locator('.note').first();
const rows = (sunshine: MapPage) => sunshine.front.getByRole('listitem');
const row = (sunshine: MapPage, name: string) => rows(sunshine).filter({ hasText: name });
const names = (sunshine: MapPage) =>
  rows(sunshine).evaluateAll((all) => all.map((one) => one.querySelector('button')?.firstChild?.textContent));
const dialog = (sunshine: MapPage) => sunshine.page.getByRole('dialog');
const inDialog = (sunshine: MapPage, name: string) => dialog(sunshine).getByRole('button', { name, exact: true });

interface Opened {
  readonly at?: { lat: number; lon: number; zoom: number };
  readonly regions?: readonly KeptRegion[];
  readonly settings?: Record<string, unknown>;
}

/** A phone app's map. */
async function openPhone(sunshine: MapPage, { at = HERE, regions = [], settings }: Opened = {}): Promise<void> {
  await sunshine.becomePhoneApp({ settings, content: { regions } });
  await sunshine.page.addInitScript((view) => {
    const { sunshineStart } = window;
    Object.assign(sunshineStart as object, { kept: JSON.stringify({ view }) });
  }, at);
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText(/\d/);
}
async function openPage(sunshine: MapPage): Promise<void> {
  await sunshine.settings.click();
  await sunshine.entry('Offline maps').click();
  await expect(sunshine.front.getByRole('heading', { name: 'Offline maps', level: 1 })).toBeVisible();
}
const open = async (sunshine: MapPage, opened?: Opened) => {
  await openPhone(sunshine, opened);
  await openPage(sunshine);
};

test('E07-REQ-01, SITE-2: `Offline maps` is the first entry of a phone app, and the website has none', async ({ sunshine }) => {
  await openPhone(sunshine);
  await sunshine.settings.click();
  const first = sunshine.front.locator('header ~ *').first();
  await expect(first).toHaveText('Offline mapsDownload areas to use without a connection');
  await first.click();
  await expect(sunshine.front).toHaveAccessibleName('Offline maps');
  await sunshine.back.click();
  await expect(sunshine.front).toHaveAccessibleName('Settings');
  await expect(first).toBeFocused();
});

test('E07-REQ-01, SITE-2: the website has no `Offline maps`', async ({ sunshine }) => {
  await sunshine.open();
  await sunshine.settings.click();
  await expect(sunshine.front).toHaveAccessibleName('Settings');
  await expect(sunshine.front).not.toContainText('Offline maps');
});

test('E07-REQ-02, E07-REQ-25: the page without a region, and the storage used', async ({ sunshine }) => {
  await open(sunshine);
  await expect(sunshine.front).toMatchAriaSnapshot(`
    - region "Offline maps":
      - /children: equal
      - button "Back"
      - heading "Offline maps" [level=1]
      - button "Download visible area"
      - paragraph: ${COST}
      - paragraph: Regions hold OpenTopoMap, but no Swiss winter map and no ski routes.
      - heading "Regions" [level=2]
      - paragraph: No offline regions yet
      - list
      - heading "Storage" [level=2]
      - paragraph: Map tiles 0 MiB
      - paragraph: Elevation tiles 0 MiB
      - paragraph: Swiss winter map 0 MiB
      - paragraph: Ski routes 0 MiB
  `);
  await sunshine.shellSays('sunshineRegions', { bytes: { map: 27.6 * MIB, elevation: 142.4 * MIB, winter: 8.6 * MIB, routes: 1.4 * MIB } });
  await expect(sunshine.front).toContainText('Map tiles 28 MiB');
  await expect(sunshine.front).toContainText('Elevation tiles 142 MiB');
  await expect(sunshine.front).toContainText('Swiss winter map 9 MiB');
  await expect(sunshine.front).toContainText('Ski routes 1 MiB');
});

test('E07-REQ-11, E07-REQ-14, E07-REQ-20: each region says how far it is and what it waits for', async ({ sunshine }) => {
  await open(sunshine, { regions: EACH });
  await expect(rows(sunshine)).toHaveText([
    '46.5500° N, 7.8500° EPaused · open Sunshine to continue',
    'KanderstegIncomplete (0 %) · waiting for the server',
    'MürrenIncomplete (99 %) · waiting for storage',
    'GrindelwaldIncomplete (55 %) · waiting for network',
    'WengenWaiting',
    'AdelbodenDownloading 41 %',
    // In Switzerland, it is the next day already.
    'Lauterbrunnen2025-12-21 · 131 MiB',
  ]);
  const bars = sunshine.front.getByRole('progressbar');
  await expect(bars).toHaveCount(6);
  expect(await bars.evaluateAll((all) => all.map((bar) => bar.getAttribute('aria-valuenow')))).toEqual(['30', '0', '99', '55', '0', '41']);
  await expect(row(sunshine, 'Lauterbrunnen').getByRole('progressbar')).toHaveCount(0);
  // 100 % is said only when the region is complete.
  await sunshine.shellSays('sunshineRegions', { regions: [region(2, 'Adelboden', 'downloading', { done: 1000 })] });
  await expect(rows(sunshine)).toHaveText(['AdelbodenDownloading 99 %']);
  await sunshine.shellSays('sunshineRegions', { regions: [{ ...DONE, id: 2 }] });
  await expect(rows(sunshine)).toHaveText(['Lauterbrunnen2025-12-21 · 131 MiB']);
});

for (const [zoom, says] of [[10.99, TOO_LARGE], [11, /, 10\.2 × 22\.1 km, about \d+ MiB, about \d+ min$/]] as const) {
  test(`E07-REQ-03, E07-REQ-04: at zoom ${zoom} the line says ${says}`, async ({ sunshine }) => {
    await open(sunshine, { at: { ...HERE, zoom } });
    await expect(line(sunshine)).toHaveText(says);
    await expect(button(sunshine)).toHaveAttribute('aria-disabled', String(says === TOO_LARGE));
    await button(sunshine).click({ force: true });
    await expect(rows(sunshine)).toHaveCount(says === TOO_LARGE ? 0 : 1);
  });
}

test('E07-REQ-04, EARTH-1: an area across the 180° meridian can’t be downloaded', async ({ sunshine }) => {
  await open(sunshine, { at: { lat: 66, lon: 179.99, zoom: 12 } });
  await expect(line(sunshine)).toHaveText('Areas across the 180° meridian cannot be downloaded');
  await expect(button(sunshine)).toHaveAttribute('aria-disabled', 'true');
  await button(sunshine).click({ force: true });
  expect(await sunshine.told('sunshineAddRegion')).toEqual([]);
});

test('E07-REQ-06, E07-REQ-16: a tap adds the region at the top and says so, once for each visit', async ({ sunshine }) => {
  await open(sunshine, { regions: [DONE] });
  await button(sunshine).focus();
  await sunshine.page.keyboard.press('Enter');
  await expect(line(sunshine)).toHaveText('Added to the list below.');
  await expect(button(sunshine)).toHaveAttribute('aria-disabled', 'true');
  await expect(button(sunshine)).toBeFocused();
  await expect(rows(sunshine)).toHaveCount(2);
  await expect(rows(sunshine).first()).toHaveText(/^46\.\d{4}° N, 7\.9091° EWaiting$/);
  await sunshine.page.keyboard.press('Enter');
  const added = (await sunshine.told('sunshineAddRegion')).map((text) => JSON.parse(text));
  expect(added).toHaveLength(1);
  const [west, north, east, south] = JSON.parse(added[0].text).area;
  // Half of 390 pt to the west and to the east. The crosshair stands at 41 % of the height.
  expect([west, east]).toEqual([expect.closeTo(7.9091 - 0.03347, 4), expect.closeTo(7.9091 + 0.03347, 4)]);
  expect(north - HERE.lat).toBeGreaterThan(0.03);
  expect(HERE.lat - south).toBeGreaterThan(north - HERE.lat);
  expect(added[0].ranges.map(({ source, z }: { source: string; z: number }) => `${source} ${z}`)).toEqual([
    ...[6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map((z) => `map ${z}`),
    ...[10, 11, 12, 13, 14].map((z) => `elevation ${z}`),
  ]);
  await sunshine.back.click();
  await sunshine.entry('Offline maps').click();
  await expect(button(sunshine)).toHaveAttribute('aria-disabled', 'false');
  await expect(line(sunshine)).toHaveText(/^46\.\d{4}° N, 7\.9091° E 2, /);
});

test('E07-REQ-05: on a wide window it is the area that the map shows beside the page', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await open(sunshine);
  // The map beside the page is 880 pt wide.
  await expect(line(sunshine)).toHaveText(/, 11\.5 × 10\.5 km, /);
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await expect(line(sunshine)).toHaveText(/, 5\.8 × 5\.2 km, /);
  // A screen reader doesn't read each new size while the map moves.
  await expect(sunshine.front.getByRole('status')).toHaveText('');
  await button(sunshine).click();
  await expect(sunshine.front.getByRole('status')).toHaveText('Added to the list below.');
  // It says so until the page is opened again (REG-3).
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await sunshine.rest();
  await expect(line(sunshine)).toHaveText('Added to the list below.');
});

test('E07-REQ-18: while the page is closed, nothing in it follows the map', async ({ sunshine }) => {
  await openPhone(sunshine);
  const closed = sunshine.page.locator('.page', { has: sunshine.page.locator('h1', { hasText: 'Offline maps' }) }).locator('.note').first();
  const before = await closed.textContent();
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await sunshine.rest();
  expect(await closed.textContent()).toBe(before);
  await openPage(sunshine);
  await expect(line(sunshine)).toHaveText(/, 2\.6 × 5\.5 km, /);
});

test.describe('E07-REQ-12: the name', () => {
  const find = async (sunshine: MapPage, text: string, title = text) => {
    await sunshine.openSearch.click();
    await sunshine.searchFor(text);
    await sunshine.found(title).click();
    await expect(sunshine.front).toHaveCount(0);
  };

  test('is the place that was last chosen in the area, and a second one gets a number', async ({ sunshine }) => {
    await openPhone(sunshine);
    await find(sunshine, 'Lauterbrunnen');
    await openPage(sunshine);
    await expect(line(sunshine)).toHaveText(/^Lauterbrunnen, /);
    await button(sunshine).click();
    await expect.poll(() => names(sunshine)).toEqual(['Lauterbrunnen']);
    await sunshine.back.click();
    await sunshine.entry('Offline maps').click();
    await expect(line(sunshine)).toHaveText(/^Lauterbrunnen 2, /);
    await button(sunshine).click();
    await expect.poll(() => names(sunshine)).toEqual(['Lauterbrunnen 2', 'Lauterbrunnen']);
  });

  test('is known after a restart, too, without opening the search', async ({ sunshine }) => {
    await openPhone(sunshine);
    const recent = [
      { id: 'N1', title: 'Bern', detail: 'city', lat: 46.948, lon: 7.4474 },
      { id: 'N2', title: 'Wengwald', detail: 'hamlet', lat: 46.6, lon: 7.91 },
    ].map((place) => JSON.stringify({ place }));
    await sunshine.page.route('**/shelves/recent', (route) =>
      route.fulfill({ headers: { 'Sunshine-From': 'storage' }, body: ['{"text":"lau"}', ...recent].join('\n') }),
    );
    await openPage(sunshine);
    await expect(line(sunshine)).toHaveText(/^Wengwald, /);
  });

  test('is otherwise the middle of the area in the chosen format, which goes on to count', async ({ sunshine }) => {
    await open(sunshine, { settings: { coordinates: 'Degrees, minutes, seconds' }, regions: [region(1, null, 'complete', DONE_AT)] });
    await expect(line(sunshine)).toHaveText(/^46°3\d′\d\d(\.\d)?″ N, 7°54′3\d(\.\d)?″ E, /);
    await expect.poll(() => names(sunshine)).toEqual([expect.stringMatching(/^46°33′/)]);
    await sunshine.back.click();
    await sunshine.choose('Coordinates', 'Decimal');
    await sunshine.entry('Offline maps').click();
    await expect.poll(() => names(sunshine)).toEqual(['46.5500° N, 7.8500° E']);
  });
});

test.describe('E07-REQ-13: a tap on a region', () => {
  // The middle of the area, 0.1° × 0.1°: 390 pt for 0.1° of longitude are zoom 11.42.
  const shown = async (sunshine: MapPage, width: number, height: number) => {
    const state = (await sunshine.told('sunshineState')).slice(-1)[0] as string;
    const { view } = JSON.parse(state);
    expect(view.lon).toBeCloseTo(7.85, 4);
    expect(view.zoom).toBeCloseTo(Math.min(Math.log2((width * 3600) / 512), Math.log2((height * 3600 * 0.6872) / 512)), 1);
  };

  test('shows its area and closes the pages', async ({ sunshine }) => {
    await open(sunshine, { regions: [DONE] });
    await row(sunshine, 'Lauterbrunnen').getByRole('button').first().click();
    await expect(sunshine.front).toHaveCount(0);
    await expect(sunshine.coordinates).toHaveText(/ N, 7\.8500° E$/);
    await expect.poll(() => shown(sunshine, 390, 844).then(() => true, () => false)).toBe(true);
  });

  test('on a wide window leaves the page open', async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width: 1280, height: 800 });
    await open(sunshine, { regions: [DONE] });
    await row(sunshine, 'Lauterbrunnen').getByRole('button').first().click();
    await expect(sunshine.coordinates).toHaveText(/ N, 7\.8500° E$/);
    await expect(sunshine.front).toHaveAccessibleName('Offline maps');
    await expect.poll(() => shown(sunshine, 880, 800).then(() => true, () => false)).toBe(true);
  });

  test('ends the waiting for the location', async ({ sunshine }) => {
    await openPhone(sunshine, { regions: [DONE] });
    await sunshine.shellSays('sunshineLocation', { access: 'precise' });
    await sunshine.location.click();
    await sunshine.locationIs('waiting');
    await openPage(sunshine);
    await row(sunshine, 'Lauterbrunnen').getByRole('button').first().click();
    await sunshine.locationIs('idle');
  });
});

test('E07-REQ-15: a region is deleted after a question, and the rest stays', async ({ sunshine }) => {
  await open(sunshine, { regions: EACH.slice(0, 2) });
  const bin = row(sunshine, 'Adelboden').getByRole('button', { name: 'Delete region', exact: true });
  await bin.focus();
  await sunshine.page.keyboard.press('Enter');
  await expect(dialog(sunshine)).toHaveAccessibleName('Delete the offline region Adelboden?');
  await inDialog(sunshine, 'Cancel').click();
  await expect(dialog(sunshine)).toHaveCount(0);
  await expect(bin).toBeFocused();
  expect(await sunshine.told('sunshineDeleteRegion')).toEqual([]);

  await bin.click();
  // The phone's own way back leaves the region as it is, too.
  await sunshine.page.evaluate(() => dispatchEvent(new Event('sunshineback')));
  await expect(dialog(sunshine)).toHaveCount(0);
  await bin.click();
  await inDialog(sunshine, 'Delete').click();
  await expect(dialog(sunshine)).toHaveCount(0);
  await expect.poll(() => names(sunshine)).toEqual(['Lauterbrunnen']);
  expect(await sunshine.told('sunshineDeleteRegion')).toEqual(['2']);
  await expect(sunshine.front.getByRole('heading', { level: 1 })).toBeFocused();
  // The next question is about the other one.
  await row(sunshine, 'Lauterbrunnen').getByRole('button', { name: 'Delete region', exact: true }).click();
  await expect(dialog(sunshine)).toHaveAccessibleName('Delete the offline region Lauterbrunnen?');
});

test('E07-REQ-34: a region gets another name, whether it is complete or not', async ({ sunshine }) => {
  await open(sunshine, { regions: [DONE, region(7, null, 'downloading')] });
  const pencil = (name: string) => row(sunshine, name).getByRole('button', { name: 'Rename region', exact: true });
  const field = sunshine.page.getByRole('textbox', { name: 'Name of the region' });
  await pencil('Lauterbrunnen').click();
  await expect(dialog(sunshine)).toHaveAccessibleName('Name of the region');
  await expect(field).toHaveValue('Lauterbrunnen');
  await expect(field).toBeFocused();
  expect(await field.evaluate((input: HTMLInputElement) => input.selectionEnd)).toBe(13);
  await sunshine.page.keyboard.type('Something else');
  await inDialog(sunshine, 'Cancel').click();
  await expect.poll(() => names(sunshine)).toEqual(['46.5500° N, 7.8500° E', 'Lauterbrunnen']);
  await expect(pencil('Lauterbrunnen')).toBeFocused();

  // The same name again changes nothing, nor does a name of spaces, for which nothing can be saved.
  await pencil('Lauterbrunnen').click();
  await expect(field).toHaveValue('Lauterbrunnen');
  await inDialog(sunshine, 'Save').click();
  await expect(dialog(sunshine)).toHaveCount(0);
  await pencil('Lauterbrunnen').click();
  for (const nothing of ['', '   ']) {
    await field.fill(nothing);
    await expect(inDialog(sunshine, 'Save')).toHaveAttribute('aria-disabled', 'true');
    await field.press('Enter');
    await expect(dialog(sunshine)).toBeVisible();
  }
  expect(await sunshine.told('sunshineChangeRegion')).toEqual([]);

  // After a look at another app, nothing of it is lost.
  await field.fill('Winter');
  await field.blur();
  await field.focus();
  expect(await field.evaluate((input: HTMLInputElement) => input.selectionStart === input.selectionEnd)).toBe(true);

  await field.fill('  Winter tour ');
  await field.press('Enter');
  await expect.poll(() => names(sunshine)).toEqual(['46.5500° N, 7.8500° E', 'Winter tour']);
  await pencil('46.5500').click();
  await field.fill('Winter tour');
  await inDialog(sunshine, 'Save').click();
  await expect.poll(() => names(sunshine)).toEqual(['Winter tour 2', 'Winter tour']);
  await pencil('Winter tour 2').click();
  await field.fill('');
  await sunshine.page.keyboard.type('x'.repeat(61));
  await expect(field).toHaveValue('x'.repeat(60));
  await inDialog(sunshine, 'Cancel').click();
  await row(sunshine, 'Winter tour 2').getByRole('button', { name: 'Delete region', exact: true }).click();
  await expect(dialog(sunshine)).toHaveAccessibleName('Delete the offline region Winter tour 2?');
  // Nothing was sent anywhere, and the page is the same.
  expect(sunshine.others).toEqual([]);
});

test('E07-REQ-27: clearing isn’t available while a region downloads, and says why', async ({ sunshine }) => {
  await openPhone(sunshine, { regions: EACH.slice(0, 3) });
  await sunshine.settings.click();
  const action = sunshine.front.locator('.action', { hasText: 'Clear browsed tiles' });
  await expect(action.getByRole('status')).toHaveText('Not available while a region is downloading');
  await expect(action.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  await action.getByRole('button').click({ force: true });
  expect(await sunshine.told('sunshineClearTiles')).toEqual([]);
  // One that only waits is no obstacle.
  await sunshine.shellSays('sunshineRegions', { regions: [DONE, region(2, 'Adelboden', 'no network')] });
  await expect(action.getByRole('status')).toHaveText('');
  await action.getByRole('button').click();
  await expect(action.getByRole('status')).toHaveText('Browsed tiles cleared');
  expect(await sunshine.told('sunshineClearTiles')).toEqual(['']);
});

for (const added of [false, true]) {
  test(`E07-REQ-32: the app comes back to the page ${added ? 'after' : 'before'} the tap, with the same area`, async ({ sunshine }) => {
    await openPhone(sunshine);
    await openPage(sunshine);
    const cost = await line(sunshine).innerText();
    if (added) await button(sunshine).click();
    await expect(line(sunshine)).toHaveText(added ? 'Added to the list below.' : cost);
    await sunshine.isSeen(false);
    const state = JSON.parse((await sunshine.told('sunshineState')).slice(-1)[0] as string);
    const later = await sunshine.page.context().newPage();
    const again = new (sunshine.constructor as new (page: typeof later) => MapPage)(later);
    // Upright before, lying on its side now: the area stays the one from before.
    await later.setViewportSize({ width: 844, height: 390 });
    await again.becomePhoneApp({ state });
    await again.open();
    await expect(again.front).toHaveAccessibleName('Offline maps');
    await expect(line(again)).toHaveText(added ? 'Added to the list below.' : cost);
  });
}

/** In hundredths of a pixel: Firefox gives a height of 48 as 47.99997 where the element begins at a fraction. */
const least = async (part: Locator) => {
  const { width, height } = await boxOf(part);
  return Math.round(Math.min(width, height) * 100) / 100;
};

/** How wide its edge is. At its own size, a browser rounds it down to whole pixels, and WebKit does so at every size. */
const edgeOf = (part: Locator) =>
  part.evaluate((element: HTMLElement) => {
    element.style.zoom = '2';
    const { borderTopWidth } = getComputedStyle(element);
    element.style.zoom = '';
    return borderTopWidth;
  });

test('E07-REQ-31: the page looks as DESIGN.md says', async ({ sunshine, browserName }) => {
  await open(sunshine, { regions: EACH });
  const main = button(sunshine);
  expect(await styles(main, ['background-color', 'border-top-color', 'color', 'font-weight', 'font-size'])).toEqual({
    'background-color': colour('sun'),
    'border-top-color': colour('ink'),
    color: colour('ink'),
    'font-weight': '600',
    'font-size': size('row', 'fontSize'),
  });
  const edge = browserName === 'webkit' ? '1px' : '1.5px';
  expect(await edgeOf(main)).toBe(edge);
  await sunshine.rest();
  const place = await boxOf(main);
  expect([place.x, place.width, place.height]).toEqual([20, 350, 52]);
  const secondary = { color: colour('slate'), 'font-size': size('secondary', 'fontSize') };
  expect(await styles(line(sunshine), ['color', 'font-size'])).toEqual(secondary);
  await main.click();
  await expect(main).toHaveCSS('background-color', colour('fog'));
  expect(await styles(main, ['border-top-color', 'color'])).toEqual({ 'border-top-color': 'rgba(0, 0, 0, 0)', color: colour('slate') });

  const one = row(sunshine, 'Adelboden');
  const text = await boxOf(one.locator('small'));
  const bar = await boxOf(one.getByRole('progressbar'));
  expect([bar.height, bar.width, bar.y > text.bottom]).toEqual([6, 350 - 2 * 48 + 12, true]);
  expect(await styles(one.locator('small'), ['color', 'font-size'])).toEqual(secondary);
  for (const name of ['Rename region', 'Delete region']) {
    const { width, height } = await boxOf(one.getByRole('button', { name, exact: true }));
    expect([name, width, height]).toEqual([name, 48, 48]);
    // A screen reader hears which region the button is about.
    await expect(one.getByRole('button', { name, exact: true })).toHaveAccessibleDescription('Adelboden');
  }
  await one.getByRole('button', { name: 'Delete region', exact: true }).click();
  await expect(inDialog(sunshine, 'Delete')).toHaveCSS('color', colour('here'));
  await inDialog(sunshine, 'Cancel').click();
  await one.getByRole('button', { name: 'Rename region', exact: true }).click();
  const field = sunshine.page.getByRole('textbox');
  expect((await boxOf(field)).height).toBe(52);
  expect(await edgeOf(field)).toBe(edge);
  expect(await styles(field, ['border-top-color', 'border-top-left-radius'])).toEqual({
    'border-top-color': colour('ink'),
    'border-top-left-radius': '12px',
  });
});

for (const { width, height, covered, percents } of WINDOWS) {
  for (const percent of percents) {
    test(`E07-REQ-31, INV-6: at ${width} × ${height} and ${percent} % nothing is cut off`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      const longest = region(8, 'Lauterbrunnen beim Staubbachfall und Umgebung, Berner Oberland', 'no server');
      await open(sunshine, { regions: [...EACH, longest] });
      await dress(sunshine, covered, percent);
      await expect(rows(sunshine)).toHaveCount(8);
      const [top, side, bottom] = covered;
      const wrong = await sunshine.front.evaluate((page) => {
        const found: string[] = [];
        for (const part of page.querySelectorAll<HTMLElement>('button, p, small, h2')) {
          const { width: w, height: h, right } = part.getBoundingClientRect();
          const name = part.ariaLabel ?? (part.textContent as string);
          if (part.tagName === 'BUTTON' && Math.min(w, h) < 47.99) found.push(`${name} is small: ${w} × ${h}`);
          if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline') found.push(`${name} is cut`);
          if (right > page.getBoundingClientRect().right) found.push(`${name} goes out`);
        }
        if (page.scrollWidth > page.clientWidth) found.push('the page scrolls sideways');
        return found;
      });
      expect(wrong).toEqual([]);
      for (const name of ['Rename region', 'Delete region']) {
        await rows(sunshine).last().getByRole('button', { name, exact: true }).click();
        const box = await boxOf(dialog(sunshine));
        expect([box.x >= side, box.y >= top, box.right <= width - side, box.bottom <= height - bottom]).toEqual([true, true, true, true]);
        for (const answer of await dialog(sunshine).getByRole('button').all()) expect(await least(answer)).toBeGreaterThanOrEqual(48);
        expect(await dialog(sunshine).evaluate((all) => all.scrollWidth <= all.clientWidth)).toBe(true);
        await inDialog(sunshine, 'Cancel').scrollIntoViewIfNeeded();
        await inDialog(sunshine, 'Cancel').click();
      }
    });
  }
}

test('E07-REQ-34, E05-REQ-37: the dialog for the name stays above the keyboard', async ({ sunshine }) => {
  await open(sunshine, { regions: [DONE] });
  await row(sunshine, 'Lauterbrunnen').getByRole('button', { name: 'Rename region', exact: true }).click();
  await sunshine.shellSays('sunshineWindow', { insets: { top: 24, right: 0, bottom: 0, left: 0 }, keyboard: 500 });
  await expect.poll(async () => (await boxOf(dialog(sunshine))).bottom).toBeLessThanOrEqual(344);
  expect((await boxOf(dialog(sunshine))).y).toBeGreaterThanOrEqual(24);
});

test.describe('E07-REQ-08, VIEW-6: where an image of zoom 17 is missing', () => {
  const PLACE = { ...LAUTERBRUNNEN, zoom: 16 };
  /** The number of the tile of a zoom under a place of the window, worked out without the app. */
  const tileAt = (z: number, x: number, y: number) => {
    const { lat, lon, zoom } = PLACE;
    const world = 512 * 2 ** zoom;
    const north = Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI);
    const [east, south] = [(lon + 180) / 360 + (x - CROSSHAIR.x) / world, 0.5 - north + (y - CROSSHAIR.y) / world];
    return [z, Math.floor(east * 2 ** z), Math.floor(south * 2 ** z)] as const;
  };
  const SPOTS = [[120, 200], [250, 240], [60, 480]] as const;
  const colours = (sunshine: MapPage) => Promise.all(SPOTS.map(([x, y]) => sunshine.colourAt(x, y)));
  const wanted = (z: number) => SPOTS.map(([x, y]) => tileColour(...tileAt(z, x, y)));
  const FOG = [0xe1, 0xe6, 0xeb];

  test('the stored one of zoom 16 shows enlarged until the network is there', async ({ sunshine }) => {
    sunshine.isStored = (source, z) => source === 'map' && z === 16;
    sunshine.maps.answer = () => ({ status: 503 });
    await openPhone(sunshine, { at: PLACE });
    await expect.poll(() => colours(sunshine)).toEqual(wanted(16));
    sunshine.maps.answer = () => ({});
    // The repeats go on.
    await expect.poll(() => colours(sunshine), { timeout: 15_000 }).toEqual(wanted(17));
  });

  test('or slow to come, the stored one of zoom 16 shows at once', async ({ sunshine }) => {
    sunshine.isStored = (_source, z) => z === 16;
    await openPhone(sunshine, { at: PLACE });
    await sunshine.page.route('**/tiles/map/17/*/*', () => undefined);
    await sunshine.page.reload();
    await expect.poll(() => colours(sunshine)).toEqual(wanted(16));
  });

  test('and nothing is stored, there is Fog, and further out nobody asks for stored images', async ({ sunshine }) => {
    const asked: number[] = [];
    sunshine.isStored = (_source, z) => {
      asked.push(z);
      return false;
    };
    sunshine.maps.answer = () => ({ status: 503 });
    await openPhone(sunshine, { at: PLACE });
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    await sunshine.rest();
    expect(await colours(sunshine)).toEqual([FOG, FOG, FOG]);
    expect(new Set(asked)).toEqual(new Set([16]));
    await sunshine.map.focus();
    await sunshine.page.keyboard.press('-');
    await sunshine.rest();
    asked.length = 0;
    await sunshine.page.waitForTimeout(3000);
    expect(asked).toEqual([]);
  });
});
