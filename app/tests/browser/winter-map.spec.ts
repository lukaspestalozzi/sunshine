import { pictureOf } from '../../src/core/winter-map.ts';
import { tileColour } from '../tile-picture.ts';
import { winterColour } from '../winter-tile.ts';
import type { MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';
import { boxOf } from './windows.ts';

const FOG = [0xe1, 0xe6, 0xeb];
const NO_MAP = 'No Swiss winter map here';
const SOURCES = {
  openTopoMap: '© OpenStreetMap, OpenTopoMap, Mapterhorn',
  winter: '© swisstopo, Mapterhorn',
  both: '© swisstopo, OpenStreetMap, OpenTopoMap, Mapterhorn',
};
const WINTER = { map: 'Swiss winter map' };
const INNSBRUCK = { lat: 47.2692, lon: 11.4041 };
/** North of Basel, where the sheets of tile zoom 16 reach 4 km beyond the border. */
const NEAR_BASEL = { lat: 47.6, lon: 7.62 };

const card = ({ page }: MapPage) => page.getByRole('dialog', { name: 'Map', exact: true });
const choose = async (sunshine: MapPage, name: string) => {
  await sunshine.layers.click();
  await card(sunshine).getByRole('radio', { name, exact: true }).click();
  await card(sunshine).getByRole('button', { name: 'Close' }).click();
};
/** Opens the page with the winter map at a place. */
const open = async (sunshine: MapPage, { zoom = 10, ...place }: { lat: number; lon: number; zoom?: number } = { lat: 46.8182, lon: 8.2275 }) => {
  await sunshine.remember({ settings: WINTER, view: { ...place, zoom } });
  await sunshine.open();
  await sunshine.tilesArrive(sunshine.winter);
  await sunshine.withoutPanel();
};
/** The tile under a point of the usual window, at a tile zoom. */
const tileUnder = (zoom: number, { lat, lon }: { lat: number; lon: number }, z: number, x = 195, y = 346.04) => {
  const ptPerTile = 512 * 2 ** (zoom - z);
  const south = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
  return [z, Math.floor(((lon + 180) / 360) * 2 ** z + (x - 195) / ptPerTile), Math.floor(south * 2 ** z + (y - 346.04) / ptPerTile)] as const;
};
/** A JPEG keeps a colour to within a step or two. */
const expectColour = (found: number[], wanted: readonly number[]) => {
  for (const [i, value] of found.entries()) expect(Math.abs(value - (wanted[i] as number)), `${found} is not ${wanted}`).toBeLessThanOrEqual(3);
};

test('E09-REQ-02, E09-REQ-03, VIEW-14: a choice shows the other map at once, and everything else stays', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.withoutPanel();
  await expect(sunshine.information).toHaveText(SOURCES.openTopoMap);
  const time = await sunshine.time.textContent();
  await sunshine.layers.click();
  const options = card(sunshine).getByRole('radio');
  await expect(options).toHaveText(['OpenTopoMap', 'Swiss winter map']);
  await expect(options.nth(0)).toBeChecked();
  const before = sunshine.maps.requests.length;
  await options.nth(1).click();
  await expect(options.nth(1)).toBeChecked();
  await expect(options.nth(0)).not.toBeChecked();
  await sunshine.tilesArrive(sunshine.winter);
  // The card stays open.
  await card(sunshine).getByRole('button', { name: 'Close' }).click();
  await expect(card(sunshine)).toHaveCount(0);
  await expect(sunshine.layers).toBeFocused();
  await expect(sunshine.information).toHaveText(SOURCES.winter);
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  expect(await sunshine.time.textContent()).toBe(time);
  await expect(sunshine.notice).toHaveCount(0);

  // EARTH-4: its tiles are one zoom finer. And the first map isn't asked any more (NETW-3).
  expect(new Set(sunshine.winter.requests.map(({ z }) => z))).toEqual(new Set([12]));
  expectColour(await sunshine.colourAt(180, 330), winterColour(...tileUnder(10, { lat: 46.8182, lon: 8.2275 }, 12, 180, 330)));
  await sunshine.fingers([(t) => [195, 500 - 200 * t]]);
  await sunshine.tilesArrive(sunshine.winter);
  expect(sunshine.maps.requests.length).toBe(before);
  expect(sunshine.others).toEqual([]);

  const asked = sunshine.winter.requests.length;
  await sunshine.fingers([(t) => [195, 300 + 200 * t]]);
  await choose(sunshine, 'OpenTopoMap');
  await sunshine.rest();
  expect(await sunshine.colourAt(180, 330)).toEqual(tileColour(...tileUnder(10, { lat: 46.8182, lon: 8.2275 }, 11, 180, 330)));
  expect(sunshine.winter.requests.length).toBe(asked);
});

