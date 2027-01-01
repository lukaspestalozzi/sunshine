import { colour, styles } from './design.ts';
import type { MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';
import { boxOf, dress, overlap, WINDOWS } from './windows.ts';

const BOTH = { settings: { timings: true, tiles: true } };

/** The lines of the box that can be seen, with their texts. The others are beside it, where it is cut. */
const linesOf = (sunshine: MapPage) =>
  sunshine.debug.evaluate((box) => {
    const edges = box.getBoundingClientRect();
    return [...box.children].flatMap((line) => {
      const { left, right, top, bottom } = line.getBoundingClientRect();
      if (left >= edges.right) return [];
      const isWhole = left >= edges.left && right <= edges.right && top >= edges.top && bottom <= edges.bottom;
      return [{ text: (line as HTMLElement).innerText.replace(/\s+/g, ' ').trim(), isWhole }];
    });
  });

/** Switches these on in the settings, and comes back to the map. */
async function switchOn(sunshine: MapPage, ...names: string[]): Promise<void> {
  await sunshine.settings.click();
  for (const name of names) await sunshine.switch(name).click();
  await sunshine.back.click();
  await expect(sunshine.front).toHaveCount(0);
}

test('E02-REQ-07, E02-REQ-09, E02-REQ-22: each switch shows its lines at once, and without one there is no box', async ({ sunshine }) => {
  await sunshine.openMap();
  await expect(sunshine.debug).toHaveCount(0);
  await sunshine.settings.click();
  await expect(sunshine.front.locator('h2')).toHaveText(['Display', 'Map', 'Calculation', 'Storage', 'Debug', 'About']);
  await expect(sunshine.front.getByRole('switch')).toHaveText(['Keep screen on', 'Timings', 'Tiles', 'Day state', 'Agreement check']);
  for (const name of ['Timings', 'Tiles', 'Day state', 'Agreement check']) await expect(sunshine.switch(name)).not.toBeChecked();
  await sunshine.switch('Timings').click();
  await expect(sunshine.debug).toHaveText(/^Longest pause \d+ msHorizon \(tiles\) \d+ \(\d+\) msSun periods \d+ msOverlay \(tiles\) …Whole day …$/);
  await sunshine.switch('Tiles').click();
  await expect(sunshine.debug).toHaveText(
    /^Longest pause .*Whole day …Tiles height +overlay +horizonnetwork\/cache \d+ +0 +\d+memory \d+ +0 +\d+unavailable \d+ +0 +\d+memory used \d+ MiB$/,
  );
  await sunshine.switch('Timings').click();
  await expect(sunshine.debug).toHaveText(/^Tiles/);
  await sunshine.switch('Tiles').click();
  await expect(sunshine.debug).toHaveCount(0);
});

test('E02-REQ-15, STATE-4: the switches stay, and the box is there with the first view', async ({ sunshine }) => {
  await sunshine.openMap();
  await switchOn(sunshine, 'Timings', 'Tiles');
  await sunshine.page.addInitScript(() => {
    const look = () => {
      if (document.querySelector('.coordinates')) document.documentElement.dataset.boxes = String(document.querySelectorAll('.debug').length);
      else requestAnimationFrame(look);
    };
    look();
  });
  await sunshine.page.reload();
  await expect(sunshine.debug).toBeVisible();
  await expect(sunshine.page.locator('html')).toHaveAttribute('data-boxes', '1');
});

test('E02-REQ-24, E02-REQ-25: the box counts the tiles of the height, and those of a server that fails', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  await sunshine.remember(BOTH);
  await sunshine.openMap();
  const values = async () => {
    const names = ['network/cache', 'memory', 'unavailable'];
    const counts = await Promise.all(names.map(async (name) => (await sunshine.debugCounts(name))[0]));
    return [...counts, await sunshine.debugValue('memory used')];
  };
  const { requests } = sunshine.elevation;
  await expect(sunshine.altitude).toHaveText(/ m$/);
  expect(await values()).toEqual([1, 0, 0, '1 MiB']);
  // At zoom 10 a tile of the heights is 128 pt wide.
  await sunshine.fingers([(t) => [195 + 128 * t, 400]]);
  await expect(sunshine.altitude).toHaveText(/ m$/);
  expect(await values()).toEqual([2, 0, 0, '2 MiB']);
  await sunshine.fingers([(t) => [195 - 128 * t, 400]]);
  await expect(sunshine.altitude).toHaveText(/ m$/);
  expect(await values()).toEqual([2, 1, 0, '2 MiB']);
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.fingers([(t) => [195 - 128 * t, 400]]);
  await expect(sunshine.altitude).toHaveText('Altitude unknown');
  await sunshine.rest();
  // A slow finger rests before the map does, and then the tile is asked for twice (NETW-8).
  expect(requests.length).toBeGreaterThan(2);
  expect(await values()).toEqual([2, 1, requests.length - 2, '2 MiB']);
});

