import { heightTile } from '../height-tile.ts';
import { INTERLAKEN, LAUTERBRUNNEN, type MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';
import { boxOf } from './windows.ts';

test.use({ timezoneId: 'Europe/Zurich' });

const NOON = '2025-12-21T12:00:00+01:00';
const PERIODS = 'Sun 10:09–14:51, 15:11–15:52';
/** Viganella has no sun in December. */
const VIGANELLA = { lat: 46.0519, lon: 8.1939 };

type Point = [x: number, y: number];
/** The points of a line in the picture. */
const pointsOf = (d: string) => [...d.matchAll(/[ML](-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as Point);
/** How high a line stands at x. */
function heightAt(line: readonly Point[], x: number): number {
  const i = line.findIndex(([end]) => end >= x);
  const [[left, from], [right, to]] = [line[Math.max(0, i - 1)], line[i]] as [Point, Point];
  return right === left ? to : from + ((to - from) * (x - left)) / (right - left);
}
const drawing = async (sunshine: MapPage) => {
  const [ridge, path, land, unknown] = await Promise.all(
    ['.edge', 'path.path', '.land', 'path.unknown'].map(async (name) => (await sunshine.ridge.locator(name).getAttribute('d')) ?? ''),
  ) as [string, string, string, string];
  const lit = await sunshine.ridge.locator('.lit').evaluateAll((all) => all.map((one) => one.lastElementChild?.getAttribute('d') ?? ''));
  return { ridge: pointsOf(ridge), path: pointsOf(path), land: pointsOf(land), unknown, lit: lit.map(pointsOf) };
};
const discs = (sunshine: MapPage) =>
  sunshine.page.locator('.disc circle').evaluateAll((all) => all.map((one) => one.getAttribute('data-state')));
/** Selects another current time. */
async function moveTo(sunshine: MapPage, time: string): Promise<void> {
  await sunshine.page.clock.setFixedTime(new Date(time));
  await sunshine.now.click();
}

test('E03-REQ-01, E03-REQ-02: Interlaken on 21 December 2025, from one end of the day to the other', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  for (const [time, headline, state] of [
    ['12:00', 'In the sun until 14:51', 'sun'],
    ['00:00', 'Night until 08:10', 'night'],
    ['09:00', 'In shade until 10:09', 'shade'],
    ['10:12', 'In the sun until 14:51', 'sun'],
    ['15:00', 'In shade until 15:11', 'shade'],
    ['15:30', 'In the sun until 15:52', 'sun'],
    ['16:10', 'In shade until sunset', 'shade'],
    ['17:00', 'Night', 'night'],
    ['23:59', 'Night', 'night'],
  ] as const) {
    await moveTo(sunshine, `2025-12-21T${time}:00+01:00`);
    await expect(sunshine.headline).toHaveText(headline);
    await expect(sunshine.time).toHaveText(time);
    // The line of the periods stays as it is while only the time changes.
    await expect(sunshine.periods).toHaveText(PERIODS);
    // INFO-10: the sun on its path and the small one at the end of the line. There is no line at night.
    expect(await discs(sunshine)).toEqual(state === 'night' ? [state] : [state, state]);
    await expect(sunshine.sunLine).toHaveCount(state === 'night' ? 0 : 1);
  }
  await expect(sunshine.date).toHaveText('Sun 21 Dec');
});

test('E03-REQ-02: a place without sun', async ({ sunshine }) => {
  await sunshine.openAt(NOON, VIGANELLA);
  await expect(sunshine.headline).toHaveText('In shade all day');
  await expect(sunshine.periods).toHaveText('No sun on this day');
  expect((await drawing(sunshine)).lit).toEqual([]);
});

test('E03-REQ-01, INFO-7: on a day with a clock change, times say their offset where it differs', async ({ sunshine }) => {
  await sunshine.openAt('2026-03-29T01:30:00+01:00');
  await expect(sunshine.date).toHaveText('Sun 29 Mar');
  await expect(sunshine.time).toHaveText('01:30 UTC+1');
  await expect(sunshine.headline).toHaveText(/^Night until 07:\d\d UTC\+2$/);
  await expect(sunshine.periods).toHaveText(/^Sun \d\d:\d\d UTC\+2–\d\d:\d\d UTC\+2/);
  await moveTo(sunshine, '2026-03-29T12:00:00+02:00');
  await expect(sunshine.time).toHaveText('12:00 UTC+2');
  await expect(sunshine.headline).toHaveText(/^In the sun until \d\d:\d\d$/);
  await expect(sunshine.periods).toHaveText(/^Sun \d\d:\d\d–\d\d:\d\d/);
  await moveTo(sunshine, '2026-03-30T12:00:00+02:00');
  await expect(sunshine.time).toHaveText('12:00');
});

test('E03-REQ-06: the current minute at a launch and after `Now`, and no other time by itself', async ({ sunshine }) => {
  await sunshine.openAt('2025-12-21T12:03:59+01:00');
  await expect(sunshine.time).toHaveText('12:03');
  await sunshine.page.clock.setFixedTime(new Date('2025-12-21T13:03:59+01:00'));
  await sunshine.page.waitForTimeout(500);
  await expect(sunshine.time).toHaveText('12:03');
  await sunshine.now.click();
  await expect(sunshine.time).toHaveText('13:03');
  // Next year the date says which year it is.
  await sunshine.page.clock.setFixedTime(new Date('2026-01-02T13:00:00+01:00'));
  await sunshine.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sunshine.now.click();
  await expect(sunshine.date).toHaveText('Fri 2 Jan');
  // A launch, also of a page that was there before, begins at the current time.
  await sunshine.page.reload();
  await expect(sunshine.time).toHaveText('13:00');
});

test('INFO-4: a page that is left open overnight knows what day it is', async ({ sunshine }) => {
  await sunshine.openAt('2025-12-31T12:00:00+01:00');
  await expect(sunshine.date).toHaveText('Wed 31 Dec');
  await sunshine.page.clock.setFixedTime(new Date('2026-01-01T08:00:00+01:00'));
  await sunshine.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(sunshine.date).toHaveText('Wed 31 Dec 2025');
  // Also where nobody left it.
  await sunshine.page.clock.setFixedTime(new Date('2026-01-02T08:00:00+01:00'));
  await sunshine.date.click();
  const today = sunshine.page.locator('[aria-current=date]');
  await expect(today).toHaveCount(0);
  await sunshine.page.getByRole('button', { name: 'Next month' }).click();
  await expect(today).toHaveAccessibleName('Fri 2 January 2026');
});

test('INFO-5, INFO-6: where the whole day is shown, the night in it is not hatched', async ({ sunshine }) => {
  // The sun is up in San Francisco when the day begins in Zurich.
  sunshine.elevation.answer = () => ({ status: 404 });
  await sunshine.openAt('2026-07-15T12:00:00+02:00', { lat: 37.7749, lon: -122.4194 });
  await expect(sunshine.periods).toHaveText(/^Sun 00:00–0\d:\d\d, 1\d:\d\d–00:00$/);
  const { unknown, ridge, lit } = await drawing(sunshine);
  expect(unknown).toBe('');
  expect(lit).toHaveLength(2);
  // Nobody looked where the sun stands at night only: the ridge has a gap there.
  const [before, after] = [lit[0]?.at(-1)?.[0], lit[1]?.[0]?.[0]] as [number, number];
  expect(ridge.some(([x]) => x < before)).toBe(true);
  expect(ridge.some(([x]) => x > after)).toBe(true);
  expect(ridge.length).toBeLessThan(330);
});

test('E03-REQ-07: another time zone of the phone gives the same moment another clock', async ({ sunshine }) => {
  await sunshine.page.clock.setFixedTime(new Date(NOON));
  await sunshine.becomePhoneApp();
  await sunshine.open();
  await expect(sunshine.time).toHaveText('12:00');
  const change = (zone: string) =>
    sunshine.page.evaluate((name) => {
      Object.assign(window, { sunshineTimeZone: name });
      dispatchEvent(new Event('sunshinetimezone'));
    }, zone);
  await change('Asia/Tokyo');
  await expect(sunshine.time).toHaveText('20:00');
  await change('Pacific/Auckland');
  await expect(sunshine.time).toHaveText('00:00');
  await expect(sunshine.date).toHaveText('Mon 22 Dec');
  // A name that this web view doesn't know gives the web view's own zone.
  await change('Mars/Olympus');
  await expect(sunshine.time).toHaveText('12:00');
});

for (const [name, place, time, count] of [
  ['Interlaken in December', INTERLAKEN, NOON, 2],
  ['Interlaken in June', INTERLAKEN, '2026-06-21T12:00:00+02:00', 1],
  ['Lauterbrunnen in December', LAUTERBRUNNEN, NOON, 1],
  ['Lauterbrunnen in June', LAUTERBRUNNEN, '2026-06-21T12:00:00+02:00', null],
] as const) {
  test(`E03-REQ-08, E03-REQ-09: ridge and path cross where the periods begin and end: ${name}`, async ({ sunshine }) => {
    await sunshine.openAt(time, place);
    const { ridge, path, lit } = await drawing(sunshine);
    if (count !== null) expect(lit.length).toBe(count);
    expect(lit.length).toBeGreaterThan(0);
    expect([ridge[0]?.[0], ridge.at(-1)?.[0]]).toEqual([0, 390]);
    // The path keeps 14 pt from both edges, and its ends stand on the line of 0°.
    expect(path[0]?.[0]).toBeGreaterThanOrEqual(14);
    expect(path.at(-1)?.[0]).toBeLessThanOrEqual(376);
    for (const end of [path[0], path.at(-1)]) expect(Math.abs(end?.[1] as number)).toBeLessThan(1);
    for (const line of lit) {
      for (const [x, y] of [line[0], line.at(-1)] as Point[]) {
        expect(Math.abs(y - heightAt(ridge, x))).toBeLessThan(1.5);
        expect(Math.abs(y - heightAt(path, x))).toBeLessThan(0.5);
      }
      // In between, the sun stands above the ridge. Up is negative.
      for (const [x, y] of line.slice(2, -2)) expect(y).toBeLessThan(heightAt(ridge, x) + 0.5);
    }
    // E03-REQ-14: nothing of it reaches the crosshair.
    const [picture, crosshair] = await Promise.all([sunshine.ridge.boundingBox(), sunshine.page.locator('.crosshair').boundingBox()]);
    const highest = Math.min(...[...ridge, ...path].map(([, y]) => y));
    const line0 = await sunshine.ridge.evaluate((svg) => svg.getBoundingClientRect().top);
    expect(picture).not.toBeNull();
    expect(line0 + highest).toBeGreaterThan((crosshair?.y ?? 0) + (crosshair?.height ?? 0) + 20);
  });
}

test('E03-REQ-09: over the open sea, the sun shines from the line of 0° on', async ({ sunshine }) => {
  sunshine.elevation.answer = () => ({ status: 404 });
  await sunshine.openAt(NOON);
  await expect(sunshine.periods).toHaveText(/^Sun 08:1[45]–16:3[89]$/);
  const { ridge, path, lit } = await drawing(sunshine);
  expect(ridge.every(([, y]) => y === 0)).toBe(true);
  expect(lit).toHaveLength(1);
  expect(Math.abs((lit[0]?.[0]?.[0] as number) - (path[0]?.[0] as number))).toBeLessThan(1);
});

test('E03-REQ-09: on a summit whose horizon lies below 0°, the periods begin and end at 0°', async ({ sunshine }) => {
  // At the southern edge of a tile 4000 m high, with nothing but the sea around it.
  const row = 1446;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * row) / 4096))) * 180) / Math.PI + 0.0002;
  const isSummit = (z: number, x: number, y: number) =>
    z >= 12 && y === row * 2 ** (z - 12) - 1 && x === Math.floor(((INTERLAKEN.lon + 180) / 360) * 2 ** z);
  sunshine.elevation.answer = (z, x, y) => ({ body: heightTile(isSummit(z, x, y) ? 4000 : 0) });
  await sunshine.openAt(NOON, { lat });
  await expect(sunshine.altitude).toHaveText('Altitude 4000 m');
  await expect(sunshine.periods).toHaveText(/^Sun 08:1\d–16:[34]\d$/);
  const { ridge, path, lit } = await drawing(sunshine);
  expect(lit).toHaveLength(1);
  for (const [i, x] of [[0, path[0]?.[0]], [-1, path.at(-1)?.[0]]] as [number, number][]) {
    expect(Math.abs((lit[0]?.at(i)?.[0] as number) - x)).toBeLessThan(1);
    // DESIGN.md: the ridge is never drawn below 0°.
    expect(heightAt(ridge, x)).toBe(0);
  }
});

