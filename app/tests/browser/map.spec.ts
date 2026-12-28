import { tileColour } from '../tile-picture.ts';
import { expect, test } from './test.ts';

/** From DESIGN.md: the window, and the crosshair's distance from its top. */
const WINDOWS = [
  { width: 390, height: 844, crosshair: 346.04 },
  { width: 844, height: 390, crosshair: 112 },
  { width: 1280, height: 800, crosshair: 320 },
  { width: 820, height: 1180, crosshair: 483.8 },
  { width: 390, height: 420, crosshair: 112 },
];

for (const { width, height, crosshair } of WINDOWS) {
  test.describe(`in a window of ${width} × ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('E01-REQ-01, E01-REQ-04: the map fills the window, the Alps overview is under the crosshair', async ({ sunshine }) => {
      await sunshine.openMap();
      const box = await sunshine.page.locator('.crosshair').boundingBox();
      expect((box?.x ?? 0) + 12).toBeCloseTo(width / 2, 0);
      expect((box?.y ?? 0) + 12).toBeCloseTo(crosshair, 0);

      expect(new Set(sunshine.maps.requests.map(({ z }) => z))).toEqual(new Set([11]));
      // 46.8182° N, 8.2275° E is at x 1070.8053, y 721.8492 in the tiles of zoom 11 of 256 pt.
      const tileAt = (x: number, y: number) =>
        [Math.floor(1070.8053 + (x - width / 2) / 256), Math.floor(721.8492 + (y - crosshair) / 256)] as const;
      await sunshine.withoutPanel();
      for (const [x, y] of [
        // At the upper left of the crosshair, where the line to the sun never goes.
        [width / 2 - 16, crosshair - 16],
        [2, height - 2],
        [width - 2, 2],
        [width - 2, height - 2],
      ] as const) {
        expect(await sunshine.colourAt(x, y)).toEqual(tileColour(11, ...tileAt(x, y)));
      }
    });
  });
}

test('E01-REQ-01: the zoom stops at 5 and 17', async ({ sunshine }) => {
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.openMap();
  await sunshine.map.focus();
  for (let i = 0; i < 7; i++) await sunshine.page.keyboard.press('-');
  expect(await sunshine.zoom()).toBeCloseTo(5, 1);
  // So many tiles in so little time can reach the limit of 150 in 10 s.
  await expect.poll(() => sunshine.maps.requests.some(({ z }) => z === 6), { timeout: 15_000 }).toBe(true);
  for (let i = 0; i < 14; i++) await sunshine.page.keyboard.press('+');
  expect(await sunshine.zoom()).toBeCloseTo(17, 1);
  await expect.poll(() => sunshine.maps.requests.some(({ z }) => z === 17), { timeout: 15_000 }).toBe(true);
  expect(sunshine.maps.requests.every(({ z }) => z >= 6 && z <= 17)).toBe(true);
});

test('E01-REQ-01: the latitude stops at 85.0511°, and nothing is asked beyond it', async ({ sunshine }) => {
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.openMap();
  await sunshine.map.focus();
  for (let i = 0; i < 5; i++) await sunshine.page.keyboard.press('-');
  for (let i = 0; i < 40; i++) await sunshine.page.keyboard.press('ArrowUp');
  await expect(sunshine.coordinates).toHaveText('85.0511° N, 8.2275° E');
  await sunshine.tilesArrive();
  expect(sunshine.maps.requests.every(({ x, y, z }) => y >= 0 && x >= 0 && y < 2 ** z && x < 2 ** z)).toBe(true);
  // Beyond the edge of the world there is Fog.
  expect(await sunshine.colourAt(195, 200)).toEqual([0xe1, 0xe6, 0xeb]);
});

for (const [zoom, tiles] of [[9.4, 10], [9.5, 11], [16.2, 17]] as const) {
  test(`E01-REQ-01, EARTH-4: map zoom ${zoom} shows tiles of zoom ${tiles}`, async ({ sunshine }) => {
    await sunshine.openMap();
    await sunshine.page.mouse.move(195, 346);
    await sunshine.page.keyboard.down('Control');
    // With Ctrl, 70 pt of the wheel are one level.
    let left = (10 - zoom) * 70;
    while (Math.abs(left) > 1e-9) {
      const step = Math.max(-35, Math.min(35, left));
      await sunshine.page.mouse.wheel(0, step);
      await sunshine.frames(2);
      left -= step;
    }
    await sunshine.page.keyboard.up('Control');
    await sunshine.rest();
    sunshine.maps.requests.length = 0;
    expect(await sunshine.zoom()).toBeCloseTo(zoom, 1);
    await sunshine.tilesArrive();
    expect(new Set(sunshine.maps.requests.map(({ z }) => z))).toEqual(new Set([tiles]));
  });
}

test('E01-REQ-07: a tile that is not available is Fog, the others stay', async ({ sunshine }) => {
  // The crosshair is in the tile 11/1070/721.
  sunshine.maps.answer = (_z, x, y) => (x === 1070 && y === 721 ? { status: 404 } : x === 1070 && y === 722 ? { status: 500 } : {});
  // In the morning the line to the sun goes to the right, away from the places below.
  await sunshine.page.clock.setFixedTime(new Date('2026-06-21T06:00:00Z'));
  await sunshine.openMap();
  const fog = [0xe1, 0xe6, 0xeb];
  expect(await sunshine.colourAt(180, 330)).toEqual(fog);
  expect(await sunshine.colourAt(180, 420)).toEqual(fog);
  expect(await sunshine.colourAt(320, 380)).toEqual(tileColour(11, 1071, 721));
  expect(await sunshine.colourAt(180, 100)).toEqual(tileColour(11, 1070, 720));
});

test('E01-REQ-08: a new window size keeps the location and the zoom', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [200 - 90 * t, 400 + 60 * t]]);
  const before = await sunshine.coordinates.innerText();
  const zoom = await sunshine.zoom();
  for (const size of [{ width: 844, height: 390 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await sunshine.page.setViewportSize(size);
    await sunshine.frames(3);
    await expect(sunshine.coordinates).toHaveText(before);
    expect(await sunshine.zoom()).toBeCloseTo(zoom, 1);
  }
});