test('E09-REQ-04, STATE-4: the choice is there after a restart, and the other map isn’t asked', async ({ sunshine }) => {
  await sunshine.openMap();
  await choose(sunshine, 'Swiss winter map');
  await sunshine.tilesArrive(sunshine.winter);
  sunshine.maps.requests.length = 0;
  sunshine.winter.requests.length = 0;
  await sunshine.page.reload();
  await sunshine.tilesArrive(sunshine.winter);
  await expect(sunshine.information).toHaveText(SOURCES.winter);
  expect(sunshine.maps.requests).toEqual([]);
});

test('E09-REQ-08, SRC-2: the card of the sources names swisstopo with its link', async ({ sunshine }) => {
  await open(sunshine);
  await sunshine.information.click();
  await expect(sunshine.card.locator('p')).toHaveText(['Swiss winter map: © swisstopo', 'Elevation: © Mapterhorn and its sources', 'Shade', 'Unknown']);
  await expect(sunshine.card.getByRole('link', { name: 'swisstopo' })).toHaveAttribute('href', 'https://www.swisstopo.admin.ch');
});

test('E09-REQ-07, VIEW-15: where the winter map ends there is Fog, and the notice leads to the other map', async ({ sunshine }) => {
  await open(sunshine, { ...INNSBRUCK, zoom: 9.6 });
  await expect(sunshine.notice).toHaveText(`${NO_MAP}OpenTopoMap`);
  expect(await sunshine.colourAt(180, 330)).toEqual(FOG);
  // The edge goes down the window at the left. The tile on it is cut, and the next one to the east isn't asked for.
  const [, x, y] = tileUnder(9.6, INNSBRUCK, 12, 60, 330);
  expectColour(await sunshine.colourAt(60, 330), winterColour(12, x, y));
  for (const { z, x, y } of sunshine.winter.requests) expect(pictureOf(z, x, y)).not.toBe('nothing');
  await sunshine.notice.getByRole('button', { name: 'OpenTopoMap' }).click();
  await expect(sunshine.notice).toHaveCount(0);
  await sunshine.tilesArrive();
  expect(await sunshine.colourAt(180, 330)).toEqual(tileColour(...tileUnder(9.6, INNSBRUCK, 11, 180, 330)));
  await expect(sunshine.information).toHaveText(SOURCES.openTopoMap);
});

test('VIEW-15: the notice comes and goes with the place and the zoom', async ({ sunshine }) => {
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  // Landeck has the tiles of zoom 13 and not those of zoom 14.
  await open(sunshine, { lat: 47.14, lon: 10.57, zoom: 11 });
  await expect(sunshine.notice).toHaveCount(0);
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await expect(sunshine.notice).toHaveText(`${NO_MAP}OpenTopoMap`);
  await sunshine.page.keyboard.press('-');
  await expect(sunshine.notice).toHaveCount(0);
});

test('VIEW-15: beyond the border, the finest tiles that reach there show enlarged', async ({ sunshine }) => {
  await open(sunshine, { ...NEAR_BASEL, zoom: 15 });
  await expect(sunshine.notice).toHaveCount(0);
  expect(new Set(sunshine.winter.requests.map(({ z }) => z))).toEqual(new Set([16]));
  expectColour(await sunshine.colourAt(180, 330), winterColour(...tileUnder(15, NEAR_BASEL, 16, 180, 330)));
});

test('E09-REQ-06, VIEW-15: in the country the finest tiles show', async ({ sunshine }) => {
  const thun = { lat: 46.758, lon: 7.628 };
  await open(sunshine, { ...thun, zoom: 16.6 });
  expect(new Set(sunshine.winter.requests.map(({ z }) => z))).toEqual(new Set([16, 19]));
  expectColour(await sunshine.colourAt(180, 330), winterColour(...tileUnder(16.6, thun, 19, 180, 330)));
});

test('STATE-2: tiles of the winter map that failed are there again after the network’s return', async ({ sunshine }) => {
  await open(sunshine);
  await sunshine.goOffline();
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.tilesArrive(sunshine.winter);
  expect(await sunshine.colourAt(180, 330)).toEqual(FOG);
  await sunshine.goOnline();
  await expect.poll(() => sunshine.colourAt(180, 330), { timeout: 5000 }).not.toEqual(FOG);
});

test('E09-REQ-01, INV-6: the card works with the keyboard, Escape closes it, and a screen reader hears it', async ({ sunshine }) => {
  await sunshine.openMap();
  for (let i = 0; i < 6; i++) await sunshine.page.keyboard.press('Tab');
  await expect(sunshine.layers).toBeFocused();
  await sunshine.page.keyboard.press('Enter');
  await expect(card(sunshine)).toMatchAriaSnapshot(`
    - dialog "Map":
      - /children: equal
      - heading "Map" [level=2]
      - radiogroup "Map":
        - radio "OpenTopoMap" [checked]
        - radio "Swiss winter map"
      - button "Close"
  `);
  await expect(card(sunshine).getByRole('radio', { name: 'OpenTopoMap' })).toBeFocused();
  await sunshine.page.keyboard.press('ArrowDown');
  await sunshine.page.keyboard.press('Space');
  await expect(card(sunshine).getByRole('radio', { name: 'Swiss winter map' })).toBeChecked();
  await sunshine.page.keyboard.press('Escape');
  await expect(card(sunshine)).toHaveCount(0);
  await expect(sunshine.layers).toBeFocused();
});

