import { tileColour } from '../tile-picture.ts';
import { ALONE, expect, test } from './test.ts';

test('E01-REQ-10, INV-3: the map follows the finger while every request hangs', ALONE, async ({ sunshine }) => {
  sunshine.maps.answer = () => ({ hang: true });
  await sunshine.remember({ settings: { timings: true } });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  await sunshine.page.waitForTimeout(500);
  const pause = await sunshine.quietestPause(async (round) => {
    // Into the map by one level, and out of it again.
    const apart = (t: number) => (round % 2 ? 100 - 50 * t : 50 + 50 * t);
    await sunshine.fingers([(t) => [195 - apart(t), 346], (t) => [195 + apart(t), 346]], 30);
    await sunshine.fingers([(t) => [300 - 200 * t, 400]], 30);
    // 200 pt at zoom 11.
    if (round === 0) await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2962° E');
  });
  expect(pause).toBeLessThanOrEqual(100);
});

test('E01-REQ-12: 30 s of quick panning stay within the limits', async ({ sunshine }) => {
  sunshine.maps.answer = () => ({ delay: 400 });
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.openMap();
  await sunshine.map.focus();
  const end = Date.now() + 30_000;
  for (let i = 0; Date.now() < end; i++) {
    await sunshine.page.keyboard.press(i % 8 < 5 ? 'ArrowRight' : 'ArrowDown');
    await sunshine.page.waitForTimeout(60);
  }
  const { requests } = sunshine.maps;
  const now = Date.now();
  const together = requests.map(({ start }) => requests.filter((r) => r.start <= start && (r.end ?? now) > start).length);
  expect(Math.max(...together)).toBeLessThanOrEqual(20);
  // The test sees each request a little later than the page sends it.
  const in10s = requests.map(({ start }) => requests.filter((r) => r.start >= start && r.start < start + 9_900).length);
  expect(Math.max(...in10s)).toBeLessThanOrEqual(150);
  // A slow browser on a slow computer gets through fewer.
  expect(requests.length).toBeGreaterThan(200);
});

test('E01-REQ-12: a tile that left the view while it waited is never requested', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  sunshine.maps.answer = () => ({ delay: 1000 });
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
  await expect.poll(() => sunshine.maps.requests.length).toBe(20);
  // The window shows more than 20 tiles, so some wait. One level further out, none of them is needed.
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('-');
  await sunshine.tilesArrive();
  const later = sunshine.maps.requests.slice(20);
  expect(later.length).toBeGreaterThanOrEqual(15);
  expect(new Set(later.map(({ z }) => z))).toEqual(new Set([10]));
});

test('E01-REQ-13, E01-REQ-35: only the two servers of tiles are asked, and the page says who it is', async ({ sunshine, browserName }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [300 - 200 * t, 400]]);
  await sunshine.tilesArrive();
  expect(sunshine.others).toEqual([]);
  // What browsers send by themselves. Anything else would be a header of our own.
  const usual = /^(:.*|accept(-.*)?|cache-control|connection|host|origin|pragma|priority|referer|sec-.*|te|user-agent)$/i;
  expect(sunshine.elevation.requests.length).toBeGreaterThan(0);
  for (const { headers } of [...sunshine.maps.requests, ...sunshine.elevation.requests]) {
    expect(Object.keys(headers).filter((name) => !usual.test(name))).toEqual([]);
    expect(headers.referer, browserName).toBe('http://localhost:4173/');
  }
});

test('E01-REQ-35, AD-4: the page can ask no other server', async ({ sunshine }) => {
  await sunshine.openMap();
  const ask = (url: string) => fetch(url, { mode: 'no-cors' }).then(() => 'asked', () => 'refused');
  expect(await sunshine.page.evaluate(ask, 'https://example.org/')).toBe('refused');
  expect(sunshine.others).toEqual([]);
});