test('E02-REQ-24: in a phone app, the box tells the network from the storage', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  await sunshine.becomePhoneApp(BOTH);
  sunshine.elevation.answer = () => ({ headers: { 'Sunshine-From': 'storage' } });
  await sunshine.openMap();
  await expect(sunshine.altitude).toHaveText(/ m$/);
  const heights = async () => [(await sunshine.debugCounts('network'))[0], (await sunshine.debugCounts('storage'))[0]];
  expect(await heights()).toEqual([0, 1]);
  sunshine.elevation.answer = () => ({});
  await sunshine.fingers([(t) => [195 + 128 * t, 400]]);
  await expect(sunshine.altitude).toHaveText(/ m$/);
  expect(await heights()).toEqual([1, 1]);
});

test('E02-REQ-27: the box looks as DESIGN.md says', async ({ sunshine }) => {
  await sunshine.remember(BOTH);
  await sunshine.openMap();
  const looks = ['font-family', 'font-size', 'line-height', 'color', 'background-color', 'border-radius', 'box-shadow'];
  expect(await styles(sunshine.debug, looks)).toEqual({
    'font-family': expect.stringContaining('Atkinson Hyperlegible Mono'),
    'font-size': '13px',
    'line-height': '17px',
    color: colour('ink'),
    'background-color': 'rgba(255, 255, 255, 0.92)',
    'border-radius': '12px',
    'box-shadow': 'rgba(20, 32, 43, 0.28) 0px 1px 4px 0px',
  });
  expect(await styles(sunshine.pause, ['font-family', 'font-size'])).toEqual(await styles(sunshine.debug, ['font-family', 'font-size']));
  expect(await sunshine.page.evaluate(() => document.fonts.check('13px "Atkinson Hyperlegible Mono Variable"', 'Longest'))).toBe(true);
  const [line, box] = [await boxOf(sunshine.information), await boxOf(sunshine.debug)];
  expect([box.x, box.y - line.bottom]).toEqual([line.x, 8]);
  // Names at the left, values at the right.
  const edges = await sunshine.debug.locator('.under').evaluateAll((lines) =>
    lines.map((one) => [one.firstElementChild, one.lastElementChild].map((part) => (part as Element).getBoundingClientRect())),
  );
  expect(new Set(edges.map(([name]) => Math.round(name?.left ?? 0))).size).toBe(1);
  expect(new Set(edges.map(([, value]) => Math.round(value?.right ?? 0)))).toEqual(new Set([Math.round(box.right - 12)]));
});

/** How many of the website's ten lines there must be room for at least, with and without network, alone and beside the card. */
const LEAST: Record<string, { readonly alone: readonly [number, number]; readonly besideCard?: readonly [number, number] }> = {
  '390 × 844 and 100 %': { alone: [10, 6] },
  '390 × 844 and 200 %': { alone: [1, 0] },
  '844 × 390 and 100 %': { alone: [3, 1], besideCard: [0, 2] },
  '1280 × 800 and 100 %': { alone: [10, 10], besideCard: [10, 8] },
  '1280 × 800 and 200 %': { alone: [8, 4] },
  '840 × 900 and 100 %': { alone: [10, 10], besideCard: [10, 10] },
  '840 × 900 and 200 %': { alone: [5, 3] },
  '390 × 480 and 100 %': { alone: [3, 0] },
  // Here the label at the crosshair makes room for the third round button, and the box for the label.
  '402 × 874 and 100 %': { alone: [8, 4] },
  '375 × 667 and 100 %': { alone: [5, 3] },
};

