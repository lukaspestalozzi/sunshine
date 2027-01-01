import { fingerOn } from './finger.ts';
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

/** Noon in June has the highest path: there is much of the map between it and the ridge. */
const SUMMER = '2025-06-21T13:00:00+02:00';
/** So far above the picture a finger still means the sun (INFO-5). */
const REACH = 24;

for (const which of ['a mouse', 'a finger']) {
  test(`INFO-5: from the path down to the hours every drag of ${which} moves the sun, and none the map`, async ({ sunshine, browserName }) => {
    test.skip(which === 'a finger' && browserName !== 'chromium', 'The other browsers have no finger for a test');
    await sunshine.openAt(SUMMER);
    const hand = which === 'a finger' ? await fingerOn(sunshine.page) : sunshine.page.mouse;
    const hours = await sunshine.ridge.locator('text').evaluateAll((all) => all.map((one) => [Number(one.textContent), Number(one.getAttribute('x'))] as const));
    const [first, last] = [hours[0], hours.at(-1)] as [readonly [number, number], readonly [number, number]];
    const xAt = (hour: number) => first[1] + ((hour - first[0]) * (last[1] - first[1])) / (last[0] - first[0]);
    const place = await sunshine.coordinates.innerText();
    const bottom = (await boxOf(sunshine.ridge)).bottom;
    for (const hour of [7, 10, 16, 19]) {
      const x = Math.round(xAt(hour));
      const { ridge, path } = await edgeAt(sunshine, x);
      const top = Math.min(ridge, path);
      for (const y of [top - REACH + 3, top, (ridge + path) / 2, ridge + 5, bottom - 6]) {
        // Away from the sun, which then comes to the finger and goes with it, also over the map.
        await sunshine.now.click();
        await expect(sunshine.time).toHaveText('13:00');
        await hand.move(x, Math.round(y));
        await hand.down();
        const to = Math.round(xAt(hour < 13 ? hour + 2 : hour - 2));
        await hand.move((x + to) / 2, Math.round(y) - 40, { steps: 3 });
        await hand.move(to, 300, { steps: 3 });
        await expect.poll(async () => Math.abs((await grip(sunshine)).x - to), `${hour} h, ${y}`).toBeLessThan(2);
        await hand.up();
        await sunshine.rest();
        expect(Math.abs((await grip(sunshine)).x - to)).toBeLessThan(2);
        await expect(sunshine.coordinates).toHaveText(place);
      }
    }
  });
}

test('E03-REQ-25, INV-3, SITE-4: above the picture the map answers, and the wheel zooms wherever the map shows', async ({ sunshine }) => {
  await sunshine.openAt(SUMMER);
  const { mouse } = sunshine.page;
  // The way to another place and back tells the zoom. The ridge of that place is higher and stands until this one is computed.
  const zoomHere = async () => {
    const zoom = await sunshine.zoom();
    await sunshine.sunIsThere();
    return zoom;
  };
  const x = 60;
  const { ridge, path } = await edgeAt(sunshine, x);
  const place = await sunshine.coordinates.innerText();
  expect(ridge - path).toBeGreaterThan(20);

  // On the ridge the wheel does nothing.
  await mouse.move(x, ridge + 5);
  await mouse.wheel(0, -200);
  await sunshine.rest();
  expect(await zoomHere()).toBeCloseTo(13, 1);
  await expect(sunshine.coordinates).toHaveText(place);
  // Between the ridge and the path it zooms the map, about the pointer.
  await mouse.move(x, (ridge + path) / 2);
  await mouse.wheel(0, -200);
  await sunshine.rest();
  const zoom = await zoomHere();
  expect(zoom).toBeGreaterThan(13.1);
  await expect(sunshine.coordinates).not.toHaveText(place);

  const before = await sunshine.coordinates.innerText();
  // The path is steep here: what is 24 pt beside it is more above it. All the same it is lower than the highest part.
  const above = path - 2 * REACH - 8;
  expect(above).toBeGreaterThan((await edgeAt(sunshine, 195)).path);
  await mouse.move(x, above);
  await mouse.wheel(0, 200);
  await sunshine.rest();
  expect(await zoomHere()).toBeLessThan(zoom - 0.1);
  await mouse.down();
  await mouse.move(x + 40, above, { steps: 6 });
  await sunshine.rest();
  await mouse.up();
  await expect(sunshine.coordinates).not.toHaveText(before);
  await expect(sunshine.time).toHaveText('13:00');
});