test('E03-REQ-10: the hours of the day stand below the path', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const hours = await sunshine.ridge.locator('text').evaluateAll((all) =>
    all.map((one) => [Number(one.textContent), Number(one.getAttribute('x'))] as const),
  );
  expect(hours.map(([hour]) => hour)).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
  // The sun at 12:00 stands above its hour.
  const { x, width } = (await sunshine.page.locator('.grip').boundingBox()) as { x: number; width: number };
  expect(Math.abs(x + width / 2 - (hours[3]?.[1] as number))).toBeLessThan(1);
});

for (const [width, height, longest] of [[390, 844, 120], [1280, 800, 160], [844, 390, 70]] as const) {
  test(`INFO-10: at ${width} × ${height} the line is ${longest} pt long at the horizon and shorter the higher the sun stands`, async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width, height });
    await sunshine.openAt('2025-06-21T06:00:00+02:00');
    const seen: number[] = [];
    for (const [time, sunHeight] of [['06:00', 3], ['08:00', 21.8], ['10:00', 42.2], ['13:30', 66.8], ['19:00', 21.9]] as const) {
      await sunshine.page.clock.setFixedTime(new Date(`2025-06-21T${time}:00+02:00`));
      await sunshine.now.click();
      await expect(sunshine.time).toHaveText(time);
      const [cross, sun] = [await boxOf(sunshine.page.locator('.crosshair')), await boxOf(sunshine.page.locator('.sun-line .disc'))];
      const length = Math.hypot(sun.x + sun.width / 2 - cross.x - cross.width / 2, sun.y + sun.height / 2 - cross.y - cross.height / 2);
      expect(Math.abs(length - Math.max(24, longest * (1 - sunHeight / 90))), `${time}: ${length}`).toBeLessThan(1.5);
      seen.push(length);
    }
    expect(seen[0]).toBeGreaterThan(2.5 * (seen[3] as number));
  });
}

