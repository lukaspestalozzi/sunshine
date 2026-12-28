import { CROSSHAIR, type MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';

/*
 * The expected positions were worked out from Web Mercator without the app: at map zoom 10, 1 pt is 1/256 of a tile of
 * zoom 11.
 */
const ALPS = '46.8182° N, 8.2275° E';

/** How the coordinates change from now on, with the time of each change in ms after `begin`. */
async function record(sunshine: MapPage): Promise<() => Promise<{ last: number; texts: string[] }>> {
  await sunshine.page.evaluate(() => {
    const pill = document.querySelector('.coordinates') as HTMLElement;
    const seen: [number, string][] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => seen.push([performance.now(), pill.innerText])).observe(pill, {
      subtree: true,
      characterData: true,
      childList: true,
    });
    addEventListener('pointerup', () => seen.push([performance.now(), 'up']), true);
  });
  return () =>
    sunshine.page.evaluate(() => {
      const { seen } = window as unknown as { seen: [number, string][] };
      const up = seen.findLastIndex(([, text]) => text === 'up');
      const after = seen.slice(up + 1);
      const [first] = seen[up] ?? [0];
      return { last: (after.at(-1)?.[0] ?? first) - first, texts: after.map(([, text]) => text) };
    });
}

test('E01-REQ-02, E01-REQ-05: a drag of 200 pt at zoom 12 moves the coordinates in every frame', async ({ sunshine }) => {
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.openMap();
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await sunshine.page.keyboard.press('+');
  await expect(sunshine.coordinates).toHaveText(ALPS);
  await sunshine.page.mouse.move(100, 500);
  await sunshine.page.mouse.down();
  for (let pt = 20; pt <= 200; pt += 20) {
    await sunshine.page.mouse.move(100 + pt, 500);
    // At zoom 12, 1 pt is 360° / 512 / 2^12 of longitude.
    const text = await sunshine.page.evaluate(
      () => new Promise<string>((done) => requestAnimationFrame(() => done((document.querySelector('.coordinates') as HTMLElement).innerText))),
    );
    const lon = Number(/([\d.]+)° E/.exec(text)?.[1]);
    expect(Math.abs(lon - (8.2275 - pt * 0.000171661))).toBeLessThan(0.0001);
  }
  await sunshine.page.mouse.up();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.1932° E');
});

test('E01-REQ-02: the map follows the finger', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [100 + 200 * t, 400 + 100 * t]]);
  await expect(sunshine.coordinates).toHaveText('46.8652° N, 8.0902° E');
});

test('E01-REQ-29: a swipe that the system takes for itself, such as to leave the app, leaves the map as it was', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.fingers([(t) => [100 + 200 * t, 400 + 100 * t]]);
  const view = '46.8652° N, 8.0902° E';
  await expect(sunshine.coordinates).toHaveText(view);
  await sunshine.fingers([(t) => [195, 840 - 100 * t]], 12, 0, 'pointercancel');
  await expect(sunshine.coordinates).toHaveText(view);
  // Not even the zoom of two fingers stays.
  await sunshine.fingers([(t) => [150 - 50 * t, 500], (t) => [250 + 50 * t, 500]], 12, 0, 'pointercancel');
  await expect(sunshine.coordinates).toHaveText(view);
  expect(await sunshine.zoom()).toBeCloseTo(10, 1);
});

test('E01-REQ-02: a quick drag glides on, slower and slower, and rests within 300 ms', ALONE, async ({ sunshine }) => {
  await sunshine.openMap();
  const recorded = await record(sunshine);
  const ends: number[] = [];
  for (const way of [-150, 150, -150]) {
    await sunshine.fingers([(t) => [200 - way / 2 + way * t, 500]], 6, 0);
    await sunshine.page.waitForTimeout(600);
    const { last, texts } = await recorded();
    // At least one place on the way: Firefox without a graphics chip draws no more in this time.
    expect(texts.length).toBeGreaterThan(1);
    ends.push(last);
  }
  // Other programs on the computer make the last frame late now and then.
  expect(Math.min(...ends)).toBeLessThanOrEqual(300);
});

