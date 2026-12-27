import type { MapPage } from './map-page.ts';
import { boxOf } from './windows.ts';
import { expect, test } from './test.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const NOON = '2025-12-21T12:00:00+01:00';
const PERIODS = 'Sun 10:09–14:51, 15:11–15:52';

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
/** Where the hours stand gives the place of every minute of the day. */
async function scaleOf(sunshine: MapPage) {
  const [nine, sixteen] = await sunshine.ridge.locator('text').evaluateAll((all) =>
    ['9', '16'].map((hour) => Number(all.find((one) => one.textContent === hour)?.getAttribute('x'))),
  ) as [number, number];
  const perMinute = (sixteen - nine) / 420;
  return { xAt: (minutes: number) => nine + (minutes - 540) * perMinute, minuteAt: (x: number) => 540 + (x - nine) / perMinute };
}
const grip = async (sunshine: MapPage) => {
  const { x, y, width, height } = await boxOf(sunshine.page.locator('.grip'));
  return { x: x + width / 2, y: y + height / 2 };
};
const label = (sunshine: MapPage) => sunshine.page.locator('.sun .time');
/** Where the upper edge of the picture stands at `x`: the ridge or the path. */
const edgeAt = (sunshine: MapPage, x: number) =>
  sunshine.ridge.evaluate((svg, at) => {
    const heights = [...svg.querySelectorAll<SVGPathElement>('.edge, path.path')].map((line) => {
      const points = [...(line.getAttribute('d') ?? '').matchAll(/[ML](-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, a, b]) => [Number(a), Number(b)] as const);
      return points.reduce((best, one) => (Math.abs(one[0] - at) < Math.abs(best[0] - at) ? one : best))[1];
    });
    return { ridge: svg.getBoundingClientRect().top + (heights[0] as number), path: svg.getBoundingClientRect().top + (heights[1] as number) };
  }, x);

test('E03-REQ-24, E03-REQ-13: the sun follows the pointer by steps of 5 minutes, also outside the panel, and the map stays', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { mouse } = sunshine.page;
  const { xAt, minuteAt } = await scaleOf(sunshine);
  const [requests, place, from] = [sunshine.elevation.requests.length, await sunshine.coordinates.innerText(), await grip(sunshine)];
  expect(Math.abs(from.x - xAt(720))).toBeLessThan(1);
  const seen = new Set<string>();
  // Grabbed beside its middle, the sun keeps that distance to the pointer.
  // Whole points, because two of the browsers tell a page no parts of them.
  const down = Math.round(from.x + 6);
  await mouse.move(down, Math.round(from.y - 5));
  await mouse.down();
  const goTo = async (x: number, y: number) => {
    await mouse.move(Math.round(x), Math.round(y));
    await sunshine.frames(1);
    const minutes = Math.min(17 * 60, Math.max(8 * 60, 5 * Math.round(minuteAt(Math.round(x) - down + from.x) / 5)));
    await expect(label(sunshine)).toHaveText(clock(minutes));
    await expect(sunshine.time).toHaveText(clock(minutes));
    expect(Math.abs((await grip(sunshine)).x - xAt(minutes))).toBeLessThan(1);
    seen.add(await sunshine.headline.innerText());
  };
  for (let i = 1; i <= 12; i++) await goTo(down + ((xAt(920) - from.x) * i) / 12, from.y - 30 * i);
  await expect(sunshine.time).toHaveText('15:20');
  await expect(sunshine.headline).toHaveText('In the sun until 15:52');
  await goTo(1, 300);
  await expect(sunshine.time).toHaveText('08:00');
  await expect(sunshine.headline).toHaveText('Night until 08:10');
  await goTo(389, 830);
  await expect(sunshine.time).toHaveText('17:00');
  await mouse.up();
  await mouse.move(200, 400);
  await expect(sunshine.time).toHaveText('17:00');
  expect(seen).toContain('In shade until 15:11');
  expect(seen).not.toContain('Sun …');
  await expect(sunshine.periods).toHaveText(PERIODS);
  expect(sunshine.elevation.requests.length).toBe(requests);
  await expect(sunshine.coordinates).toHaveText(place);
});

test('E03-REQ-24, E03-REQ-25: a touch leaves a time between two steps, a tap on the picture selects the time there', async ({ sunshine }) => {
  await sunshine.openAt('2025-12-21T12:03:20+01:00');
  const { mouse } = sunshine.page;
  const { xAt } = await scaleOf(sunshine);
  const from = await grip(sunshine);
  expect(Math.abs(from.x - xAt(723))).toBeLessThan(0.6);
  await mouse.click(from.x + 4, from.y + 3);
  await expect(sunshine.time).toHaveText('12:03');
  // The sun's time moves nothing either.
  const time = await boxOf(label(sunshine));
  await mouse.click(time.x + 5, time.y + 8);
  await expect(sunshine.time).toHaveText('12:03');
  const { ridge } = await edgeAt(sunshine, xAt(800));
  await mouse.click(xAt(801), ridge + 6);
  await expect(sunshine.time).toHaveText('13:20');
  // A tap on the hours counts as well.
  await mouse.click(xAt(660), (await boxOf(sunshine.ridge)).bottom - 8);
  await expect(sunshine.time).toHaveText('11:00');
  await expect(sunshine.coordinates).toHaveText('46.6863° N, 7.8632° E');
});