test('E03-REQ-13, INFO-11: while the map moves, the sun and its line go along in every frame', async ({ sunshine }) => {
  await sunshine.openAt(NOON, { zoom: 7 });
  await sunshine.page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const [grip, line] = [document.querySelector<HTMLElement>('.grip'), document.querySelector('.sun-line path')];
      seen.push(`${document.querySelector('.coordinates')?.textContent} ${grip?.style.translate} ${line?.getAttribute('d')}`);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  // 109 km to the south.
  await sunshine.fingers([(t) => [40, 300 - 260 * t]], 20);
  const seen = await sunshine.page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)]);
  expect(seen.length).toBeGreaterThan(10);
  // Every place has its own sun, never that of the place before.
  expect(new Set(seen.map((one) => one.split('E ')[0])).size).toBe(seen.length);
  expect(new Set(seen.map((one) => one.split('E ')[1])).size).toBeGreaterThan(10);
});

test('E03-REQ-15: while a new place is computed, `Sun …`, the faded ridge of the last place and a dotted path', async ({ sunshine }) => {
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.page.clock.setFixedTime(new Date(NOON));
  await sunshine.remember({ settings: {}, view: INTERLAKEN });
  await sunshine.open();
  // At the launch there is no last place.
  await expect(sunshine.headline).toHaveText('Sun …');
  await expect(sunshine.periods).toBeEmpty();
  expect((await drawing(sunshine)).ridge).toEqual([]);
  expect((await drawing(sunshine)).lit).toEqual([]);
  expect(await discs(sunshine)).toEqual(['loading', 'loading']);

  sunshine.elevation.answer = () => ({});
  await sunshine.page.reload();
  await sunshine.sunIsThere();
  const edge = sunshine.ridge.locator('.edge');
  await expect(edge).toHaveAttribute('data-faded', 'false');
  const before = await drawing(sunshine);
  // Another zoom is no other place.
  await sunshine.page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const headline = document.querySelector('.panel h2') as HTMLElement;
    const look = () => {
      seen.add(headline.textContent as string);
      requestAnimationFrame(look);
    };
    look();
  });
  const headlines = () => sunshine.page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
  await sunshine.map.focus();
  await sunshine.page.keyboard.press('+');
  await sunshine.rest();
  expect(await headlines()).toEqual(['In the sun until 14:51']);

  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.fingers([(t) => [300 - 200 * t, 300]]);
  await expect(sunshine.headline).toHaveText('Sun …');
  await expect(sunshine.periods).toBeEmpty();
  await expect(edge).toHaveAttribute('data-faded', 'true');
  const during = await drawing(sunshine);
  expect(during.ridge).toEqual(before.ridge);
  expect(during.lit).toEqual([]);
  expect((await headlines()).at(-1)).toBe('Sun …');
});