test('SITE-3: the browser’s back closes the card, and a tap beside it, too', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.layers.click();
  await expect(card(sunshine)).toBeVisible();
  await sunshine.page.goBack();
  await expect(card(sunshine)).toHaveCount(0);
  await sunshine.layers.click();
  await sunshine.page.mouse.click(195, 30);
  await expect(card(sunshine)).toHaveCount(0);
});

test.describe('in a phone app', () => {
  /** Opens the app at the Alps overview with the winter map. */
  const openApp = async (sunshine: MapPage, isStored: MapPage['isStored'] = () => false) => {
    sunshine.isStored = isStored;
    await sunshine.becomePhoneApp({ settings: WINTER });
    await sunshine.open();
    await sunshine.withoutPanel();
  };
  const place = { lat: 46.8182, lon: 8.2275 };

  test('E09-REQ-18, VIEW-15: offline, stored tiles of OpenTopoMap show where none of the winter map is stored', async ({ sunshine }) => {
    await openApp(sunshine, (source) => source === 'map');
    await sunshine.tilesArrive(sunshine.winter);
    expectColour(await sunshine.colourAt(180, 330), winterColour(...tileUnder(10, place, 12, 180, 330)));
    await expect(sunshine.information).toHaveText(SOURCES.winter);

    // From now on the phone has the tiles of the eastern half only. The crosshair stands in column 2141.
    sunshine.winter.answer = (_z, x) => (x >= 2141 ? {} : { status: 503 });
    await sunshine.page.evaluate(() => {
      window.sunshineOnline = false;
      window.dispatchEvent(new Event('sunshineonline'));
    });
    await expect(sunshine.information).toHaveText(SOURCES.both);
    await sunshine.information.click();
    await expect(sunshine.card.locator('p')).toHaveText([
      'Swiss winter map: © swisstopo',
      'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)',
      'Elevation: © Mapterhorn and its sources',
      'Shade',
      'Unknown',
    ]);
    await sunshine.information.click();
    // A view of tiles that aren't there yet.
    await sunshine.fingers([(t) => [195, 200 + 600 * t]]);
    await sunshine.tilesArrive(sunshine.winter);
    const centre = await sunshine.position();
    expect(await sunshine.colourAt(100, 250)).toEqual(tileColour(...tileUnder(10, centre, 11, 100, 250)));
    expectColour(await sunshine.colourAt(290, 250), winterColour(...tileUnder(10, centre, 12, 290, 250)));
    // The phone would send a request for a tile that isn't stored.
    expect(sunshine.maps.requests).toEqual([]);
  });

  test('REG-4: with the network, no stored tile of OpenTopoMap shows under the winter map', async ({ sunshine }) => {
    sunshine.winter.answer = () => ({ status: 503 });
    await openApp(sunshine, (source) => source === 'map');
    await sunshine.tilesArrive(sunshine.winter);
    expect(await sunshine.colourAt(180, 330)).toEqual(FOG);
  });
});

test('E09-REQ-21, BUDGET-3: no pause over 100 ms while the winter map moves, comes and goes', ALONE, async ({ sunshine }) => {
  await sunshine.remember({ settings: { ...WINTER, timings: true } });
  await sunshine.open();
  await sunshine.tilesArrive(sunshine.winter);
  const pause = await sunshine.quietestPause(async () => {
    // Along the edge, where tiles are cut, too.
    await sunshine.fingers([(t) => [60 + 300 * t, 400 + 200 * t]]);
    await sunshine.fingers([(t) => [360 - 300 * t, 600 - 200 * t]]);
    await choose(sunshine, 'OpenTopoMap');
    await choose(sunshine, 'Swiss winter map');
    await sunshine.rest();
  });
  expect(pause).toBeLessThanOrEqual(100);
});

test('LOOK-5: the button and the rows of the card can be tapped on 48 pt', async ({ sunshine }) => {
  await sunshine.openMap();
  const round = await boxOf(sunshine.layers);
  expect([round.width, round.height]).toEqual([48, 48]);
  await sunshine.layers.click();
  for (const row of [...(await card(sunshine).getByRole('radio').all()), card(sunshine).getByRole('button', { name: 'Close' })]) {
    const { width, height } = await boxOf(row);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(48);
  }
});