test('E01-REQ-26, NETW-8: a tile that fails is asked for again after 1 s and then ever later', async ({ sunshine }) => {
  sunshine.maps.answer = (_z, x, y) => (x === 1070 && y === 721 ? { status: 500 } : {});
  await sunshine.openMap();
  const failing = () => sunshine.maps.requests.filter(({ x, y }) => x === 1070 && y === 721);
  await expect.poll(() => failing().length, { timeout: 12_000 }).toBe(4);
  const starts = failing().map(({ start }) => start);
  const waits = starts.slice(1).map((start, i) => start - (starts[i] as number));
  expect(waits[0]).toBeGreaterThanOrEqual(1000);
  expect(waits[1]).toBeGreaterThan(waits[0] as number);
  expect(waits[2]).toBeGreaterThan(waits[1] as number);
  // The other tiles were asked for once.
  expect(sunshine.maps.requests.length - failing().length).toBe(new Set(sunshine.maps.requests.map(({ x, y }) => `${x}/${y}`)).size - 1);
  sunshine.maps.answer = () => ({});
  await expect.poll(() => failing().length, { timeout: 12_000 }).toBe(5);
  // From then on the tile is there, and nobody asks again.
  await sunshine.page.waitForTimeout(3000);
  expect(failing().length).toBe(5);
  expect(await sunshine.colourAt(180, 330)).toEqual(tileColour(11, 1070, 721));
});

test('E01-REQ-26, NETW-8: a tile that fails and then turns out not to be published is left alone', async ({ sunshine }) => {
  let asked = 0;
  sunshine.maps.answer = (_z, x, y) => (x === 1070 && y === 721 ? { status: asked++ ? 404 : 500 } : {});
  await sunshine.openMap();
  await expect.poll(() => asked).toBe(2);
  await sunshine.page.waitForTimeout(1500);
  expect(asked).toBe(2);
});

test('E01-REQ-12: a repeat is dropped, too, when its tile leaves the view', async ({ sunshine }) => {
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  sunshine.maps.answer = () => ({ status: 500 });
  await sunshine.open();
  await sunshine.tilesArrive();
  const first = sunshine.maps.requests.length;
  expect(first).toBeGreaterThan(20);
  sunshine.maps.answer = () => ({ delay: 1500 });
  await expect.poll(() => sunshine.maps.requests.length - first, { intervals: [50] }).toBe(20);
  // Some repeats still wait. In a single step the map moves so far that all these tiles leave the view.
  await sunshine.map.evaluate((map) => {
    for (let i = 0; i < 30; i++) map.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  });
  await sunshine.tilesArrive();
  const name = ({ z, x, y }: (typeof sunshine.maps.requests)[number]) => `${z}/${x}/${y}`;
  const left = new Set(sunshine.maps.requests.slice(0, first).map(name));
  const later = sunshine.maps.requests.slice(first + 20).map(name);
  expect(later.length).toBeGreaterThan(20);
  expect(later.filter((tile) => left.has(tile))).toEqual([]);
});

test('E01-REQ-26, NETW-9: nothing is sent during a pause that the server asks for', async ({ sunshine }) => {
  let asked = 0;
  sunshine.maps.answer = () => {
    if (asked) return {};
    asked = Date.now();
    return { status: 503, headers: { 'Retry-After': '5', 'Access-Control-Expose-Headers': 'Retry-After' } };
  };
  // Tiles that are already on their way when the pause begins don't count, so the window shows more than 20.
  await sunshine.page.setViewportSize({ width: 1280, height: 800 });
  await sunshine.open();
  await expect.poll(() => sunshine.maps.requests.length, { timeout: 12_000 }).toBeGreaterThan(20);
  const during = sunshine.maps.requests.filter(({ start }) => start > asked + 500 && start < asked + 4900);
  expect(during).toEqual([]);
  await sunshine.tilesArrive();
  // At the end the map is whole.
  expect(await sunshine.colourAt(1200, 700)).not.toEqual([0xe1, 0xe6, 0xeb]);
});

test('AD-3: the website keeps the contract of the port', async ({ sunshine }) => {
  const answer = (z: number, x: number) => (z !== 4 ? {} : x === 4 ? { status: 404 } : x === 5 ? { status: 500 } : { hang: true });
  sunshine.maps.answer = answer;
  sunshine.elevation.answer = answer;
  sunshine.answerSearch = (text) => (text === 'fails' ? { status: 500 } : { hang: text === 'never' });
  await sunshine.open('http://localhost:4174/');
  await expect(sunshine.page).toHaveTitle('done', { timeout: 20_000 });
  const results = JSON.parse(await sunshine.page.locator('body').innerText());
  expect(Object.keys(results).length).toBeGreaterThanOrEqual(7);
  for (const [check, result] of Object.entries(results)) expect(result, check).toBe('pass');
});