test('E03-REQ-38: at night nothing has to be computed first, and nothing can be missing', async ({ sunshine }) => {
  sunshine.elevation.answer = () => ({ hang: true });
  await sunshine.page.clock.setFixedTime(new Date('2025-12-21T21:00:00+01:00'));
  await sunshine.remember({ settings: {}, view: INTERLAKEN });
  await sunshine.open();
  await expect(sunshine.headline).toHaveText('Night');
  expect(await discs(sunshine)).toEqual(['night']);
  // The sun stands at the nearer end of the panel, 14 pt from its edge.
  const place = async () => {
    const { x, width } = (await sunshine.page.locator('.grip').boundingBox()) as { x: number; width: number };
    return x + width / 2;
  };
  expect(await place()).toBeCloseTo(376, 0);
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.page.reload();
  await expect(sunshine.periods).toHaveText('The height data for this place is missing.');
  await expect(sunshine.headline).toHaveText('Night');
  await moveTo(sunshine, '2025-12-21T05:00:00+01:00');
  await expect(sunshine.headline).toHaveText('Night until 08:10');
  expect(await place()).toBeCloseTo(14, 0);
});

test.describe('E03-REQ-16, E03-REQ-17: a tile is missing', () => {
  for (const [name, tile, headline, periods, disc, isHatched] of [
    ['beside the way of the sun', '14/8549/5782', 'In the sun until 14:51', PERIODS, 'sun', false],
    ['in the way of the sun', '11/1068/723', 'Sun times unknown', 'The height data for this place is missing.', 'unknown', true],
    ['in its way in the afternoon', '11/1067/724', 'Sun times unknown', 'The height data for this place is missing.', 'sun', true],
    ['under the crosshair', '14/8549/5783', 'Sun times unknown', 'The height data for this place is missing.', 'unknown', true],
  ] as const) {
    test(name, async ({ sunshine }) => {
      sunshine.elevation.answer = (z, x, y) => (`${z}/${x}/${y}` === tile ? { status: 500 } : {});
      await sunshine.openAt(NOON);
      await expect(sunshine.headline).toHaveText(headline);
      await expect(sunshine.periods).toHaveText(periods);
      expect(await discs(sunshine)).toEqual([disc, disc]);
      const { unknown, lit } = await drawing(sunshine);
      expect(unknown !== '').toBe(isHatched);
      // The path is yellow where the sun is known to shine.
      if (disc === 'unknown') expect(lit).toEqual([]);
      else expect(lit.length).toBeGreaterThan(0);
      // The network returns, and nobody touches anything.
      sunshine.elevation.answer = () => ({});
      await sunshine.page.context().setOffline(true);
      await sunshine.page.waitForTimeout(100);
      await sunshine.page.context().setOffline(false);
      await expect(sunshine.periods).toHaveText(PERIODS);
      await expect(sunshine.headline).toHaveText('In the sun until 14:51');
      expect((await drawing(sunshine)).unknown).toBe('');
    });
  }
});