test('E03-REQ-25, INV-3: above the picture the map answers, and on it the picture', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { mouse } = sunshine.page;
  const { xAt } = await scaleOf(sunshine);
  const place = '46.6863° N, 7.8632° E';
  // The lowest part of the edge, away from the sun, with higher parts beside it.
  const all = await Promise.all([510, 540, 570, 600, 630, 870, 900, 930, 960].map(async (minutes) => {
    const { ridge, path } = await edgeAt(sunshine, xAt(minutes));
    return { minutes, ridge, top: Math.min(ridge, path) };
  }));
  const low = all.reduce((lowest, one) => (one.top > lowest.top ? one : lowest));
  const highest = Math.min(...all.map(({ top }) => top));
  expect(low.top - highest).toBeGreaterThan(20);
  const x = xAt(low.minutes);

  // On the picture: a drag and the wheel do nothing, a tap selects the time.
  await mouse.move(x, low.ridge + 5);
  await mouse.down();
  await mouse.move(x + 60, low.ridge + 5, { steps: 6 });
  await mouse.up();
  await mouse.wheel(0, -200);
  await sunshine.rest();
  await expect(sunshine.time).toHaveText('12:00');
  await mouse.click(x, low.ridge + 5);
  await expect(sunshine.time).toHaveText(clock(low.minutes));
  await expect(sunshine.coordinates).toHaveText(place);
  expect(await sunshine.zoom()).toBeCloseTo(13, 1);

  // Above it, although lower than its highest part: the map. The sun is out of the way again.
  await sunshine.now.click();
  await mouse.move(x, low.top - 12);
  await mouse.wheel(0, -200);
  await sunshine.rest();
  expect(await sunshine.zoom()).toBeGreaterThan(13.1);
  const before = await sunshine.coordinates.innerText();
  await mouse.down();
  await mouse.move(x + 40, low.top - 12, { steps: 6 });
  await sunshine.rest();
  await mouse.up();
  await expect(sunshine.coordinates).not.toHaveText(before);
  await expect(sunshine.time).toHaveText('12:00');
});

test('E03-REQ-32: the keyboard moves the sun by one step, also into the night, never into another day', async ({ sunshine }) => {
  await sunshine.openAt('2025-12-21T12:03:00+01:00');
  const { keyboard } = sunshine.page;
  const says = async (time: string) => {
    await expect(sunshine.time).toHaveText(time);
    await expect(sunshine.sun).toHaveAttribute('aria-valuetext', time);
  };
  await sunshine.sun.focus();
  await says('12:03');
  await keyboard.press('ArrowRight');
  await says('12:05');
  await keyboard.press('ArrowLeft');
  await says('12:00');
  // Held down, the key repeats.
  for (let i = 0; i < 12; i++) await keyboard.down('ArrowRight');
  await keyboard.up('ArrowRight');
  await says('13:00');
  await expect(sunshine.coordinates).toHaveText('46.6863° N, 7.8632° E');

  for (const [start, key, last, day] of [
    ['23:50', 'ArrowRight', '23:55', 'Sun 21 Dec'],
    ['00:08', 'ArrowLeft', '00:00', 'Sun 21 Dec'],
  ] as const) {
    await sunshine.page.clock.setFixedTime(new Date(`2025-12-21T${start}:00+01:00`));
    await sunshine.now.click();
    await sunshine.sun.focus();
    for (let i = 0; i < 4; i++) await keyboard.press(key);
    await says(last);
    await expect(sunshine.date).toHaveText(day);
  }
  // For a screen reader there are two named buttons as well.
  await sunshine.page.getByRole('button', { name: 'Later', exact: true }).press('Enter');
  await says('00:05');
  await sunshine.page.getByRole('button', { name: 'Earlier', exact: true }).press('Enter');
  await says('00:00');
});

test('E03-REQ-32, E03-REQ-30: steps are real time where the clock changes', async ({ sunshine }) => {
  await sunshine.openAt('2026-03-29T01:55:00+01:00');
  const { keyboard } = sunshine.page;
  await sunshine.sun.focus();
  await keyboard.press('ArrowRight');
  await expect(sunshine.time).toHaveText('03:00 UTC+2');
  await expect(sunshine.sun).toHaveAttribute('max', String(23 * 12 - 1));
  await keyboard.press('ArrowLeft');
  await expect(sunshine.time).toHaveText('01:55 UTC+1');
  await sunshine.page.clock.setFixedTime(new Date('2026-10-25T02:55:00+02:00'));
  await sunshine.now.click();
  await sunshine.sun.focus();
  await expect(sunshine.time).toHaveText('02:55 UTC+2');
  await keyboard.press('ArrowRight');
  await expect(sunshine.time).toHaveText('02:00 UTC+1');
  await expect(sunshine.sun).toHaveAttribute('max', String(25 * 12 - 1));
});

test('SITE-3, SITE-4: what belongs to the browser or the system leaves the sun where it is', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.sun.focus();
  for (const key of ['Alt', 'Meta', 'Control']) {
    const isLeft = await sunshine.sun.evaluate((input, name) => {
      const event = new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true, [`${name === 'Control' ? 'ctrl' : name.toLowerCase()}Key`]: true });
      return input.dispatchEvent(event);
    }, key);
    expect(isLeft).toBe(true);
  }
  await expect(sunshine.time).toHaveText('12:00');
  // A click with Ctrl opens the menu on a Mac, and the page never sees the button go up.
  await sunshine.page.locator('.grip').evaluate((element) => {
    const { x, y } = element.getBoundingClientRect();
    const at = (more: number) => ({ clientX: x + 24 + more, clientY: y + 24, pointerId: 1, bubbles: true });
    element.dispatchEvent(new PointerEvent('pointerdown', { ...at(0), button: 0, buttons: 1, ctrlKey: true }));
    element.dispatchEvent(new PointerEvent('pointermove', { ...at(60), button: -1, buttons: 0 }));
  });
  await expect(sunshine.time).toHaveText('12:00');
});