for (const { width, height, covered, percent, isOnline } of WINDOWS.flatMap((window) =>
  window.percents.flatMap((percent) => [true, false].map((isOnline) => ({ ...window, percent, isOnline }))),
)) {
  const window = `${width} × ${height} and ${percent} %`;
  test(`E02-REQ-22, E02-REQ-27, VIEW-11: the box at ${window}${isOnline ? '' : ', offline,'} gives way before anything else`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openMap();
    // The panel changes its height when its answer comes, and the card stands above it.
    await sunshine.sunIsThere();
    await expect(sunshine.altitude).toHaveText(/ m$/);
    await dress(sunshine, covered, percent);
    if (!isOnline) await sunshine.goOffline();
    await expect(sunshine.notice).toHaveCount(isOnline ? 0 : 1);
    const { label, coordinates, settings, information, notice, card } = sunshine;
    const others = async () => {
      // The label finds its place when the page is drawn.
      await sunshine.frames(2);
      const boxes: Record<string, Awaited<ReturnType<typeof boxOf>>> = {};
      for (const [name, part] of Object.entries({ label, coordinates, settings, information, notice, card })) {
        if (await part.isVisible()) boxes[name] = await boxOf(part);
      }
      return boxes;
    };
    const closed = await others();
    await information.click();
    const open = await others();
    await information.click();
    await switchOn(sunshine, 'Timings', 'Tiles');

    const [top, side, bottom] = covered;
    const crosshair = await boxOf(sunshine.page.locator('.crosshair'));
    for (const before of [closed, open]) {
      if (before === open) await information.click();
      const after = await others();
      expect(Object.keys(after)).toEqual(Object.keys(before));
      // A browser may round an edge to another part of a pixel.
      const moved = Object.entries(after).filter(([name, box]) =>
        (['x', 'y', 'right', 'bottom'] as const).some((edge) => Math.abs(box[edge] - (before[name]?.[edge] ?? 0)) > 0.1),
      );
      expect(moved).toEqual([]);
      const least = LEAST[window]?.[before === open ? 'besideCard' : 'alone']?.[isOnline ? 0 : 1] ?? 0;
      if (least > 0) expect((await linesOf(sunshine)).length).toBeGreaterThanOrEqual(least);
      if (!(await sunshine.debug.isVisible())) continue;
      const box = await boxOf(sunshine.debug);
      expect([box.x >= side, box.y >= top, box.right <= width - side, box.bottom <= height - bottom]).toEqual([true, true, true, true]);
      expect(Object.entries({ ...before, crosshair }).filter(([, other]) => overlap(box, other))).toEqual([]);
      const lines = await linesOf(sunshine);
      expect(lines.length).toBeGreaterThan(0);
      expect(lines.filter(({ isWhole }) => !isWhole)).toEqual([]);
      expect(lines[0]?.text).toMatch(/^Longest pause \d+ ms$/);
      const scrolls = await sunshine.debug.evaluate((element) => ['auto', 'scroll'].includes(getComputedStyle(element).overflowY));
      expect(scrolls).toBe(false);
    }
  });
}

test('E01-REQ-11, INV-6: the longest pause is a control that can be reached and seen', async ({ sunshine }) => {
  await sunshine.remember({ settings: { timings: true } });
  await sunshine.openMap();
  for (let i = 0; i < 8; i++) await sunshine.page.keyboard.press('Tab');
  await expect(sunshine.pause).toBeFocused();
  expect((await styles(sunshine.pause, ['outline-style', 'outline-width']))).toEqual({ 'outline-style': 'solid', 'outline-width': '3px' });
  const reach = await sunshine.pause.evaluate((element) => {
    const { left, top, width } = element.getBoundingClientRect();
    const takes = (x: number, y: number) => element.contains(document.elementFromPoint(x, y));
    const count = (dx: number, dy: number) => {
      let pt = 0;
      while (takes(left + width / 2 + dx * (pt + 0.5), top + 8 + dy * (pt + 0.5))) pt++;
      return pt;
    };
    return { width: count(1, 0) + count(-1, 0), height: count(0, 1) + count(0, -1) };
  });
  expect(reach.width).toBeGreaterThanOrEqual(48);
  expect(reach.height).toBeGreaterThanOrEqual(48);
});

