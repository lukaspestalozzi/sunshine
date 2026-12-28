import { readdirSync, readFileSync } from 'node:fs';
import { INTERLAKEN, LAUTERBRUNNEN, type MapPage } from './map-page.ts';
import { OverlayPage } from './overlay.ts';
import { ALONE, expect, test } from './test.ts';

test.use({ timezoneId: 'Europe/Zurich' });

/** BUDGET-1 */
const REFERENCE = { width: 400, height: 850 };

const PINNED = new URL('../../../spec/testdata/mapterhorn/', import.meta.url);
const pinned = new Map([11, 12, 13, 14].map((z) => [z, tilesOf(z)]));
function tilesOf(z: number): string[] {
  return readdirSync(new URL(`${z}/`, PINNED)).flatMap((x) => readdirSync(new URL(`${z}/${x}/`, PINNED)).map((tile) => `${z}/${x}/${tile}`));
}

/** Zoom 11 reaches beyond the pinned tiles. A pinned one of the same zoom takes the place of each that is missing, so that it costs as much to read. */
function onlyRealTerrain({ elevation }: MapPage): void {
  elevation.answer = (z, x, y) => {
    const all = pinned.get(z);
    if (!all || all.includes(`${z}/${x}/${y}.webp`)) return {};
    return { body: readFileSync(new URL(all[(7 * x + 13 * y) % all.length] as string, PINNED)) };
  };
}

/** How long the overlay of one time took at first and then three times with its tiles in memory. */
async function measure(sunshine: MapPage, place: { lat: number; lon: number }, zoom: number, shadeResolution = 'Normal') {
  await sunshine.page.setViewportSize(REFERENCE);
  onlyRealTerrain(sunshine);
  const overlay = await OverlayPage.of(sunshine);
  await sunshine.openAt('2025-12-21T11:00:00Z', { ...place, zoom, settings: { overlay: true, timings: true, shadeResolution } });
  await overlay.isThere();
  const took = async () => Number.parseInt(await sunshine.debugValue('Overlay (tiles)'), 10);
  const fromStorage = await took();
  const fromMemory: number[] = [];
  for (let i = 0; i < 3; i++) {
    // Another zoom has another grid, so that no cell is used again.
    await sunshine.fingers([(t) => [150 - 2 * t, 300], (t) => [250 + 2 * t, 300]], 3);
    await sunshine.rest();
    await overlay.isThere();
    fromMemory.push(await took());
  }
  expect((await overlay.jobs()).filter(({ done }) => done).every(({ reused }) => reused === 0)).toBe(true);
  return { fromStorage, fromMemory: fromMemory.toSorted((a, b) => a - b)[1] };
}

for (const [name, place] of Object.entries({ Interlaken: INTERLAKEN, Lauterbrunnen: LAUTERBRUNNEN })) {
  for (const zoom of [12, 11]) {
    test(`E04-REQ-18, BUDGET-4: the overlay of one time in ${name} at zoom ${zoom}`, ALONE, async ({ sunshine }) => {
      const { fromStorage, fromMemory } = await measure(sunshine, place, zoom);
      expect(fromStorage).toBeLessThanOrEqual(3000);
      expect(fromMemory).toBeLessThanOrEqual(500);
    });
  }
}

for (const [resolution, most] of [['Fast', 250], ['Detailed', 1000]] as const) {
  test(`E04-REQ-35, BUDGET-4: the overlay of one time with ${resolution}`, ALONE, async ({ sunshine }) => {
    expect((await measure(sunshine, INTERLAKEN, 12, resolution)).fromMemory).toBeLessThanOrEqual(most);
  });
}

for (const what of ['the map moves', 'the map zooms', 'the sun is dragged'] as const) {
  test(`E04-REQ-20, BUDGET-3: no pause of more than 100 ms while the overlay and the day are computed and ${what}`, ALONE, async ({ sunshine }) => {
    const overlay = await OverlayPage.of(sunshine);
    await sunshine.openAt('2025-12-21T11:00:00Z', { zoom: 12, settings: { overlay: true, timings: true } });
    await overlay.isThere();
    const jobsBefore = (await overlay.jobs()).length;
    const { mouse } = sunshine.page;
    const pause = await sunshine.quietestPause(async (round) => {
      const aside = round % 2 ? -1 : 1;
      if (what === 'the sun is dragged') {
        // A new area, whose overlay begins 100 ms after the move.
        await sunshine.fingers([(t) => [200 + 120 * aside * t, 250]], 5);
        const { x, y } = await sunshine.page.locator('.grip').evaluate((grip) => grip.getBoundingClientRect().toJSON());
        await mouse.move(x + 24, y + 24);
        await mouse.down();
        for (let i = 0; i < 90; i++) {
          await mouse.move(100 + ((i * 7) % 200), y + 24);
          // A browser tells a page of one move in each frame. The tests' mouse is faster.
          await sunshine.frames(1);
        }
        await mouse.up();
        return;
      }
      for (let i = 0; i < 3; i++) {
        const go = what === 'the map moves' ? [(t: number) => [200 + 120 * aside * t, 250] as [number, number]] : [
          (t: number) => [150 - 20 * aside * t, 250] as [number, number],
          (t: number) => [250 + 20 * aside * t, 250] as [number, number],
        ];
        await sunshine.fingers(go, 20);
        // The overlay is computed, and some steps of its day.
        await sunshine.rest();
      }
    });
    expect((await overlay.jobs()).length).toBeGreaterThan(jobsBefore + 12);
    expect(pause).toBeLessThanOrEqual(100);
  });
}