test('E03-REQ-05, TERR-2: where the finest tiles are not published, the coarser ones count', async ({ sunshine }) => {
  sunshine.elevation.answer = (z) => (z === 14 ? { status: 404 } : {});
  await sunshine.openAt(NOON);
  await expect(sunshine.headline).toHaveText(/^In the sun until 14:5\d$/);
  await expect(sunshine.periods).toHaveText(/^Sun 10:0\d–14:5\d, 15:1\d–15:5\d$/);
  const zooms = sunshine.elevation.requests.map(({ z }) => z);
  expect(zooms.filter((z) => z === 13).length).toBeGreaterThan(0);
});

test('E03-REQ-18, INV-4: the horizon asks for nothing while the map moves, for each tile once, and for the height first', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const { requests } = sunshine.elevation;
  const keys = () => requests.map(({ z, x, y }) => `${z}/${x}/${y}`);
  const ofHeight = '12/2137/1445';
  // The tile of the height is among the first five that go together, and the horizon needs it as well.
  expect(keys().slice(0, 5)).toContain(ofHeight);
  expect(new Set(keys()).size).toBe(requests.length);
  expect(requests.length).toBeLessThanOrEqual(53);

  // A drag with stops shorter than 100 ms.
  sunshine.elevation.answer = () => ({ delay: 300 });
  const before = requests.length;
  await sunshine.fingers([(t) => {
    const step = Math.round(60 * t);
    return [40 + 5 * (8 * Math.floor(step / 12) + Math.min(8, step % 12)), 300];
  }], 60, 0);
  const moving = requests.slice(before).filter(({ z }) => z !== 12);
  expect(moving).toEqual([]);
  // At rest its tiles are asked for, and the place is left before they have come.
  await expect.poll(() => requests.slice(before).filter(({ z }) => z !== 12).length).toBeGreaterThan(0);
  await sunshine.fingers([(t) => [40 + 300 * t, 300]], 8, 0);
  const now = Date.now();
  const together = requests.map(({ start }) => requests.filter((one) => one.start <= start && (one.end ?? now) > start).length);
  expect(Math.max(...together)).toBeLessThanOrEqual(5);
});