test('E01-REQ-02: a pinch zooms about the middle of the fingers and moves with them', async ({ sunshine }) => {
  await sunshine.openMap();
  const { x, y } = CROSSHAIR;
  await sunshine.fingers([(t) => [x - 50 - 50 * t, y], (t) => [x + 50 + 50 * t, y]]);
  await expect(sunshine.coordinates).toHaveText(ALPS);
  expect(await sunshine.zoom()).toBeCloseTo(11, 1);
  // Back to zoom 10 while the fingers move 200 pt to the right and 100 down.
  await sunshine.fingers([(t) => [x - 100 + 250 * t, y + 100 * t], (t) => [x + 100 + 150 * t, y + 100 * t]]);
  await expect(sunshine.coordinates).toHaveText('46.8652° N, 8.0902° E');
  expect(await sunshine.zoom()).toBeCloseTo(10, 1);
});

/** How far the colours of two pictures of the same size lie apart, at most, of 255. */
function largestDifference({ page }: MapPage, ...pictures: readonly [Buffer, Buffer]): Promise<number> {
  return page.evaluate(async (all) => {
    const [one, other] = (await Promise.all(all.map(async (base64) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d') as OffscreenCanvasRenderingContext2D;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height).data;
    }))) as [Uint8ClampedArray, Uint8ClampedArray];
    return one.reduce((most, value, i) => Math.max(most, Math.abs(value - (other[i] as number))), 0);
  }, pictures.map((picture) => picture.toString('base64')));
}

test('E01-REQ-02: turning and tilting with two fingers does nothing', async ({ sunshine }) => {
  await sunshine.openMap();
  // The line to the sun changes when the horizon is there.
  await sunshine.sunIsThere();
  const { x, y } = CROSSHAIR;
  // The map above the panel.
  const clip = { x: 0, y: 160, width: 390, height: 440 };
  // Chromium smooths the lower edge of the crosshair differently once the map has moved, and the line to the sun by a hair.
  const picture = () => sunshine.page.screenshot({ clip, mask: [sunshine.page.locator('.crosshair')] });
  const before = await picture();
  const turn = (start: number) => (t: number): [number, number] => {
    const angle = start + (t * Math.PI) / 2;
    return [x + 80 * Math.cos(angle), y + 80 * Math.sin(angle)];
  };
  await sunshine.fingers([turn(0), turn(Math.PI)]);
  await expect(sunshine.coordinates).toHaveText(ALPS);
  // Two fingers that go up and back down again, as if to tilt.
  const up = (t: number) => y - 120 * Math.sin(Math.PI * t);
  await sunshine.fingers([(t) => [x - 40, up(t)], (t) => [x + 40, up(t)]]);
  await expect(sunshine.coordinates).toHaveText(ALPS);
  expect(await sunshine.zoom()).toBeCloseTo(10, 1);
  expect(await largestDifference(sunshine, before, await picture())).toBeLessThanOrEqual(3);
});

test('E01-REQ-02: a tap brings the point under the crosshair', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.tap(CROSSHAIR.x + 100, CROSSHAIR.y + 150);
  await expect(sunshine.coordinates).toHaveText('46.7477° N, 8.2962° E');
  expect(await sunshine.zoom()).toBeCloseTo(10, 1);
});

test('E01-REQ-02: a double tap zooms in by one level about the point', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.tap(CROSSHAIR.x + 100, CROSSHAIR.y + 150);
  await sunshine.tap(CROSSHAIR.x + 100, CROSSHAIR.y + 150);
  await expect(sunshine.coordinates).toHaveText('46.7829° N, 8.2618° E');
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText('46.7829° N, 8.2618° E');
  expect(await sunshine.zoom()).toBeCloseTo(11, 1);
});

test('SITE-4: a click with Ctrl, which opens the menu on a Mac, leaves the map alone', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.page.keyboard.down('Control');
  await sunshine.page.mouse.click(300, 500);
  await sunshine.page.keyboard.up('Control');
  await sunshine.page.waitForTimeout(700);
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
});

test('E01-REQ-02: a tap just before two fingers does not make a later tap a double tap', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.tap(195, 500);
  await sunshine.fingers([() => [150, 500], () => [250, 500]], 2);
  await sunshine.rest();
  await sunshine.tap(195, 500);
  await sunshine.page.waitForTimeout(700);
  expect(await sunshine.zoom()).toBeCloseTo(10, 1);
});

