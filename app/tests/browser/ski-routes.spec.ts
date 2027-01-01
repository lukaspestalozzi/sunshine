import { routesPartOf } from '../../src/core/ski-routes.ts';
import { ROUTE_COLOUR } from '../route-tile.ts';
import { tileColour } from '../tile-picture.ts';
import { type MapPage, INTERLAKEN as SEEN_AT_13 } from './map-page.ts';
import { NOON, OverlayPage, open } from './overlay.ts';
import { ALONE, expect, test } from './test.ts';

test.use({ timezoneId: 'Europe/Zurich' });
// At night, no line to the sun goes over the map.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2025-12-21T22:00:00Z')));

const ON = { skiRoutes: true };
const UNAVAILABLE = 'Ski routes unavailable';
/** At zoom 12, the tests' ski route goes through the window here: across the middle of a tile of zoom 13. */
const INTERLAKEN = { ...SEEN_AT_13, zoom: 12 };
const ROUTE_Y = 275;
/** The edge of what is known goes from the north to the south through the window, at the right of the crosshair. */
const GLURNS = { lat: 46.67, lon: 10.55, zoom: 11 };
/** Where the edge is, and the route. */
const [EDGE_X, GLURNS_Y] = [222, 433];

const card = ({ page }: MapPage) => page.getByRole('dialog', { name: 'Map', exact: true });
const routes = (sunshine: MapPage) => card(sunshine).getByRole('switch', { name: 'Ski routes', exact: true });
const flip = async (sunshine: MapPage) => {
  await sunshine.layers.click();
  await routes(sunshine).click();
  await card(sunshine).getByRole('button', { name: 'Close' }).click();
};
const show = async (sunshine: MapPage, view = INTERLAKEN) => {
  await sunshine.remember({ settings: ON, view });
  await sunshine.open();
  await sunshine.withoutPanel();
};

/** The colours of the screen from a point on to the right, one for each pt. */
async function row({ page }: MapPage, x: number, y: number, width: number): Promise<number[][]> {
  const picture = await page.screenshot({ clip: { x, y, width, height: 1 }, scale: 'css' });
  return page.evaluate(async (base64) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
    const context = new OffscreenCanvas(image.width, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;
    context.drawImage(image, 0, 0);
    return Array.from({ length: image.width }, (_, i) => [...context.getImageData(i, 0, 1, 1).data.slice(0, 3)]);
  }, picture.toString('base64'));
}
const isRoute = (colour: number[]) => `${colour}` === `${ROUTE_COLOUR}`;
/** Whether the map is hatched from a point on: 2.5 of 8 pt across the stripes are grey, and the map shows between them. */
async function isHatched(sunshine: MapPage, x: number, y: number): Promise<boolean> {
  const colours = await row(sunshine, x, y, 34);
  const counts = new Map<string, number>();
  for (const colour of colours) counts.set(`${colour}`, (counts.get(`${colour}`) ?? 0) + 1);
  const [map = '', count = 0] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];
  const stripe = map.split(',').map((value, i) => 0.45 * Number(value) + 0.55 * ([0x66, 0x71, 0x7d][i] as number));
  const ofStripes = colours.filter((colour) => colour.every((value, i) => Math.abs(value - (stripe[i] as number)) <= 2)).length;
  return count >= 15 && count < 30 && ofStripes >= 4;
}

