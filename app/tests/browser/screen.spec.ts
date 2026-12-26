import { readdirSync, readFileSync } from 'node:fs';
import type { Locator } from '@playwright/test';
import { expect, test } from './test.ts';

const design = readFileSync(
  new URL('../../../_bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md', import.meta.url),
  'utf8',
);
/** A value of the head of DESIGN.md, such as `paper` or `attribution`. */
const value = (name: string) => new RegExp(`^  '?${name}'?: (.+)$`, 'm').exec(design)?.[1] as string;
const colour = (name: string) => {
  const hex = value(name).replace(/['#]/g, '');
  return `rgb(${[0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
};
const size = (name: string, part: string) => new RegExp(`${part}: ([\\w.]+)`).exec(value(name))?.[1];

const styles = (locator: Locator, names: string[]) =>
  locator.evaluate((element, wanted) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(wanted.map((name) => [name, style.getPropertyValue(name)]));
  }, names);

const LABEL = '© OpenStreetMap, OpenTopoMap, Mapterhorn';

for (const [viewport, edge] of [
  [{ width: 390, height: 844 }, 12],
  [{ width: 844, height: 390 }, 12],
  [{ width: 1280, height: 800 }, 24],
] as const) {
  test.describe(`in a window of ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test('E01-REQ-34: pill, lines and crosshair look as DESIGN.md says', async ({ sunshine }) => {
      await sunshine.openMap();
      const attribution = sunshine.page.getByText(LABEL);
      const text = ['font-family', 'font-size', 'font-weight', 'line-height', 'color'];

      expect(await styles(sunshine.coordinates, [...text, 'background-color', 'box-shadow', 'font-variant-numeric'])).toEqual({
        'font-family': expect.stringContaining('Atkinson Hyperlegible Next'),
        'font-size': size('row', 'fontSize'),
        'font-weight': size('row', 'fontWeight'),
        'line-height': size('row', 'lineHeight'),
        color: colour('ink'),
        'background-color': colour('paper'),
        'box-shadow': 'rgba(20, 32, 43, 0.28) 0px 1px 4px 0px',
        'font-variant-numeric': 'tabular-nums',
      });
      expect(await styles(attribution, text)).toEqual({
        'font-family': expect.stringContaining('Atkinson Hyperlegible Next'),
        'font-size': size('attribution', 'fontSize'),
        'font-weight': size('attribution', 'fontWeight'),
        'line-height': size('attribution', 'lineHeight'),
        color: colour('ink'),
      });
      expect(await sunshine.page.evaluate(() => document.fonts.check('17px "Atkinson Hyperlegible Next Variable"', '46.8182°'))).toBe(true);

      const pill = await sunshine.coordinates.boundingBox();
      const line = await attribution.boundingBox();
      const pause = await sunshine.pause.boundingBox();
      if (!pill || !line || !pause) throw new Error('Something is not on the screen');
      expect([pill.x, pill.y, pill.height]).toEqual([edge, edge, 48]);
      expect(line.x).toBe(edge);
      expect(line.y - (pill.y + pill.height)).toBe(8);
      expect(pause.y - (line.y + line.height)).toBe(8);

      const crosshair = await sunshine.page.locator('.crosshair').boundingBox();
      const top = Math.min(pill.y, line.y);
      const covers = crosshair && crosshair.x < edge + line.width && crosshair.y < pause.y + 20 && crosshair.y + 24 > top;
      expect(covers).toBe(false);
    });

    test('E01-REQ-06: the sources are named in every state, and nothing covers the line', async ({ sunshine }) => {
      sunshine.answer = (_z, x) => (x % 2 ? { status: 500 } : { hang: x % 4 === 0 });
      await sunshine.open();
      const line = sunshine.page.getByText(LABEL, { exact: true });
      const uncovered = async () => {
        await expect(line).toBeVisible();
        const free = await line.evaluate((element) => {
          const { left, right, top, bottom } = element.getBoundingClientRect();
          const inside = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
          const points = [left + 2, (left + right) / 2, right - 2].map((x) => [x, (top + bottom) / 2] as const);
          return inside && points.every(([x, y]) => document.elementFromPoint(x, y) === element);
        });
        expect(free).toBe(true);
      };
      await uncovered();
      await sunshine.page.mouse.move(200, 300);
      await sunshine.page.mouse.down();
      await sunshine.page.mouse.move(100, 340, { steps: 4 });
      await uncovered();
      await sunshine.page.mouse.up();
      for (let i = 0; i < 4; i++) {
        await sunshine.page.keyboard.press('Tab');
        await uncovered();
      }
    });
  });
}

for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 640, height: 400 }]) {
  test(`E01-REQ-32: every text can be read at 200 % in ${viewport.width} × ${viewport.height}`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize(viewport);
    await sunshine.openMap();
    const texts = [sunshine.coordinates, sunshine.page.getByText(LABEL), sunshine.pause.locator('.label')];
    const before = await Promise.all(texts.map((text) => styles(text, ['font-size'])));
    await sunshine.page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'));
    let bottom = 0;
    for (const [i, text] of texts.entries()) {
      const { 'font-size': now } = await styles(text, ['font-size']);
      expect(Number.parseFloat(now ?? '')).toBe(2 * Number.parseFloat(before[i]?.['font-size'] ?? ''));
      const cut = await text.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(element);
        const written = range.getBoundingClientRect();
        return (
          written.left < box.left - 1 || written.right > box.right + 1 || written.top < box.top - 1 || written.bottom > box.bottom + 1 ||
          box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight
        );
      });
      expect(cut).toBe(false);
      const box = await text.boundingBox();
      expect(box?.y ?? 0).toBeGreaterThanOrEqual(bottom);
      bottom = (box?.y ?? 0) + (box?.height ?? 0);
    }
  });
}

test('E01-REQ-09: `Zoom in` and `Zoom out` are there for assistive technology, and seen while focused', async ({ sunshine }) => {
  await sunshine.openMap();
  for (const [name, zoom] of [['Zoom in', 11], ['Zoom out', 10]] as const) {
    const button = sunshine.page.getByRole('button', { name, exact: true });
    await expect(button).toHaveCount(1);
    await button.focus();
    await sunshine.page.keyboard.press('Enter');
    await sunshine.rest();
    expect(await sunshine.zoom()).toBeCloseTo(zoom, 1);
  }
});

test('E01-REQ-11, INV-6: the longest pause is a control that can be reached and seen', async ({ sunshine }) => {
  await sunshine.openMap();
  await sunshine.page.keyboard.press('Tab');
  await sunshine.page.keyboard.press('Tab');
  await expect(sunshine.pause).toBeFocused();
  expect((await styles(sunshine.pause, ['outline-style', 'outline-width']))).toEqual({ 'outline-style': 'solid', 'outline-width': '3px' });
  const box = await sunshine.pause.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(48);
  expect(box?.height).toBeGreaterThanOrEqual(48);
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

test('E01-REQ-31: every page of the website asks not to be listed', () => {
  const pages = readdirSync(new URL('../../dist', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.html'));
  expect(pages).toContain('index.html');
  for (const page of pages) {
    const text = readFileSync(new URL(`../../dist/${page}`, import.meta.url), 'utf8');
    expect(text).toContain('<meta name="robots" content="noindex, nofollow"');
  }
});

test('E01-REQ-30: the page is called Sunshine', async ({ sunshine }) => {
  await sunshine.openMap();
  await expect(sunshine.page).toHaveTitle('Sunshine');
});