const block = (ms: number) => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};

/** Counts the frames as well, from the last click on the number on. */
const countToo = () => {
  let last = 0;
  let longest = 0;
  document.querySelector('.pause')!.addEventListener('click', () => {
    longest = 0;
    last = performance.now();
  });
  const frame = (time: number) => {
    longest = Math.max(longest, time - last);
    last = time;
    document.documentElement.dataset.longest = String(longest);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};

test('E01-REQ-11: the longest pause counts, a tap starts it again and leaves the map alone', async ({ sunshine }) => {
  await sunshine.remember({ settings: { timings: true } });
  await sunshine.openMap();
  await sunshine.page.evaluate(countToo);
  // A slow computer adds pauses of its own, so the test counts too.
  let longest = 0;
  const bothCount = () =>
    expect
      .poll(async () => {
        const { counted, shown } = await sunshine.page.evaluate(() => ({
          counted: Number(document.documentElement.dataset.longest),
          shown: Number(/\d+/.exec((document.querySelector('.pause') as HTMLElement).innerText)),
        }));
        longest = shown;
        return Math.abs(shown - counted);
      })
      .toBeLessThanOrEqual(5);
  await sunshine.pause.click();
  await sunshine.page.evaluate(block, 300);
  await sunshine.frames(2);
  await bothCount();
  // The time of a frame can lie one frame before the moment when it is drawn.
  expect(longest).toBeGreaterThanOrEqual(280);
  await sunshine.pause.click();
  await sunshine.frames(2);
  await bothCount();
  await sunshine.rest();
  await sunshine.rest();
  await expect(sunshine.coordinates).toHaveText('46.8182° N, 8.2275° E');
});

test('E01-REQ-11: the time in the background does not count', async ({ sunshine }) => {
  await sunshine.remember({ settings: { timings: true } });
  await sunshine.openMap();
  await sunshine.pause.click();
  await sunshine.frames(2);
  // A hidden page gets no frames. The tests can't hide one, so it is told so and then gets none for a while.
  await sunshine.page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    const end = performance.now() + 3000;
    while (performance.now() < end);
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sunshine.frames(3);
  expect(await sunshine.longestPause()).toBeLessThan(2000);
});

for (const [what, y] of [['the map moves', 200], ['the sun is dragged', null]] as const) {
  test(`E03-REQ-23: no pause of more than 100 ms while a horizon is computed and ${what}`, ALONE, async ({ sunshine }) => {
    await sunshine.openAt('2025-12-21T12:00:00+01:00', { settings: { timings: true } });
    const { mouse } = sunshine.page;
    const horizons = new Set<string>();
    const pause = await sunshine.quietestPause(async (round) => {
      // Another place, whose horizon begins 100 ms after the drag.
      await sunshine.fingers([(t) => [150 + (round % 2 ? -60 : 60) * t, 250]], 5);
      const { x, y: top } = await sunshine.page.locator('.grip').evaluate((grip) => grip.getBoundingClientRect().toJSON());
      const from = y === null ? { x: x + 24, y: top + 24 } : { x: 200, y };
      await mouse.move(from.x, from.y);
      if (y !== null) await sunshine.page.waitForTimeout(110);
      await mouse.down();
      for (let i = 0; i < 40; i++) {
        await mouse.move(y === null ? 60 + ((i * 7) % 270) : from.x + (i % 8), from.y);
        // A browser tells a page of one move in each frame. The tests' mouse is faster.
        await sunshine.frames(1);
      }
      await mouse.up();
      await sunshine.sunIsThere();
      horizons.add(await sunshine.debugValue('Horizon (tiles)'));
    });
    expect(horizons.size).toBeGreaterThan(1);
    expect(pause).toBeLessThanOrEqual(100);
  });
}