test('E09-REQ-02, E09-REQ-03, E09-REQ-15, VIEW-16: the switch shows the ski routes at once, and everything else stays', async ({ sunshine }) => {
  await sunshine.remember({ view: INTERLAKEN });
  await sunshine.open();
  await sunshine.tilesArrive();
  await sunshine.withoutPanel();
  const time = await sunshine.time.textContent();
  const place = await sunshine.coordinates.textContent();
  expect((await row(sunshine, 20, ROUTE_Y, 300)).filter(isRoute)).toEqual([]);
  await sunshine.layers.click();
  await expect(routes(sunshine)).not.toBeChecked();
  expect(sunshine.routes.requests).toEqual([]);
  await routes(sunshine).click();
  await expect(routes(sunshine)).toBeChecked();
  await sunshine.tilesArrive(sunshine.routes);
  // The card stays open.
  await card(sunshine).getByRole('button', { name: 'Close' }).click();
  await expect(sunshine.layers).toBeFocused();
  await sunshine.rest();
  // EARTH-4: its tiles are as large as those of OpenTopoMap.
  expect(new Set(sunshine.routes.requests.map(({ z }) => z))).toEqual(new Set([13]));
  expect((await row(sunshine, 20, ROUTE_Y, 300)).every(isRoute)).toBe(true);
  // Elsewhere, its tiles are clear.
  const below = tileColour(13, 4274, 2891);
  expect(await sunshine.colourAt(150, ROUTE_Y + 20)).toEqual(below);
  await expect(sunshine.coordinates).toHaveText(place as string);
  expect(await sunshine.time.textContent()).toBe(time);
  await expect(sunshine.notice).toHaveCount(0);

  await flip(sunshine);
  await expect.poll(() => sunshine.colourAt(150, ROUTE_Y)).toEqual(below);
  const asked = sunshine.routes.requests.length;
  await sunshine.fingers([(t) => [195, 500 - 200 * t]]);
  await sunshine.tilesArrive();
  expect(sunshine.routes.requests.length).toBe(asked);
  expect(sunshine.others).toEqual([]);
});

test('E09-REQ-04, STATE-4: the ski routes are there after a restart', async ({ sunshine }) => {
  await sunshine.openMap();
  await flip(sunshine);
  await sunshine.tilesArrive(sunshine.routes);
  sunshine.routes.requests.length = 0;
  await sunshine.page.reload();
  await sunshine.tilesArrive(sunshine.routes);
  await sunshine.layers.click();
  await expect(routes(sunshine)).toBeChecked();
});

test('E09-REQ-08, VIEW-13, SRC-2: their sources are named while they are on', async ({ sunshine }) => {
  await show(sunshine);
  await expect(sunshine.information).toHaveText('© OpenStreetMap, OpenTopoMap, swisstopo, SAC, Mapterhorn');
  await sunshine.information.click();
  await expect(sunshine.card.locator('p')).toHaveText([
    'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)',
    'Ski routes: © swisstopo, Swiss Alpine Club SAC',
    'Elevation: © Mapterhorn and its sources',
    'Shade',
    'Unknown',
  ]);
  await expect(sunshine.card.getByRole('link', { name: 'swisstopo' })).toHaveAttribute('href', 'https://www.swisstopo.admin.ch');
  await expect(sunshine.card.getByRole('link', { name: 'Swiss Alpine Club SAC' })).toHaveAttribute('href', 'https://www.sac-cas.ch');
  await sunshine.information.click();
  await sunshine.layers.click();
  await card(sunshine).getByRole('radio', { name: 'Swiss winter map' }).click();
  await expect(sunshine.information).toHaveText('© swisstopo, SAC, Mapterhorn');
  await card(sunshine).getByRole('button', { name: 'Close' }).click();
  await sunshine.tilesArrive(sunshine.winter);
  await expect.poll(() => sunshine.colourAt(150, ROUTE_Y + 20)).not.toEqual(tileColour(13, 4274, 2891));
  expect((await row(sunshine, 20, ROUTE_Y, 300)).every(isRoute)).toBe(true);
  await sunshine.layers.click();
  await routes(sunshine).click();
  await expect(sunshine.information).toHaveText('© swisstopo, Mapterhorn');
});

test('E09-REQ-09, OVL-5: the ski routes lie above sun and shade', async ({ sunshine }) => {
  const overlay = await open(sunshine, { time: NOON, settings: ON });
  await sunshine.tilesArrive(sunshine.routes);
  await overlay.onlyTheMap();
  const along = (y: number) => Array.from({ length: 300 }, (_, i) => [20 + i, y] as const);
  expect(new Set(await overlay.looksAt(along(ROUTE_Y + 20)))).toEqual(new Set(['sun', 'shade']));
  expect((await row(sunshine, 20, ROUTE_Y, 300)).every(isRoute)).toBe(true);
});

