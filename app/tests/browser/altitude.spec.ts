import { readFileSync } from 'node:fs';
import { parse } from 'smol-toml';
import { heightOfTile, heightTile } from '../height-tile.ts';
import type { Answer } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';

/** The tile of the first view, which is not pinned. */
const FIRST_TILE = heightOfTile(2141, 1443);

for (const [name, ref, from, to] of [
  ['Jungfrau', 'ref-31', 4148, 4159],
  ['Eiger', 'ref-32', 3957, 3968],
  ['Finsteraarhorn', 'ref-33', 4263, 4274],
] as const) {
  test(`E01-REQ-16: the height of the ${name}`, async ({ sunshine }) => {
    const { description, input } = parse(readFileSync(new URL(`../../../spec/cases/${ref}/case.toml`, import.meta.url), 'utf8')) as {
      description: string;
      input: { lat: number; lon: number };
    };
    expect(description).toContain(name);
    await sunshine.openMap();
    await sunshine.goTo(input.lat, input.lon);
    await expect(sunshine.coordinates).toHaveText(`${input.lat.toFixed(4)}° N, ${input.lon.toFixed(4)}° E`);
    await expect(sunshine.altitude).toHaveText(/^Altitude \d+ m$/);
    const height = Number(/\d+/.exec(await sunshine.altitude.innerText())?.[0]);
    expect(height).toBeGreaterThanOrEqual(from);
    expect(height).toBeLessThanOrEqual(to);
  });
}

test('E01-REQ-16, E08-REQ-05: the height and the slope change in the same frame as the coordinates', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.goTo(46.55886, 7.96);
  await expect(sunshine.altitude).toHaveText(/ m$/);
  // At zoom 17 a pixel of the elevation data is 32 pt wide.
  const read = (steps: number, restMs: number, back: boolean) =>
    sunshine.map.evaluate(
      async (map, [count, rest, reverse]) => {
        const send = (type: string, clientX: number) =>
          map.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX, clientY: 346, bubbles: true }));
        const seen: Record<string, string> = {};
        const xs = Array.from({ length: count + 1 }, (_, i) => 195 + 24 * (reverse ? i - count : -i));
        send('pointerdown', xs[0] as number);
        for (const x of xs) {
          send('pointermove', x);
          await new Promise(requestAnimationFrame);
          if (rest) await new Promise((resolve) => setTimeout(resolve, rest));
          const [coordinates, altitude, slope] = ['.coordinates', '.altitude', '.slope'].map((name) => document.querySelector(name)?.textContent);
          seen[coordinates as string] = `${altitude}, ${slope}`;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
        send('pointerup', xs.at(-1) as number);
        return seen;
      },
      [steps, restMs, back] as const,
    );
  const moving = await read(20, 0, false);
  expect(new Set(Object.values(moving)).size).toBeGreaterThan(10);
  expect(new Set(Object.values(moving).map((one) => one.split(', ')[1])).size).toBeGreaterThan(2);
  const resting = await read(20, 120, true);
  // The way back passes the same places; at its ends it starts and stops on the last one.
  const places = Object.keys(moving).filter((place) => place in resting);
  expect(places.length).toBeGreaterThan(15);
  for (const place of places) expect(moving[place], place).toBe(resting[place]);
});

test('E01-REQ-17: `…` until the height of the new place is there, never the height of the old one', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText(`Altitude ${FIRST_TILE} m`);
  sunshine.elevation.answer = () => ({ delay: 4000 });
  // At zoom 10, a tile of the elevation data is 128 pt wide.
  await sunshine.page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const label = document.querySelector('.altitude') as HTMLElement;
    new MutationObserver(() => seen.push(label.textContent as string)).observe(label, { characterData: true, childList: true, subtree: true });
  });
  await sunshine.fingers([(t) => [300 - 128 * t, 400]]);
  await expect(sunshine.altitude).toHaveText('Altitude …');
  await sunshine.page.waitForTimeout(1500);
  await expect(sunshine.altitude).toHaveText('Altitude …');
  await expect(sunshine.altitude).toHaveText(`Altitude ${heightOfTile(2142, 1443)} m`);
  expect(await sunshine.page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
    'Altitude …',
    `Altitude ${heightOfTile(2142, 1443)} m`,
  ]);
});