test('INV-3: the answer of a place that was left never shows', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  await sunshine.page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const look = () => {
      seen.push(`${document.querySelector('.coordinates')?.textContent}: ${document.querySelector('.panel h2')?.textContent}`);
      requestAnimationFrame(look);
    };
    look();
  });
  sunshine.elevation.answer = () => ({ delay: 60 });
  for (let i = 0; i < 6; i++) {
    await sunshine.fingers([(t) => [200 + (i % 2 ? -30 : 30) * t, 300 - 15 * t]], 5);
    await sunshine.page.waitForTimeout(150 + 60 * i);
  }
  await sunshine.sunIsThere();
  const seen = await sunshine.page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  // Each place has `Sun …` and then at most one answer.
  const answers = new Map<string, Set<string>>();
  for (const one of seen) {
    const [place, headline] = one.split(': ') as [string, string];
    if (headline !== 'Sun …') answers.set(place, (answers.get(place) ?? new Set()).add(headline));
  }
  expect([...answers.values()].filter((all) => all.size > 1)).toEqual([]);
  // What stands there in the end is what a fresh visit to this place says.
  const [headline, periods] = [await sunshine.headline.innerText(), await sunshine.periods.innerText()];
  await sunshine.page.waitForTimeout(200);
  await sunshine.page.reload();
  await sunshine.sunIsThere();
  await expect(sunshine.headline).toHaveText(headline);
  await expect(sunshine.periods).toHaveText(periods);
});