test('E09-REQ-12, VIEW-17: where nothing is known of ski routes the map is hatched, and the notice says so at the crosshair', async ({ sunshine }) => {
  await show(sunshine, GLURNS);
  await sunshine.tilesArrive(sunshine.routes);
  await expect(sunshine.notice).toHaveCount(0);
  const colours = await row(sunshine, 0, GLURNS_Y, 390);
  expect(colours.slice(0, EDGE_X - 8).every(isRoute)).toBe(true);
  expect(colours.slice(EDGE_X + 8).some(isRoute)).toBe(false);
  // The edge cuts this tile. Those beyond it are looked at below.
  for (const x of [EDGE_X + 10, 350]) expect(await isHatched(sunshine, x, GLURNS_Y), `${x}`).toBe(true);
  for (const x of [20, 150]) expect(await isHatched(sunshine, x, GLURNS_Y - 40), `${x}`).toBe(false);
  await sunshine.fingers([(t) => [300 - 100 * t, 300]]);
  await expect(sunshine.notice).toHaveText('No ski route data here');
  await sunshine.fingers([(t) => [300 - 290 * t, 300]]);
  await sunshine.fingers([(t) => [300 - 290 * t, 300]]);
  await sunshine.rest();
  // No request goes where nothing is.
  for (const { z, x, y } of sunshine.routes.requests) expect(routesPartOf(z, x, y)).not.toBe('nothing');
  for (const x of [20, 300]) expect(await isHatched(sunshine, x, GLURNS_Y), `${x}`).toBe(true);
  await expect(sunshine.notice).toHaveText('No ski route data here');
  await flip(sunshine);
  await expect(sunshine.notice).toHaveCount(0);
  await expect.poll(() => isHatched(sunshine, 300, GLURNS_Y)).toBe(false);
});

test('E09-REQ-13, VIEW-17: a tile that failed is hatched, and the notice stays until it is there', async ({ sunshine }) => {
  const isFailing = (x: number) => x === 4275;
  sunshine.routes.answer = (_z, x) => (isFailing(x) ? { status: 503 } : {});
  await show(sunshine);
  await expect(sunshine.notice).toHaveText(UNAVAILABLE);
  await sunshine.tilesArrive();
  // The column 4275 begins 19 pt at the right of the crosshair.
  await expect.poll(async () => (await row(sunshine, 20, ROUTE_Y, 190)).every(isRoute)).toBe(true);
  await expect.poll(() => isHatched(sunshine, 250, ROUTE_Y)).toBe(true);
  // The map itself is asked for as before.
  expect(await sunshine.colourAt(150, ROUTE_Y + 20)).toEqual(tileColour(13, 4274, 2891));
  // Away from it there is nothing to say.
  await sunshine.fingers([(t) => [60 + 300 * t, 500]]);
  await expect(sunshine.notice).toHaveCount(0);
  await sunshine.fingers([(t) => [360 - 300 * t, 500]]);
  await expect(sunshine.notice).toHaveText(UNAVAILABLE);
  // It goes with the routes.
  await flip(sunshine);
  await expect(sunshine.notice).toHaveCount(0);
  await flip(sunshine);
  await expect(sunshine.notice).toHaveText(UNAVAILABLE);
  sunshine.routes.answer = () => ({});
  await expect(sunshine.notice).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(async () => (await row(sunshine, 20, ROUTE_Y, 300)).every(isRoute)).toBe(true);
});

test('INV-1, VIEW-17: ski routes that take more than a second are announced', async ({ sunshine }) => {
  sunshine.routes.answer = () => ({ delay: 3000 });
  await show(sunshine);
  await expect(sunshine.notice).toHaveText('Loading ski routes …');
  const since = Math.min(...sunshine.routes.requests.map(({ start }) => start));
  expect(Date.now() - since).toBeGreaterThan(500);
  await expect(sunshine.notice).toHaveCount(0);
  // Those that come sooner aren't.
  sunshine.routes.answer = () => ({ delay: 300 });
  await sunshine.page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    new MutationObserver(() => said.push(document.querySelector('.notices')?.textContent ?? '')).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  const before = sunshine.routes.requests.length;
  await sunshine.fingers([(t) => [195, 200 + 400 * t]]);
  await expect.poll(() => sunshine.routes.requests.length).toBeGreaterThan(before);
  await sunshine.tilesArrive(sunshine.routes);
  const said = await sunshine.page.evaluate(() => (window as unknown as { said: string[] }).said);
  expect(said.filter((text) => text.includes('ski'))).toEqual([]);
});