test('INFO-5: a tap in the sky under the path selects the time there, a swipe up nothing', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { mouse } = sunshine.page;
  const { xAt } = await scaleOf(sunshine);
  const place = await sunshine.coordinates.innerText();
  const x = xAt(641);
  const { ridge, path } = await edgeAt(sunshine, x);
  await mouse.click(x, Math.min(ridge, path) - 10);
  await expect(sunshine.time).toHaveText('10:40');
  await mouse.move(xAt(840), ridge + 5);
  await mouse.down();
  await mouse.move(xAt(840), ridge - 100, { steps: 4 });
  await mouse.up();
  await sunshine.rest();
  await expect(sunshine.time).toHaveText('10:40');
  await expect(sunshine.coordinates).toHaveText(place);
});

test('SITE-3: a gesture that the system takes for itself, such as the way back at the edge, leaves the time as it was', async ({ sunshine }) => {
  await sunshine.openAt('2025-12-21T12:03:00+01:00');
  const bottom = (await boxOf(sunshine.ridge)).bottom;
  await sunshine.page.evaluate(async (y) => {
    // Only a real finger can be held.
    Element.prototype.setPointerCapture = () => {};
    const element = document.elementFromPoint(3, y) as Element;
    const send = (type: string, clientX: number) =>
      element.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX, clientY: y, bubbles: true }));
    const seen = () => document.querySelector('.sun .time')?.textContent;
    send('pointerdown', 3);
    for (const x of [8, 12, 14]) send('pointermove', x);
    await new Promise(requestAnimationFrame);
    if (seen() !== '08:00') throw new Error(`The sun didn't follow: ${seen()}`);
    send('pointercancel', 14);
  }, bottom - 20);
  await expect(sunshine.time).toHaveText('12:03');
});

test('INFO-5: a finger whose end the phone never told does not keep the next one from the sun', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { xAt } = await scaleOf(sunshine);
  const bottom = (await boxOf(sunshine.ridge)).bottom;
  await sunshine.page.evaluate(
    ([y, ten, eleven, twelve]) => {
      // Only a real finger can be held.
      Element.prototype.setPointerCapture = () => {};
      const element = document.elementFromPoint(ten, y) as Element;
      const send = (type: string, pointerId: number, clientX: number) =>
        element.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'touch', isPrimary: true, clientX, clientY: y, bubbles: true }));
      // An iPhone leaves out the end of a drag now and then: no `pointerup`, no `pointercancel`, no `lostpointercapture`.
      send('pointerdown', 7, ten);
      send('pointermove', 7, eleven);
      send('pointerdown', 9, eleven);
      send('pointermove', 9, twelve);
      send('pointerup', 9, twelve);
    },
    [bottom - 20, xAt(600), xAt(660), xAt(720)] as const,
  );
  await expect(sunshine.time).toHaveText('12:00');
});

test('INFO-5: a second finger beside the one that holds the sun is not for the time', async ({ sunshine, browserName }) => {
  test.skip(browserName !== 'chromium', 'The other browsers have no finger for a test');
  await sunshine.openAt(NOON);
  const { xAt } = await scaleOf(sunshine);
  const y = (await boxOf(sunshine.ridge)).bottom - 20;
  const session = await sunshine.page.context().newCDPSession(sunshine.page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...minutes: number[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: minutes.map((minute, id) => ({ x: xAt(minute), y, id })) });
  await touch('touchStart', 600);
  await touch('touchMove', 660);
  await expect(sunshine.time).toHaveText('11:00');
  await touch('touchStart', 660, 840);
  await touch('touchMove', 660, 900);
  // The first finger still holds the sun.
  await touch('touchMove', 720, 900);
  await expect(sunshine.time).toHaveText('12:00');
  await touch('touchEnd');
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