const FAILURES: Record<string, Answer> = {
  'a 500': { status: 500 },
  'a 403': { status: 403 },
  'a server that hangs up': { hangUp: true },
  'a tile that is no picture': { body: Buffer.from('This is no picture.') },
  'a tile that is cut off': { body: heightTile(1000).subarray(0, 24) },
  'a tile of 256 px': { body: heightTile(1000, 256) },
  'a height of 20 000 m': { body: heightTile(20_000) },
};
for (const [name, answer] of Object.entries(FAILURES)) {
  test(`E01-REQ-18: ${name} makes the height unknown`, async ({ sunshine }) => {
    sunshine.elevation.answer = () => answer;
    await sunshine.openMap();
    await expect(sunshine.altitude).toHaveText('Altitude unknown');
  });
}

test('E01-REQ-18, NETW-8: a failed tile is asked for again only after a rest at another place', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText('Altitude unknown');
  await sunshine.page.waitForTimeout(10_000);
  expect(sunshine.elevation.requests.length).toBe(1);
  sunshine.elevation.answer = () => ({});
  await sunshine.fingers([(t) => [300 - 20 * t, 400]]);
  await expect(sunshine.altitude).toHaveText(`Altitude ${FIRST_TILE} m`);
  expect(sunshine.elevation.requests.map(({ x, y }) => [x, y])).toEqual([[2141, 1443], [2141, 1443]]);
});

test('NETW-8: the horizon asks for no tile again that failed for the height', async ({ sunshine }) => {
  // On a slow phone the horizon starts after the height has failed.
  await sunshine.page.route('**/horizon-worker-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText('Altitude unknown');
  const asked = () => sunshine.elevation.requests.map(({ z, x, y }) => `${z}/${x}/${y}`);
  expect(asked()).toEqual(['12/2141/1443']);
  await expect(sunshine.panel).toContainText('The height data for this place is missing.');
  expect(asked().length).toBeGreaterThan(1);
  expect(asked().filter((key, i, all) => all.indexOf(key) !== i)).toEqual([]);
});

test('E01-REQ-18, NETW-6: a server that never answers makes the height unknown after 20 s', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.openMap();
  await expect.poll(() => sunshine.elevation.requests.length).toBe(1);
  const asked = sunshine.elevation.requests[0]?.start as number;
  await sunshine.page.waitForTimeout(asked + 18_500 - Date.now());
  await expect(sunshine.altitude).toHaveText('Altitude …');
  await expect(sunshine.altitude).toHaveText('Altitude unknown', { timeout: 4000 });
});

test('E01-REQ-19, E08-REQ-04: a tile that is not published is the open sea, and level', async ({ sunshine }) => {
  sunshine.elevation.answer = () => ({ status: 404 });
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText('Altitude 0 m');
  await expect(sunshine.slope).toHaveText('Slope 0°');
});

test('E01-REQ-20: four tiles where four tiles meet', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText(/ m$/);
  await sunshine.page.waitForTimeout(200);
  const before = sunshine.elevation.requests.length;
  await sunshine.goTo(46.55886, 7.91016);
  await expect(sunshine.altitude).toHaveText(/^Altitude 113[123] m$/);
  const places = sunshine.elevation.requests.slice(before).map(({ z, x, y }) => `${z}/${x}/${y}`);
  expect(places.sort().filter((place) => /213[78]\/144[78]/.test(place))).toEqual([
    '12/2137/1447', '12/2137/1448', '12/2138/1447', '12/2138/1448',
  ]);
});

test('E01-REQ-12: 30 s of quick panning ask only for the tiles that the crosshair stays in', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.openMap();
  sunshine.elevation.answer = () => ({ delay: 250 });
  await sunshine.map.focus();
  // At zoom 12, a tile of the elevation data is 512 pt wide.
  for (let i = 0; i < 2; i++) await sunshine.page.keyboard.press('+');
  const end = Date.now() + 30_000;
  for (let i = 0; Date.now() < end; i++) {
    await sunshine.page.keyboard.press(i % 8 < 5 ? 'ArrowRight' : 'ArrowDown');
    await sunshine.page.waitForTimeout(80);
  }
  const { requests } = sunshine.elevation;
  const now = Date.now();
  const together = requests.map(({ start }) => requests.filter((r) => r.start <= start && (r.end ?? now) > start).length);
  expect(Math.max(...together)).toBeLessThanOrEqual(5);
  const in10s = requests.map(({ start }) => requests.filter((r) => r.start >= start && r.start < start + 9_900).length);
  expect(Math.max(...in10s)).toBeLessThanOrEqual(400);
  // A slow browser on a slow computer gets through fewer.
  expect(requests.length).toBeGreaterThan(10);
  // The way leads ever further to the south-east, so that every tile is needed once.
  const places = requests.map(({ x, y }) => `${x}/${y}`);
  expect(places.filter((place, i) => places.indexOf(place) !== i)).toEqual([]);
});

