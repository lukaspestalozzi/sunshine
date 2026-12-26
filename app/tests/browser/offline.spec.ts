import { tileColour } from '../tile-picture.ts';
import { colour, size, styles } from './design.ts';
import { expect, test } from './test.ts';

/** STATE-2, word for word. */
const OFFLINE = 'You are offline. Map tiles may be missing.';
const SLOWED = 'Loading slowed to spare the free map servers.';
const FOG = [0xe1, 0xe6, 0xeb];

test('E01-REQ-22: the notice is there while the browser is offline, and the map still moves', async ({ sunshine }) => {
  await sunshine.openMap();
  await expect(sunshine.notice).toHaveCount(0);
  await sunshine.goOffline();
  await expect(sunshine.notice).toHaveText(OFFLINE);
  // The pointer goes down on the notice, below the part that belongs to the line of sources.
  const box = await sunshine.notice.boundingBox();
  if (!box) throw new Error('No notice');
  const before = await sunshine.position();
  const y = box.y + box.height - 8;
  await sunshine.page.mouse.move(box.x + 40, y);
  await sunshine.page.mouse.down();
  await sunshine.page.mouse.move(box.x + 140, y, { steps: 5 });
  await sunshine.rest();
  await sunshine.page.mouse.up();
  expect((await sunshine.position()).lon).toBeCloseTo(before.lon - 0.0687, 3);
  await sunshine.goOnline();
  await expect(sunshine.notice).toHaveCount(0);
});

test('E01-REQ-34: the notice looks as DESIGN.md says, and a screen reader hears it', async ({ sunshine }) => {
  await sunshine.openMap();
  // The region is there before its text.
  await expect(sunshine.page.getByRole('status')).toHaveCount(1);
  const pauseBefore = await sunshine.pause.boundingBox();
  await sunshine.goOffline();
  await expect(sunshine.page.getByRole('status')).toHaveText(OFFLINE);
  const looks = ['font-family', 'color', 'background-color', 'box-shadow', 'font-size', 'font-weight', 'line-height', 'border-radius'];
  expect(await styles(sunshine.notice, looks)).toEqual({
    'font-family': expect.stringContaining('Atkinson Hyperlegible Next'),
    color: colour('ink'),
    'background-color': colour('paper'),
    'box-shadow': 'rgba(20, 32, 43, 0.28) 0px 1px 4px 0px',
    'font-size': size('secondary', 'fontSize'),
    'font-weight': size('secondary', 'fontWeight'),
    'line-height': size('secondary', 'lineHeight'),
    'border-radius': '20px',
  });
  const [line, notice] = [await sunshine.information.boundingBox(), await sunshine.notice.boundingBox()];
  if (!line || !notice || !pauseBefore) throw new Error('Something is not on the screen');
  expect([notice.x, notice.y - line.y - line.height]).toEqual([line.x, 8]);
  // It leaves the right edge to the round buttons.
  expect(notice.x + notice.width).toBeLessThanOrEqual(390 - 12 - 60);
  await sunshine.goOnline();
  await expect(sunshine.notice).toHaveCount(0);
  expect(await sunshine.pause.boundingBox()).toEqual(pauseBefore);
});

test('E01-REQ-25: tiles and height that failed are there again within 5 s of the network’s return', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.goOffline();
  await expect(sunshine.notice).toHaveText(OFFLINE);
  // A view without any tile that is there.
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await expect(sunshine.altitude).toHaveText('Altitude unknown');
  await sunshine.tilesArrive();
  expect(await sunshine.colourAt(180, 330)).toEqual(FOG);
  // The repeats become rare: after 1, 2 and 4 s the next one is due 8 s later.
  await sunshine.page.waitForTimeout(7500);

  const [before, heightsBefore] = [sunshine.maps.requests.length, sunshine.elevation.requests.length];
  await sunshine.goOnline();
  await expect(sunshine.altitude).toHaveText(/\d+ m$/, { timeout: 5000 });
  await expect.poll(() => sunshine.colourAt(180, 330), { timeout: 5000 }).not.toEqual(FOG);
  await sunshine.tilesArrive();
  await sunshine.page.waitForTimeout(3000);
  expect(sunshine.elevation.requests.length).toBe(heightsBefore + 1);
  // Each tile on the screen was asked for once more, and no other one.
  const asked = sunshine.maps.requests.slice(before).map(({ x, y }) => `${x}/${y}`);
  expect(new Set(asked).size).toBe(asked.length);
  expect(asked.length).toBeGreaterThan(5);
  expect(asked.length).toBeLessThanOrEqual(15);
});