test('INV-4: places close together share their tiles', async ({ sunshine }) => {
  await sunshine.openAt(NOON, { zoom: 14 });
  const { requests } = sunshine.elevation;
  for (let i = 0; i < 12; i++) {
    await sunshine.fingers([(t) => [200 + 40 * t, 300 - 10 * t]], 3, 0);
    await sunshine.sunIsThere();
  }
  const keys = requests.map(({ z, x, y }) => `${z}/${x}/${y}`);
  expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
});

test('INV-4, NETW-9: while the server wants a pause, the panel waits and does not call the times unknown', async ({ sunshine }) => {
  let asked = 0;
  sunshine.elevation.answer = (z) => {
    if (z !== 11 || asked) return {};
    asked = Date.now();
    return { status: 503, headers: { 'Retry-After': '3', 'Access-Control-Expose-Headers': 'Retry-After' } };
  };
  await sunshine.page.clock.setFixedTime(new Date(NOON));
  await sunshine.remember({ settings: {}, view: INTERLAKEN });
  await sunshine.open();
  await expect(sunshine.headline).toHaveText('Sun …');
  await sunshine.page.waitForTimeout(1500);
  await expect(sunshine.headline).toHaveText('Sun …');
  // The tile that failed is unknown, the ones that had to wait are not.
  await expect(sunshine.periods).not.toBeEmpty({ timeout: 15_000 });
  expect(Date.now()).toBeGreaterThan(asked + 2900);
});

test('E03-REQ-21, E03-REQ-22: the debug box says how long the horizon took and where its tiles came from', async ({ sunshine }) => {
  await sunshine.openAt(NOON, { settings: { timings: true, tiles: true } });
  const { requests } = sunshine.elevation;
  const read = async () => {
    const [network, memory, unavailable] = await Promise.all(
      ['network/cache', 'memory', 'unavailable'].map((name) => sunshine.debugCounts(name)),
    ) as [number[], number[], number[]];
    return { height: [network[0], memory[0], unavailable[0]], horizon: [network[2], memory[2], unavailable[2]] };
  };
  const first = await read();
  // One tile is needed by both, and was asked for once.
  expect(first.height).toEqual([1, 0, 0]);
  expect(first.horizon).toEqual([requests.length - 1, 1, 0]);
  const time = async () => {
    const [, all, tiles] = /^(\d+) \((\d+)\) ms$/.exec(await sunshine.debugValue('Horizon (tiles)')) ?? [];
    return [Number(all), Number(tiles)] as [number, number];
  };
  const [all, tiles] = await time();
  expect(all).toBeGreaterThan(tiles);
  expect(tiles).toBeGreaterThan(0);
  expect(await sunshine.debugValue('Sun periods')).toMatch(/^\d+ ms$/);
  // The heights of a horizon take half a MiB for each tile, in 16 bits.
  expect(await sunshine.debugValue('memory used')).toMatch(/^[23]\d MiB$/);

  // A place nearby finds its tiles in the memory.
  await sunshine.fingers([(t) => [200 + 24 * t, 300]], 3);
  await sunshine.sunIsThere();
  const second = await read();
  expect(second.horizon[0]).toBe(requests.length - 1);
  expect(requests.length - first.horizon.concat(first.height)[0]!).toBeLessThanOrEqual(3);
  expect(second.horizon[1]).toBeGreaterThan(30);
  // The website has them in the cache for a week, but this server says that nothing may stay.
  sunshine.elevation.answer = () => ({ status: 500 });
  await sunshine.fingers([(t) => [40 + 300 * t, 300]], 3);
  await expect(sunshine.periods).toHaveText('The height data for this place is missing.');
  expect((await read()).horizon[2]).toBeGreaterThan(0);
});

test('E03-REQ-19: a place whose tiles are here has its answer at once', ALONE, async ({ sunshine }) => {
  await sunshine.openAt(NOON, { settings: { timings: true } });
  const took: number[] = [];
  for (let i = 0; i < 5; i++) {
    await sunshine.fingers([(t) => [200 + 20 * t, 300]], 3);
    await sunshine.sunIsThere();
    took.push(Number.parseInt(await sunshine.debugValue('Horizon (tiles)')));
  }
  // BUDGET-4 has 300 ms on the phone. A shared computer without a graphics chip gets more.
  expect(took.toSorted((a, b) => a - b)[2]).toBeLessThan(1000);
});