test('E01-REQ-12: a tile that the crosshair has left is dropped', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.openMap();
  await expect.poll(() => sunshine.elevation.requests.length).toBe(1);
  expect(sunshine.elevation.requests[0]?.end).toBeUndefined();
  await sunshine.fingers([(t) => [300 - 128 * t, 400]]);
  await expect.poll(() => sunshine.elevation.requests[0]?.end).toBeDefined();
  await expect.poll(() => sunshine.elevation.requests.length).toBe(2);
});

test('E01-REQ-26, NETW-9: a pause of the elevation server holds back its tiles alone', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  let asked = 0;
  sunshine.elevation.answer = () => {
    if (asked) return {};
    asked = Date.now();
    return { status: 503, headers: { 'Retry-After': '5', 'Access-Control-Expose-Headers': 'Retry-After' } };
  };
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText('Altitude unknown');
  const maps = sunshine.maps.requests.length;
  await sunshine.fingers([(t) => [380 - 370 * t, 400]]);
  // A wait for the server's pause is no failure.
  await expect(sunshine.altitude).toHaveText('Altitude …');
  await expect.poll(() => sunshine.maps.requests.length).toBeGreaterThan(maps);
  expect(Date.now()).toBeLessThan(asked + 4500);
  await expect(sunshine.altitude).toHaveText(/ m$/, { timeout: 8000 });
  expect(sunshine.elevation.requests.length).toBe(2);
  expect(sunshine.elevation.requests[1]?.start).toBeGreaterThan(asked + 4900);
});

test('E01-REQ-16, INV-3: the map goes on without a pause while tiles are read', ALONE, async ({ sunshine }) => {
  await sunshine.remember({ settings: { timings: true, tiles: true } });
  // The requests don't say how many tiles are read: the horizon may have asked for them before.
  await sunshine.page.addInitScript(() => {
    const { postMessage } = Worker.prototype;
    const page = window as unknown as { tilesRead: number };
    page.tilesRead = 0;
    Worker.prototype.postMessage = function (message: unknown, transfer: never) {
      if (Object.keys(message as object).join() === 'id,data') page.tilesRead++;
      postMessage.call(this, message, transfer);
    };
  });
  const tilesRead = () => sunshine.page.evaluate(() => (window as unknown as { tilesRead: number }).tilesRead);
  await sunshine.openMap();
  // From tile to tile over the pinned ones, which take longest to read: 128 pt each at zoom 10.
  await sunshine.fingers([(t) => [195 + 260 * t, 346 - 440 * t]]);
  await expect(sunshine.altitude).toHaveText(/ m$/);
  const pause = await sunshine.quietestPause(async () => {
    const before = await tilesRead();
    await sunshine.fingers([(t) => [195 + 380 * t, 346]], 120);
    await sunshine.fingers([(t) => [195 - 380 * t, 346 - 128 * t]], 120);
    await expect(sunshine.altitude).toHaveText(/ m$/);
    expect((await tilesRead()) - before).toBeGreaterThanOrEqual(4);
  });
  expect(pause).toBeLessThanOrEqual(100);
});

for (const [what, file] of [['decoder', '**/webp_dec-*.wasm'], ['worker', '**/heights-worker-*.js']] as const) {
  test(`E01-REQ-18, AD-9: without its ${what} the height is unknown, and it comes back`, async ({ sunshine }) => {
    await sunshine.page.route(file, (route) => route.abort());
    await sunshine.openMap();
    await expect(sunshine.altitude).toHaveText('Altitude unknown');
    await sunshine.page.unroute(file);
    await sunshine.fingers([(t) => [300 - 130 * t, 600]]);
    await expect(sunshine.altitude).toHaveText(/^Altitude \d+ m$/);
  });
}
