import type { MapPage } from './map-page.ts';
import { expect, test } from './test.ts';
import { boxOf } from './windows.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const NOON = '2025-12-21T12:00:00+01:00';
/** Above Lauterbrunnen, on pinned tiles: 1530 m, 36.4° steep towards 113.7° (`slope.test.ts`). */
const SLOPE = { lat: 46.6142, lon: 7.88, zoom: 13 };
/** In tile 12/2137/1445, a pixel beside the one in the east. */
const AT_THE_EDGE = { lat: 46.6863, lon: 7.91, zoom: 13 };

const detail = (sunshine: MapPage, name: string) =>
  sunshine.page.locator('#details dl > div', { has: sunshine.page.getByText(name, { exact: true }) }).locator('dd');

test('E08-REQ-01, E08-REQ-08, E08-REQ-12, E08-REQ-13: the slope beside the altitude, and the sun on it', async ({ sunshine }) => {
  await sunshine.openAt(NOON, { ...SLOPE, settings: { detailsOpen: true } });
  await expect(sunshine.altitude).toHaveText('Altitude 1530 m');
  await expect(sunshine.slope).toHaveText('Slope 36° SE');
  const [altitude, slope] = [await sunshine.altitude.boundingBox(), await sunshine.slope.boundingBox()];
  expect(slope?.y).toBe(altitude?.y);
  expect(slope?.x).toBeGreaterThan((altitude?.x ?? 0) + (altitude?.width ?? 0));
  const names = await sunshine.page.locator('#details dt').allTextContents();
  expect(names.slice(0, 3)).toEqual(['Slope', 'Sun on slope', 'Sun in total']);
  await expect(detail(sunshine, 'Slope')).toHaveText('36° SE');
  await expect(sunshine.headline).toHaveText(/^In the sun/);
  // asin(sin 19.8° · cos 36.4° + cos 19.8° · sin 36.4° · cos(173.4° − 113.7°)) is 33.7°.
  await expect(detail(sunshine, 'Sun on slope')).toHaveText('34°');
  // In the morning it stands at 12.6° and 145.9°, more in front of the slope: 41.7°.
  await sunshine.page.clock.setFixedTime(new Date('2025-12-21T10:00:00+01:00'));
  await sunshine.now.click();
  await expect(sunshine.headline).toHaveText(/^In the sun/);
  await expect(detail(sunshine, 'Sun on slope')).toHaveText('42°');
  await sunshine.page.clock.setFixedTime(new Date('2025-12-21T20:00:00+01:00'));
  await sunshine.now.click();
  await expect(detail(sunshine, 'Sun on slope')).toHaveText('none');
});

test('E08-REQ-06, E08-REQ-07, INV-1: beside the edge of a tile the altitude is there before the slope', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  sunshine.elevation.answer = (_, x) => (x === 2137 ? { delay: 2000 } : { delay: 5000, status: 500 });
  await sunshine.remember({ view: AT_THE_EDGE });
  await sunshine.open();
  // One `…` is enough for the eye, and a screen reader hears both.
  await expect(sunshine.altitude).toHaveText('Altitude …');
  await expect(sunshine.slope).toHaveText('Slope …');
  expect((await sunshine.slope.boundingBox())?.width).toBe(1);
  await expect(sunshine.altitude).toHaveText(/ m$/);
  await expect(sunshine.slope).toHaveText('Slope …');
  expect((await sunshine.slope.boundingBox())?.width).toBeGreaterThan(5);
  await expect(sunshine.slope).toHaveText('Slope unknown');
  await expect(sunshine.altitude).toHaveText(/ m$/);
  expect(sunshine.elevation.requests.map(({ z, x, y }) => `${z}/${x}/${y}`).sort()).toEqual(['12/2137/1445', '12/2138/1445']);
});

test('E08-REQ-07, E08-REQ-10: without heights, slope and sun on it are unknown, and at night there is no sun', async ({ sunshine }) => {
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.openAt(NOON, { ...SLOPE, settings: { detailsOpen: true } });
  await expect(sunshine.slope).toHaveText('Slope unknown');
  await expect(detail(sunshine, 'Slope')).toHaveText('unknown');
  await expect(detail(sunshine, 'Sun on slope')).toHaveText('unknown');
  await sunshine.page.clock.setFixedTime(new Date('2025-12-21T20:00:00+01:00'));
  await sunshine.now.click();
  await expect(detail(sunshine, 'Sun on slope')).toHaveText('none');
});

test('E08-REQ-10: `…` until the horizon is known', async ({ sunshine }) => {
  sunshine.elevation.answer = (z) => (z === 12 ? {} : { hang: true });
  await sunshine.page.clock.setFixedTime(new Date(NOON));
  await sunshine.remember({ settings: { detailsOpen: true }, view: SLOPE });
  await sunshine.open();
  await expect(detail(sunshine, 'Slope')).toHaveText('36° SE');
  await expect(detail(sunshine, 'Sun on slope')).toHaveText('…');
});

for (const [width, height, percent] of [[390, 844, 200], [360, 640, 160], [375, 553, 150], [320, 693, 200], [667, 375, 275]] as const) {
  for (const isOnline of [true, false]) {
    test(`E08-REQ-14: at ${width} × ${height} and ${percent} %, ${isOnline ? 'online' : 'offline'}, the panel stays where it is, whatever the slope`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      await sunshine.openAt(NOON, { ...SLOPE, settings: { detailsOpen: true } });
      await sunshine.page.evaluate((size) => document.documentElement.style.setProperty('font-size', size), `${percent}%`);
      if (!isOnline) await sunshine.goOffline();
      await expect(sunshine.notice).toHaveCount(isOnline ? 0 : 1);
      const places = new Set<string>();
      for (const text of ['…', '5° E', '45° NW', 'unknown']) {
        await sunshine.slope.evaluate((slope, text) => {
          (slope.lastChild as Text).nodeValue = text;
        }, text);
        await sunshine.frames(3);
        const [label, body] = [await boxOf(sunshine.label), await boxOf(sunshine.page.locator('.body'))];
        places.add([label.x, label.y, label.bottom, body.y].map(Math.round).join());
      }
      expect([...places]).toHaveLength(1);
    });
  }
}