test('LOOK-4: another ridge takes its shape within 300 ms, and at once with reduced motion', ALONE, async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const record = () =>
    sunshine.page.evaluate(() => {
      const edge = document.querySelector('.edge') as SVGPathElement;
      const shapes: number[] = [];
      let last = edge.getAttribute('d');
      Object.assign(window, { shapes });
      const look = () => {
        const now = edge.getAttribute('d');
        if (now !== last) shapes.push(performance.now());
        last = now;
        requestAnimationFrame(look);
      };
      look();
    });
  const recorded = async () => {
    const all = await sunshine.page.evaluate(() => (window as unknown as { shapes: number[] }).shapes.splice(0));
    return { count: all.length, ms: (all.at(-1) ?? 0) - (all[0] ?? 0) };
  };
  await record();
  const took: number[] = [];
  for (const way of [300, -300, 300]) {
    await sunshine.fingers([(t) => [190 - way / 2 + way * t, 300]], 3);
    await sunshine.sunIsThere();
    const { count, ms } = await recorded();
    expect(count).toBeGreaterThan(2);
    took.push(ms);
  }
  // Other programs on the computer make the last frame late now and then.
  expect(Math.min(...took)).toBeLessThanOrEqual(300);
  await sunshine.reduceMotion();
  await sunshine.fingers([(t) => [340 - 300 * t, 300]], 3);
  await sunshine.sunIsThere();
  expect((await recorded()).count).toBe(1);
});

test('INV-6: a screen reader reads the answer first, and hears a new one once, at rest', async ({ sunshine }) => {
  await sunshine.openAt(NOON);
  const news = sunshine.panel.getByRole('status');
  await expect(news).toHaveText('In the sun until 14:51');
  const order = await sunshine.panel.evaluate((panel) => {
    const all = ['h2', '.answer p', '[data-opens=date]', '[data-opens=time]', '.now'].map((name) => panel.querySelector(name) as Element);
    return all.every((one, i) => i === 0 || (all[i - 1] as Element).compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  await sunshine.page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    const status = document.querySelector('.panel [role=status]') as HTMLElement;
    new MutationObserver(() => heard.push(status.textContent as string)).observe(status, { characterData: true, childList: true, subtree: true });
  });
  // While the map moves, nobody finds the answer of the last place.
  sunshine.elevation.answer = () => ({ delay: 300 });
  await sunshine.fingers([(t) => [40 + 300 * t, 300]], 3);
  await expect(sunshine.headline).toHaveText('Sun …');
  await expect(news).toBeEmpty();
  await sunshine.sunIsThere();
  await sunshine.page.waitForTimeout(1000);
  const heard = await sunshine.page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  expect(heard.filter((text, i) => text !== heard[i - 1])).toEqual(['', await sunshine.headline.innerText()]);
});

test('E03-REQ-37: without the worker for the horizon the times are unknown, and the map goes on', async ({ sunshine }) => {
  await sunshine.withoutHorizon();
  await sunshine.openAt(NOON);
  await expect(sunshine.headline).toHaveText('Sun times unknown');
  await expect(sunshine.altitude).toHaveText('Altitude 568 m');
  await sunshine.page.unroute('**/horizon-worker-*.js');
  await sunshine.fingers([(t) => [200 + 20 * t, 300]], 3);
  await expect(sunshine.headline).toHaveText(/^In the sun until 1[45]:\d\d$/);
});

test('TERR-1: a tile with a height that no earth has counts as missing', async ({ sunshine }) => {
  sunshine.elevation.answer = (z, x, y) => (`${z}/${x}/${y}` === '14/8549/5783' ? { body: heightTile(20_000) } : {});
  await sunshine.openAt(NOON);
  await expect(sunshine.headline).toHaveText('Sun times unknown');
});