test('E01-REQ-25: requests that hang without network are sent again as soon as it returns', async ({ sunshine }) => {
  await sunshine.openMap();
  sunshine.maps.answer = () => ({ hang: true });
  sunshine.elevation.answer = () => ({ hang: true });
  const before = sunshine.maps.requests.length;
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.rest();
  expect(sunshine.maps.requests.length).toBeGreaterThan(before);
  // The requests are under way already, because an offline Firefox refuses new ones at once.
  await sunshine.page.context().setOffline(true);
  await expect(sunshine.notice).toHaveText(OFFLINE);
  await sunshine.goOnline();
  await expect(sunshine.altitude).toHaveText(/\d+ m$/, { timeout: 2000 });
  await expect.poll(() => sunshine.colourAt(180, 330), { timeout: 2000 }).not.toEqual(FOG);
  await sunshine.tilesArrive();
  // Nothing hangs on, and nothing was asked for three times.
  const asked = sunshine.maps.requests.slice(before).map(({ z, x, y }) => `${z}/${x}/${y}`);
  for (const tile of asked) expect(asked.filter((one) => one === tile).length).toBeLessThanOrEqual(2);
});

test('E01-REQ-25: a tile that failed and left the screen is asked for as soon as it is back on it', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.goOffline();
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.page.waitForTimeout(7500);
  expect(await sunshine.colourAt(180, 330)).toEqual(FOG);
  // Back to the first view. The network returns while the failed tiles are off the screen.
  await sunshine.fingers([(t) => [195, 800 - 700 * t]]);
  await sunshine.fingers([(t) => [195, 800 - 700 * t]]);
  const before = sunshine.maps.requests.length;
  await sunshine.goOnline();
  await sunshine.page.waitForTimeout(500);
  expect(sunshine.maps.requests.length).toBe(before);
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await sunshine.fingers([(t) => [195, 100 + 700 * t]]);
  await expect.poll(() => sunshine.colourAt(180, 330), { timeout: 2000 }).not.toEqual(FOG);
});

test.describe('E01-REQ-27', () => {
  test.use({ deviceScaleFactor: 0.25 });

  test('the website says when its own limits slow it down, and offline wins', async ({ sunshine }) => {
    test.setTimeout(90_000);
    // A window with more tiles than 10 s allow. With so few pixels even a slow computer asks for them in time.
    await sunshine.page.setViewportSize({ width: 3400, height: 3400 });
    await sunshine.open();
    await expect(sunshine.notice).toHaveText(SLOWED, { timeout: 8000 });
    expect(sunshine.maps.requests.length).toBe(150);
    await sunshine.page.context().setOffline(true);
    await expect(sunshine.notice).toHaveText(OFFLINE);
    await sunshine.page.context().setOffline(false);
    await expect(sunshine.notice).toHaveText(SLOWED);
    // It goes with the last tile that had to wait.
    await expect(sunshine.notice).toHaveCount(0, { timeout: 30_000 });
    await sunshine.tilesArrive();
    expect(sunshine.maps.requests.length).toBeGreaterThan(170);
    const starts = sunshine.maps.requests.map(({ start }) => start);
    expect((starts[150] as number) - (starts[0] as number)).toBeGreaterThanOrEqual(9500);
    expect(await sunshine.colourAt(1690, 1380)).toEqual(tileColour(11, 1070, 721));
  });
});