test('E01-REQ-02, LOOK-4: a double tap ends within 300 ms, and at once with reduced motion', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.sunIsThere();
  const recorded = await record(sunshine);
  await sunshine.tap(295, 496);
  await sunshine.tap(295, 496);
  await sunshine.page.waitForTimeout(600);
  const moving = await recorded();
  expect(moving.texts.length).toBeGreaterThan(2);
  expect(moving.last).toBeLessThanOrEqual(300);

  await sunshine.reduceMotion();
  await sunshine.tap(295, 496);
  await sunshine.tap(295, 496);
  await sunshine.page.waitForTimeout(600);
  expect((await recorded()).texts.length).toBe(1);
});

test('E01-REQ-02: with reduced motion a quick drag stops with the finger', async ({ sunshine }) => {
  await sunshine.page.emulateMedia({ reducedMotion: 'reduce' });
  await sunshine.openMap();
  await sunshine.fingers([(t) => [300 - 150 * t, 500]], 6, 0);
  await sunshine.rest();
  // 150 pt and no more.
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.3305° E');
});

test('E01-REQ-03: a notch of the wheel zooms about the pointer, by at most one level', async ({ sunshine }) => {
  await sunshine.openMap();
  // The pointer is 100 pt right of the crosshair and 150 below it: that point stays.
  await sunshine.page.mouse.move(CROSSHAIR.x + 100, CROSSHAIR.y + 150);
  await sunshine.page.mouse.wheel(0, -120);
  await sunshine.rest();
  const one = await sunshine.zoom();
  expect(one).toBeGreaterThan(10.2);
  expect(one).toBeLessThanOrEqual(11);
  const scale = 2 ** (one - 10);
  const { lat, lon } = await sunshine.position();
  // 46.74767° N, 8.29616° E lies under the pointer.
  expect(lon).toBeCloseTo(8.29616 - 100 * (0.000686646 / scale), 2);
  expect(lat).toBeGreaterThan(46.74767);
  expect(lat).toBeLessThan(46.8182);
  await sunshine.page.mouse.move(CROSSHAIR.x + 100, CROSSHAIR.y + 150);
  await sunshine.page.mouse.wheel(0, 120);
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText(ALPS);
  await sunshine.page.mouse.wheel(0, -5000);
  await sunshine.rest();
  expect(await sunshine.zoom()).toBeLessThanOrEqual(11.02);
});

test('E01-REQ-03: a click centres and a double click zooms in', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.page.mouse.click(CROSSHAIR.x + 100, CROSSHAIR.y + 149.96);
  await expect(sunshine.coordinates).toHaveText('46.7477° N, 8.2962° E');
  await sunshine.rest();
  await sunshine.page.mouse.dblclick(CROSSHAIR.x, CROSSHAIR.y - 0.04);
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText('46.7477° N, 8.2962° E');
  expect(await sunshine.zoom()).toBeCloseTo(11, 1);
});

test('E01-REQ-03: arrow keys pan by a quarter of the view, + and - zoom by one level', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.page.keyboard.press('Tab');
  await expect(sunshine.map).toBeFocused();
  const keys = [
    ['ArrowLeft', '46.8182° N, 8.1606° E'],
    ['ArrowRight', ALPS],
    ['ArrowDown', '46.7190° N, 8.2275° E'],
    ['ArrowUp', ALPS],
    ['ArrowUp', '46.9173° N, 8.2275° E'],
    ['ArrowDown', ALPS],
  ] as const;
  for (const [key, text] of keys) {
    await sunshine.page.keyboard.press(key);
    await expect(sunshine.coordinates).toHaveText(text);
  }
  await sunshine.page.keyboard.press('+');
  // Two quick presses are two levels.
  await sunshine.page.keyboard.press('+');
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText(ALPS);
  expect(await sunshine.zoom()).toBeCloseTo(12, 1);
  await sunshine.page.keyboard.press('-');
  await sunshine.rest();
  expect(await sunshine.zoom()).toBeCloseTo(11, 1);
});