test('EARTH-4: beyond tile zoom 17, the ski routes show enlarged', async ({ sunshine }) => {
  await show(sunshine, { ...INTERLAKEN, zoom: 17 });
  await sunshine.tilesArrive(sunshine.routes);
  expect(new Set(sunshine.routes.requests.map(({ z }) => z))).toEqual(new Set([17]));
});

test.describe('in a phone app', () => {
  test('E09-REQ-19, VIEW-17: offline, a tile that isn’t stored is hatched, and a stored one shows', async ({ sunshine }) => {
    await sunshine.becomePhoneApp({ settings: ON, state: { view: INTERLAKEN } });
    sunshine.routes.answer = (_z, x) => (x === 4275 ? { status: 503 } : {});
    await sunshine.page.addInitScript(() => {
      window.sunshineOnline = false;
    });
    await sunshine.open();
    await sunshine.withoutPanel();
    await expect(sunshine.notice).toHaveText(['You are offline. Map tiles may be missing.', UNAVAILABLE]);
    await expect.poll(async () => (await row(sunshine, 20, ROUTE_Y, 190)).every(isRoute)).toBe(true);
    await expect.poll(() => isHatched(sunshine, 250, ROUTE_Y)).toBe(true);
    // STATE-2: with the network, they are there within 5 s. The repeats become rare: after 1, 2 and 4 s the next is due 8 s later.
    await sunshine.page.waitForTimeout(7500);
    sunshine.routes.answer = () => ({});
    await sunshine.page.evaluate(() => {
      window.sunshineOnline = true;
      window.dispatchEvent(new Event('sunshineonline'));
    });
    await expect(sunshine.notice).toHaveCount(0);
    await expect.poll(async () => (await row(sunshine, 20, ROUTE_Y, 300)).every(isRoute)).toBe(true);
  });
});

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('E09-REQ-14, NETW-4, NETW-9: the winter map and the ski routes share the limits and the pause of their server', async ({ sunshine }) => {
    let asked = 0;
    sunshine.routes.answer = () => ({ delay: 500 });
    sunshine.winter.answer = () => {
      if (asked) return { delay: 500 };
      asked = Date.now();
      return { status: 503, headers: { 'Retry-After': '5', 'Access-Control-Expose-Headers': 'Retry-After' } };
    };
    await sunshine.remember({ settings: { ...ON, map: 'Swiss winter map' }, view: INTERLAKEN });
    await sunshine.open();
    const all = () => [...sunshine.winter.requests, ...sunshine.routes.requests];
    await expect.poll(() => all().length, { timeout: 12_000 }).toBeGreaterThan(40);
    await sunshine.tilesArrive(sunshine.winter);
    await sunshine.tilesArrive(sunshine.routes);
    expect(sunshine.routes.requests.length).toBeGreaterThan(20);
    expect(all().filter(({ start }) => start > asked + 500 && start < asked + 4900)).toEqual([]);
    const together = all().map(({ start }) => all().filter((one) => one.start <= start && (one.end as number) > start).length);
    expect(Math.max(...together)).toBeLessThanOrEqual(20);
  });
});

test('E09-REQ-21, BUDGET-3: no pause over 100 ms while the ski routes move, come and go over the winter map, with sun and shade', ALONE, async ({
  sunshine,
}) => {
  // From here to the north, the edges of the winter map and of the ski routes both go through the window.
  const overlay = await OverlayPage.of(sunshine);
  await sunshine.openAt('2025-12-21T11:00:00Z', {
    ...GLURNS,
    zoom: 11.6,
    settings: { ...ON, map: 'Swiss winter map', overlay: true, timings: true },
  });
  await overlay.isThere();
  const all = async () => {
    await sunshine.tilesArrive(sunshine.winter);
    await sunshine.tilesArrive(sunshine.routes);
  };
  await all();
  const cut = () => sunshine.routes.requests.filter(({ z, x, y }) => typeof routesPartOf(z, x, y) !== 'string').length;
  const pause = await sunshine.quietestPause(async () => {
    const before = cut();
    await sunshine.fingers([(t) => [195, 100 + 500 * t]]);
    await all();
    expect(cut()).toBeGreaterThan(before);
    await flip(sunshine);
    await flip(sunshine);
    await sunshine.rest();
  });
  expect(pause).toBeLessThanOrEqual(100);
});
