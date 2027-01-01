import { tilePicture } from '../tile-picture.ts';
import { BrowserLocation, type Place } from './browser-location.ts';
import { colour, size, styles } from './design.ts';
import { CROSSHAIR, INTERLAKEN, type MapPage } from './map-page.ts';
import { ALONE, expect, test } from './test.ts';
import { boxOf, dress, overlap } from './windows.ts';

const NOON = '2025-12-21T11:00:00Z';
const NIGHT = '2025-12-21T23:00:00Z';

/** The words of POS-2 and SITE-5. */
const NOTICES = {
  off: 'Location access is off for Sunshine.',
  switchedOff: 'Location is switched off.',
  approximate: 'Approximate location only. Allow precise location for your exact position.',
  none: 'Your browser gives no position right now.',
};

const MURREN: Place = { lat: 46.5592, lon: 7.8921 };
const MURREN_TEXT = '46.5592° N, 7.8921° E';
const START_TEXT = '46.6863° N, 7.8632° E';

/** The place that Web Mercator shows so many pt to the east and to the south of the crosshair, worked out without the app. */
function besides({ lat, lon, zoom }: { lat: number; lon: number; zoom: number }, east: number, south: number): Place {
  const world = 512 * 2 ** zoom;
  const north = Math.asinh(Math.tan((lat * Math.PI) / 180)) - (south / world) * 2 * Math.PI;
  return { lat: (Math.atan(Math.sinh(north)) * 180) / Math.PI, lon: lon + (east / world) * 360 };
}

/** The map at Interlaken, with a browser whose location the test makes up. */
async function open(
  sunshine: MapPage,
  state: 'granted' | 'prompt' | 'denied',
  { time = NOON, ...rest }: { time?: string; zoom?: number; settings?: Record<string, unknown> } = {},
): Promise<BrowserLocation> {
  const device = await BrowserLocation.of(sunshine.page, state);
  await sunshine.openAt(time, rest);
  return device;
}

/** The phone app with the access that its shell reports. */
async function openPhone(
  sunshine: MapPage,
  location: { access: string; isOn?: boolean },
  { startAt = 'Last view', isLaunch = true, isReadAloud = false, zoom = 13 } = {},
): Promise<void> {
  await sunshine.becomePhoneApp({ settings: { startAt } });
  await sunshine.page.addInitScript(
    ([said, launch, reads, view]) => {
      const all = window as unknown as Record<string, Record<string, unknown>>;
      all.sunshineLocation = { isOn: true, ...said };
      Object.assign(all.sunshineWindow as object, { isReadAloud: reads });
      Object.assign(all.sunshineStart as object, { isLaunch: launch, kept: JSON.stringify({ view }) });
    },
    [location, isLaunch, isReadAloud, { ...INTERLAKEN, zoom }] as const,
  );
  await sunshine.open();
  await expect(sunshine.coordinates).toHaveText(START_TEXT);
}
let lastTime = 0;
const fix = (place: Place) => ({ lat: place.lat, lon: place.lon, accuracyM: place.accuracy ?? 8, ageMs: 0, time: ++lastTime });

test.describe('POS-1: the button', () => {
  test('E06-REQ-01, E06-REQ-02, INV-6: it looks as DESIGN.md says in each state, and says it in words', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    const button = sunshine.location;
    const icon = () => button.locator('path').getAttribute('d');
    expect(await styles(button, ['background-color', 'box-shadow', 'border-radius'])).toEqual({
      'background-color': colour('paper'),
      'box-shadow': 'rgba(20, 32, 43, 0.28) 0px 1px 4px 0px',
      'border-radius': '9999px',
    });
    await expect(button).toHaveAccessibleDescription('Position not known');
    const idle = await icon();
    await button.click();
    await sunshine.locationIs('waiting');
    await expect(button).toHaveAccessibleDescription('Waiting for the position');
    expect(await icon()).toBe(idle);
    const pulse = await button.locator('svg').evaluate((svg) =>
      svg.getAnimations().map((one) => ({ ms: one.effect?.getTiming().duration, frames: (one.effect as KeyframeEffect).getKeyframes().map(({ opacity }) => opacity) })),
    );
    expect(pulse).toEqual([{ ms: 1600, frames: ['1', '0.25', '1'] }]);
    await sunshine.reduceMotion();
    expect(await styles(button.locator('svg'), ['opacity', 'animation-name'])).toEqual({ opacity: '0.4', 'animation-name': 'none' });
    await device.isAt(MURREN);
    await sunshine.locationIs('ready');
    await expect(button).toHaveAccessibleDescription('Position known');
    expect(await icon()).not.toBe(idle);
    expect(await styles(button.locator('svg'), ['opacity'])).toEqual({ opacity: '1' });
  });

  test('E06-REQ-03, E06-REQ-09, BUDGET-3: a tap goes to a known position with the next frame, and nothing else changes', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted', { zoom: 14.5, settings: { overlay: true } });
    await device.isAt(MURREN);
    await sunshine.locationIs('ready');
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
    const before = await sunshine.time.innerText();
    const text = await sunshine.location.evaluate(async (button: HTMLElement) => {
      button.click();
      await new Promise(requestAnimationFrame);
      return (document.querySelector('.coordinates') as HTMLElement).innerText;
    });
    expect(text).toBe(MURREN_TEXT);
    await expect(sunshine.time).toHaveText(before);
    await expect(sunshine.page.getByRole('switch', { name: 'Sun and shade' })).toHaveAttribute('aria-checked', 'true');
    expect(await sunshine.zoom()).toBeCloseTo(14.5, 1);
  });

  test('E06-REQ-02, E06-REQ-04, INV-6: with the keyboard alone, it waits, and the map goes there by itself', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted', { zoom: 9 });
    await sunshine.location.focus();
    await sunshine.page.keyboard.press('Enter');
    await sunshine.locationIs('waiting');
    await sunshine.page.waitForTimeout(1500);
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
    await device.isAt(MURREN);
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
    // Further out than sun and shade show (E06-REQ-08).
    expect(await sunshine.zoom()).toBeCloseTo(13, 1);
  });

  test('E06-REQ-04: a glide that has not ended when the button is tapped does not end the waiting', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    await sunshine.fingers([(t) => [300 - 200 * t, 400]], 6, 0);
    await sunshine.location.evaluate((button: HTMLElement) => button.click());
    await sunshine.rest();
    await sunshine.locationIs('waiting');
    await device.isAt(MURREN);
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
  });

  const moves: Record<string, (sunshine: MapPage) => Promise<unknown>> = {
    'a drag': (sunshine) => sunshine.fingers([(t) => [200 + 60 * t, 400]]),
    'a pinch': (sunshine) => sunshine.fingers([(t) => [195 - 50 - 20 * t, 346], (t) => [195 + 50 + 20 * t, 346]]),
    'a tap': async (sunshine) => {
      await sunshine.tap(200, 400);
      // It could be the first one of two.
      await sunshine.page.waitForTimeout(350);
    },
    'a double tap': async (sunshine) => {
      await sunshine.tap(200, 400);
      await sunshine.tap(200, 400);
    },
    'the wheel': async (sunshine) => {
      await sunshine.page.mouse.move(200, 400);
      await sunshine.page.mouse.wheel(0, 200);
    },
    'a chosen search result': async (sunshine) => {
      await sunshine.openSearch.click();
      await sunshine.searchFor('lau');
      await sunshine.entries.first().getByRole('button').click();
    },
  };
  for (const [name, move] of Object.entries(moves)) {
    test(`E06-REQ-06: ${name} ends the waiting and the correction, and the map stays with the user`, async ({ sunshine }) => {
      const device = await open(sunshine, 'granted');
      await sunshine.location.click();
      await sunshine.locationIs('waiting');
      await move(sunshine);
      await sunshine.rest();
      await sunshine.locationIs('idle');
      const place = await sunshine.coordinates.innerText();
      await device.isAt({ ...MURREN, accuracy: 800 });
      await sunshine.locationIs('ready');
      await expect(sunshine.coordinates).toHaveText(place);
      await sunshine.location.click();
      await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
      await move(sunshine);
      await sunshine.rest();
      const other = await sunshine.coordinates.innerText();
      await sunshine.page.waitForTimeout(700);
      await device.isAt({ lat: MURREN.lat + 0.01, lon: MURREN.lon });
      await sunshine.frames(2);
      await expect(sunshine.coordinates).toHaveText(other);
    });
  }

  test('E06-REQ-06: on a wide window, where the search covers no map, the choice of a result ends the waiting', async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width: 1280, height: 800 });
    const device = await open(sunshine, 'granted');
    await sunshine.location.click();
    await sunshine.openSearch.click();
    await sunshine.searchFor('lau');
    await sunshine.locationIs('waiting');
    await sunshine.entries.first().getByRole('button').click();
    await sunshine.locationIs('idle');
    // The search hides them until it is closed, and hidden text reads as empty.
    await expect(sunshine.coordinates).toBeVisible();
    const place = await sunshine.coordinates.innerText();
    await device.isAt(MURREN);
    await sunshine.locationIs('ready');
    await expect(sunshine.coordinates).toHaveText(place);
  });

  test('E06-REQ-06, VIEW-6: while a tap on the map waits for a second one, the last of tap, position and button counts', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    await sunshine.location.click();
    await sunshine.locationIs('waiting');
    await device.isHeard();
    /** All within the 300 ms: the page does it by itself. */
    const tapAnd = (then: 'a position' | 'the button') =>
      sunshine.page.evaluate(
        ([what, place]) => {
          const map = document.querySelector('.map') as HTMLElement;
          const options = { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, button: 0, clientX: 200, clientY: 446 };
          for (const type of ['pointerdown', 'pointerup']) map.dispatchEvent(new PointerEvent(type, options));
          if (what === 'the button') (document.querySelector('.open-location') as HTMLElement).click();
          else (window as unknown as { device: { report(place: unknown): void } }).device.report(place);
        },
        [then, MURREN] as const,
      );
    await tapAnd('a position');
    await sunshine.page.waitForTimeout(350);
    await sunshine.rest();
    const { lat, lon } = besides(INTERLAKEN, 200 - CROSSHAIR.x, 446 - CROSSHAIR.y);
    await expect(sunshine.coordinates).toHaveText(`${lat.toFixed(4)}° N, ${lon.toFixed(4)}° E`);
    await sunshine.locationIs('ready');
    await tapAnd('the button');
    await sunshine.page.waitForTimeout(350);
    await sunshine.rest();
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
  });

  test('E06-REQ-07, E06-REQ-24: a page over the map and the background end the waiting, and the browser is asked for nothing then', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    const comeBack = async () => {
      await sunshine.locationIs('idle');
      await device.isAt(MURREN);
      await sunshine.locationIs('ready');
      await expect(sunshine.coordinates).toHaveText(START_TEXT);
    };
    await sunshine.location.click();
    await sunshine.locationIs('waiting');
    await sunshine.settings.click();
    await expect(sunshine.front).toBeVisible();
    expect((await device.seen()).watches).toBe(0);
    await sunshine.back.click();
    await expect.poll(async () => (await device.seen()).watches).toBe(1);
    await comeBack();
    // Once more, from an old position.
    await sunshine.isSeen(false);
    expect((await device.seen()).watches).toBe(0);
    await sunshine.isSeen(true);
    await sunshine.locationIs('idle');
    await sunshine.location.click();
    await sunshine.locationIs('waiting');
    await sunshine.isSeen(false);
    await sunshine.isSeen(true);
    await comeBack();
    const { asked } = await device.seen();
    expect(asked.filter(({ what, isSeen }) => what !== 'stop' && !isSeen)).toEqual([]);
    // As exact as the device can, and nothing from before (POS-5).
    for (const { what, options } of asked) if (what !== 'stop') expect(options).toEqual({ enableHighAccuracy: true, maximumAge: 0 });
    // Nothing could end this one while the map is covered.
    expect(asked.filter(({ what }) => what === 'once')).toEqual([]);
  });

  test('E06-REQ-07, E06-REQ-24: beside the settings on a wide window it goes on waiting', async ({ sunshine }) => {
    await sunshine.page.setViewportSize({ width: 1280, height: 800 });
    const device = await open(sunshine, 'granted');
    await sunshine.location.click();
    await sunshine.settings.click();
    await expect(sunshine.front).toBeVisible();
    await sunshine.locationIs('waiting');
    expect((await device.seen()).watches).toBe(1);
    await device.isAt(MURREN);
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
  });
});

test('E06-REQ-05: the map corrects itself from a rough to an exact position, and then stays', async ({ sunshine }) => {
  const device = await open(sunshine, 'granted');
  await sunshine.location.click();
  await device.isAt({ lat: 46.57, lon: 7.9, accuracy: 800 });
  await expect(sunshine.coordinates).toHaveText('46.5700° N, 7.9000° E');
  // At most one position a second counts, and the last one of them.
  await device.isAt({ lat: 46.565, lon: 7.895, accuracy: 300 });
  await device.isAt({ ...MURREN, accuracy: 20 });
  await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
  await sunshine.page.waitForTimeout(1100);
  await device.isAt({ lat: 46.56, lon: 7.893, accuracy: 5 });
  await sunshine.frames(3);
  await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
});

test.describe('POS-2, SITE-5: access in the browser', () => {
  test('E06-REQ-10: nobody is asked without a tap', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt');
    await sunshine.isSeen(false);
    await sunshine.isSeen(true);
    await sunshine.settings.click();
    await sunshine.back.click();
    await sunshine.page.waitForTimeout(3000);
    expect(await device.seen()).toEqual({ dialogs: 0, watches: 0, asked: [] });
  });

  for (const isKept of [true, false]) {
    const says = isKept ? 'and says so' : 'without saying so, as Safari';
    test(`E06-REQ-12, E06-REQ-19: the browser allows it ${says}: the tap goes on, and the dot stays`, async ({ sunshine }) => {
      const device = await open(sunshine, 'prompt');
      await sunshine.location.click();
      await sunshine.locationIs('waiting');
      expect((await device.seen()).dialogs).toBe(1);
      await device.answer('granted', { isKept });
      await device.isAt(MURREN);
      await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
      // A page over the map, and back: the dot goes on without another tap or dialog.
      await sunshine.settings.click();
      await expect(sunshine.front).toBeVisible();
      await sunshine.back.click();
      await expect.poll(async () => (await device.seen()).watches).toBe(1);
      expect((await device.seen()).dialogs).toBe(1);
    });
  }

  test('E06-REQ-13: a refusal shows nothing, the next tap says so, and there is no way to settings', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt');
    await sunshine.location.click();
    await device.answer('denied');
    await sunshine.locationIs('idle');
    await sunshine.frames(3);
    await expect(sunshine.notice).toHaveCount(0);
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(NOTICES.off);
    await expect(sunshine.notice.getByRole('button')).toHaveCount(0);
    await sunshine.locationIs('idle');
    // Allowed in the browser's own settings, the dot comes, and the map stays until the next tap.
    await device.change('granted');
    await device.isAt(MURREN);
    await sunshine.locationIs('ready');
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
  });

  test('E06-REQ-13: a refusal from an earlier visit counts as one for good', async ({ sunshine }) => {
    const device = await open(sunshine, 'denied');
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(NOTICES.off);
    expect((await device.seen()).dialogs).toBe(0);
  });

  test('E06-REQ-13: a dialog that was only closed comes again', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt');
    await sunshine.location.click();
    await device.answer('prompt');
    await sunshine.locationIs('idle');
    await sunshine.location.click();
    await sunshine.locationIs('waiting');
    await expect(sunshine.notice).toHaveCount(0);
    expect((await device.seen()).dialogs).toBe(2);
    await device.answer('granted');
    await device.isAt(MURREN);
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
  });

  test('E06-REQ-13: a refusal in the dialog after one that was only closed shows nothing, either', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt');
    await sunshine.location.click();
    await device.answer('prompt');
    await sunshine.locationIs('idle');
    await sunshine.location.click();
    // Nobody is faster.
    await sunshine.page.waitForTimeout(1100);
    await device.answer('denied');
    await sunshine.locationIs('idle');
    await sunshine.frames(3);
    await expect(sunshine.notice).toHaveCount(0);
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(NOTICES.off);
  });

  test('E06-REQ-13: a browser that refuses by itself, but still says that it would ask', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt');
    await sunshine.location.click();
    await device.answer('denied', { isKept: false });
    await sunshine.locationIs('idle');
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(NOTICES.off);
    expect((await device.seen()).dialogs).toBe(1);
  });

  test('E06-REQ-15: a browser without a position says so after a tap, and never by itself', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    await device.hasNone();
    await sunshine.frames(3);
    await expect(sunshine.notice).toHaveCount(0);
    await sunshine.location.click();
    await device.hasNone();
    await expect(sunshine.notice).toHaveText(NOTICES.none);
    await sunshine.locationIs('idle');
    await device.isAt(MURREN);
    await sunshine.locationIs('ready');
  });

  test('E06-REQ-17: withdrawn while the map is visible, and while the button waits, it says nothing', async ({ sunshine }) => {
    sunshine.maps.answer = () => ({ body: tilePicture(1, 1, 1) });
    const device = await open(sunshine, 'granted');
    await device.isAt(besides(INTERLAKEN, 60, 0));
    await sunshine.locationIs('ready');
    await expect.poll(() => sunshine.colourAt(CROSSHAIR.x + 60, 346)).toEqual([212, 42, 32]);
    await device.change('prompt');
    await sunshine.locationIs('idle');
    await expect.poll(() => sunshine.colourAt(CROSSHAIR.x + 60, 346)).toEqual([88, 100, 86]);
    await device.change('granted');
    await sunshine.location.click();
    await sunshine.locationIs('waiting');
    await device.change('prompt');
    await sunshine.locationIs('idle');
    await expect(sunshine.notice).toHaveCount(0);
    await sunshine.location.click();
    expect((await device.seen()).dialogs).toBe(1);
  });
});

test.describe('POS-4: the dot', () => {
  /** One colour for all of the map, and what lies on it. */
  const GROUND = [88, 100, 86];
  const HERE = [212, 42, 32];
  const STALE = [138, 148, 158];
  const WHITE = [255, 255, 255];
  const mix = (tint: number[], share: number, under = GROUND) => under.map((part, i) => part * (1 - share) + (tint[i] as number) * share);

  /** The picture can be a few frames behind the page. */
  const expectColour = async (sunshine: MapPage, x: number, y: number, wanted: number[], what: string) => {
    const differs = async () => {
      const seen = await sunshine.colourAt(Math.floor(x), Math.floor(y));
      return seen.every((part, i) => Math.abs(part - (wanted[i] as number)) <= 4) ? null : `${seen} in place of ${wanted.map(Math.round)}`;
    };
    await expect.poll(differs, { message: what, timeout: 3000 }).toBeNull();
  };

  test.beforeEach(({ sunshine }) => {
    sunshine.maps.answer = () => ({ body: tilePicture(1, 1, 1) });
  });

  test('E06-REQ-19, E06-REQ-20: access from an earlier visit shows it without a tap, with a circle of its accuracy', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    // At zoom 13 and this latitude, 1 pt is 6.547 m: 200 m are 30.5 pt.
    const [x, y] = [CROSSHAIR.x + 100, CROSSHAIR.y - 60];
    await device.isAt({ ...besides(INTERLAKEN, 100, -60), accuracy: 200 });
    await sunshine.locationIs('ready');
    await sunshine.frames(2);
    await expectColour(sunshine, x, y, HERE, 'the middle');
    await expectColour(sunshine, x + 5.5, y, HERE, 'within 7 pt');
    await expectColour(sunshine, x - 8, y, WHITE, 'its white edge');
    await expectColour(sunshine, x, y + 15, mix(HERE, 0.08), 'the circle');
    await expectColour(sunshine, x + 28, y, mix(HERE, 0.08), 'the circle, near its edge');
    await expectColour(sunshine, x + 33, y, GROUND, 'outside');
    // The edge of 1.5 pt lies between them.
    const edge = await Promise.all([29, 30].map((pt) => sunshine.colourAt(Math.floor(x + pt), Math.floor(y))));
    expect(Math.max(...edge.map(([red]) => red as number))).toBeGreaterThan(130);
  });

  for (const [accuracy, circle] of [[5, false], [2000, true], [50_000, true]] as const) {
    test(`E06-REQ-20: an accuracy of ${accuracy} m`, async ({ sunshine }) => {
      const device = await open(sunshine, 'granted');
      await device.isAt({ ...besides(INTERLAKEN, -100, 0), accuracy });
      await sunshine.locationIs('ready');
      await sunshine.frames(2);
      const [x, y] = [CROSSHAIR.x - 100, CROSSHAIR.y];
      await expectColour(sunshine, x, y, HERE, 'the middle');
      // 2 km are 305 pt.
      for (const [dx, dy] of [[12, 0], [0, 100], [270, -60]] as const) {
        await expectColour(sunshine, x + dx, y + dy, circle ? mix(HERE, 0.08) : GROUND, `${dx}, ${dy}`);
      }
    });
  }

  test('E06-REQ-23, OVL-5: it lies over sun and shade, under the crosshair, and moves with the map', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted', { time: NIGHT, settings: { overlay: true } });
    const night = mix([0x3a, 0x64, 0x96], 0.6);
    await expect.poll(async () => (await sunshine.colourAt(20, 400)).map((part, i) => Math.abs(part - (night[i] as number)) <= 4)).toEqual([true, true, true]);
    await device.isAt(besides(INTERLAKEN, 80, 40));
    await sunshine.locationIs('ready');
    await sunshine.frames(2);
    await expectColour(sunshine, CROSSHAIR.x + 80, CROSSHAIR.y + 40, HERE, 'over the shade');
    // A drag that isn't over, and then a pinch.
    await sunshine.fingers([(t) => [300 - 130 * t, 200 + 60 * t]], 12, 0, 'pointermove');
    await sunshine.frames(3);
    await expectColour(sunshine, CROSSHAIR.x - 50, CROSSHAIR.y + 100, HERE, 'in the drag');
    await expectColour(sunshine, CROSSHAIR.x + 80, CROSSHAIR.y + 40, night, 'where it was');
    await sunshine.fingers([(t) => [170 + 130 * t, 260 - 60 * t]], 12, 80);
    await sunshine.rest();
    const { x, y } = CROSSHAIR;
    await sunshine.fingers([(t) => [x - 60 * 1.5 ** t, y], (t) => [x + 60 * 1.5 ** t, y]], 12, 0, 'pointermove');
    await sunshine.frames(3);
    await expectColour(sunshine, x + 120, y + 60, HERE, 'in the pinch');
    await sunshine.fingers([() => [x, y]], 0, 0);
    await sunshine.location.click();
    await sunshine.frames(3);
    // The ring of the crosshair, its halo and its dot are drawn over it.
    await expectColour(sunshine, x, y, [20, 32, 43], 'the crosshair');
    await expectColour(sunshine, x + 4, y, HERE, 'within the crosshair');
  });

  test('E06-REQ-21, E06-REQ-22: old after 30 s without a position, but a device that answers when asked keeps it fresh', async ({ sunshine }) => {
    await sunshine.page.clock.install({ time: new Date(NOON) });
    const device = await BrowserLocation.of(sunshine.page, 'granted');
    await sunshine.remember({ settings: {}, view: INTERLAKEN });
    await sunshine.open();
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
    const place = besides(INTERLAKEN, 100, 0);
    const seconds = async (count: number) => {
      for (let i = 0; i < count; i++) await sunshine.page.clock.runFor(1000);
      await sunshine.frames(2);
    };
    await device.isAt(place);
    await sunshine.locationIs('ready');
    await seconds(26);
    await expectColour(sunshine, CROSSHAIR.x + 100, CROSSHAIR.y, HERE, 'after 26 s');
    await seconds(5);
    await sunshine.locationIs('idle');
    await expectColour(sunshine, CROSSHAIR.x + 100, CROSSHAIR.y, STALE, 'after 31 s');
    await device.standsAt(place);
    await device.isAt(place);
    await sunshine.locationIs('ready');
    await seconds(60);
    await sunshine.locationIs('ready');
    // Old at once after the background, until a new one comes.
    await sunshine.isSeen(false);
    await sunshine.isSeen(true);
    await expect.poll(() => sunshine.colourAt(CROSSHAIR.x + 100, 346)).toEqual(HERE);
  });

  test('E06-REQ-21: after the background it is old until a new position comes', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    await device.isAt(besides(INTERLAKEN, 100, 0));
    await sunshine.locationIs('ready');
    await sunshine.isSeen(false);
    await sunshine.isSeen(true);
    await sunshine.locationIs('idle');
    await sunshine.frames(2);
    await expectColour(sunshine, CROSSHAIR.x + 100, CROSSHAIR.y, STALE, 'after the background');
  });

  test('AD-12: when the system takes the graphics from the page, it is there again', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted');
    await device.isAt(besides(INTERLAKEN, 100, 0));
    await sunshine.locationIs('ready');
    await sunshine.page.locator('.map canvas').evaluate(async (canvas: HTMLCanvasElement) => {
      const lost = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      if (!lost) throw new Error('The graphics can’t be taken away');
      lost.loseContext();
      await new Promise((resolve) => setTimeout(resolve, 300));
      lost.restoreContext();
    });
    await expect.poll(() => sunshine.colourAt(CROSSHAIR.x + 100, 346)).toEqual(HERE);
  });
});

test.describe('POS-3: notices', () => {
  test('E06-REQ-18: the newer one takes the place of the older, blocks nothing, and is gone after 8 s', async ({ sunshine }) => {
    await openPhone(sunshine, { access: 'precise', isOn: false });
    await sunshine.location.click();
    const [first] = await Promise.all([sunshine.page.evaluate(() => performance.now()), expect(sunshine.notice).toHaveText(`${NOTICES.switchedOff}Settings`)]);
    await sunshine.shellSays('sunshineLocation', { access: 'approximate', isOn: true });
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(NOTICES.approximate);
    await expect(sunshine.page.getByRole('status').filter({ hasText: NOTICES.approximate })).toBeVisible();
    // A drag that begins on it moves the map.
    const { x, y } = await boxOf(sunshine.notice);
    await sunshine.page.mouse.move(x + 20, y + 20);
    await sunshine.page.mouse.down();
    await sunshine.page.mouse.move(x + 120, y + 20, { steps: 4 });
    await sunshine.page.mouse.up();
    await expect(sunshine.coordinates).not.toHaveText(START_TEXT);
    await expect(sunshine.notice).toHaveCount(0, { timeout: 12_000 });
    expect((await sunshine.page.evaluate(() => performance.now())) - first).toBeGreaterThan(8000);
  });

  test('E06-REQ-18, INV-6: with a screen reader it stays until the user acts', async ({ sunshine }) => {
    await openPhone(sunshine, { access: 'precise', isOn: false }, { isReadAloud: true });
    await sunshine.location.click();
    await sunshine.page.waitForTimeout(9000);
    await expect(sunshine.notice).toBeVisible();
    // The next tap has it read out once more: a screen reader says what is new in the line.
    await sunshine.notice.evaluate((notice) => Object.assign(window, { read: notice }));
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(`${NOTICES.switchedOff}Settings`);
    expect(await sunshine.notice.evaluate((notice) => notice === (window as unknown as { read: Element }).read)).toBe(false);
    await sunshine.information.click();
    await expect(sunshine.notice).toHaveCount(0);
  });

  test('E06-REQ-18, INV-6: the same one again within 8 s is a new one, too', async ({ sunshine }) => {
    await open(sunshine, 'denied');
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(NOTICES.off);
    await sunshine.notice.evaluate((notice) => Object.assign(window, { read: notice }));
    await sunshine.location.click();
    await expect.poll(() => sunshine.notice.evaluate((notice) => notice === (window as unknown as { read: Element }).read)).toBe(false);
  });

  test('E06-REQ-13, E06-REQ-14: its action opens the settings of the app or of the location, and closes it', async ({ sunshine }) => {
    await openPhone(sunshine, { access: 'missing', isOn: false });
    const openSettings = sunshine.notice.getByRole('button', { name: 'Settings', exact: true });
    await sunshine.location.click();
    await expect(sunshine.notice).toHaveText(`${NOTICES.switchedOff}Settings`);
    const looks = await styles(openSettings, ['font-weight', 'font-size', 'color']);
    expect(looks).toEqual({ 'font-weight': '600', 'font-size': size('secondary', 'fontSize'), color: colour('ink') });
    await openSettings.click();
    await expect(sunshine.notice).toHaveCount(0);
    expect(await sunshine.told('sunshineAskLocation')).toEqual([]);
    await sunshine.shellSays('sunshineLocation', { isOn: true });
    await sunshine.location.click();
    expect(await sunshine.told('sunshineAskLocation')).toEqual(['']);
    await sunshine.shellSends('sunshinelocationasked', 'refused before');
    await expect(sunshine.notice).toHaveText(`${NOTICES.off}Settings`);
    // It can be tapped on the height of a finger.
    const box = await boxOf(openSettings);
    for (const y of [box.y + box.height / 2 - 23, box.y + box.height / 2 + 23]) {
      expect(await sunshine.page.evaluate(([left, top]) => document.elementFromPoint(left, top)?.textContent, [box.x + box.width / 2, y] as const)).toBe('Settings');
    }
    await openSettings.click();
    expect(await sunshine.told('sunshineOpenSettings')).toEqual(['location', 'app']);
  });

  for (const { width, height, percent, isOne } of [
    { width: 360, height: 640, percent: 100, isOne: true },
    { width: 390, height: 844, percent: 100, isOne: false },
    { width: 390, height: 844, percent: 200, isOne: true },
    { width: 1280, height: 800, percent: 100, isOne: false },
  ]) {
    test(`E06-REQ-18, E06-REQ-33, VIEW-10: beside the ones for offline and the overlay at ${width} × ${height} and ${percent} %`, async ({ sunshine }) => {
      await sunshine.page.setViewportSize({ width, height });
      const device = await BrowserLocation.of(sunshine.page, 'denied');
      await sunshine.openAt(NOON, { zoom: 9, settings: { overlay: true } });
      await dress(sunshine, [0, 0, 0], percent);
      await sunshine.location.click();
      const zoomIn = 'Zoom in to see sun and shade';
      const visible = async () => {
        await sunshine.frames(3);
        const all = await Promise.all((await sunshine.notice.all()).map(async (one) => ((await one.isVisible()) ? one.innerText() : '')));
        return all.filter(Boolean);
      };
      expect(await visible()).toEqual(isOne ? [NOTICES.off] : [NOTICES.off, zoomIn]);
      const crosshair = await boxOf(sunshine.page.locator('.crosshair'));
      if (height > 700) for (const one of await sunshine.notice.all()) if (await one.isVisible()) expect(overlap(await boxOf(one), crosshair)).toBe(false);
      await sunshine.goOffline();
      const offline = 'You are offline. Map tiles may be missing.';
      expect(await visible()).toEqual(isOne ? [offline, NOTICES.off] : [offline, NOTICES.off, zoomIn]);
      const isCut = await sunshine.notice.evaluateAll((all) => all.some((one) => one.scrollWidth > one.clientWidth + 1));
      expect(isCut).toBe(false);
      expect((await device.seen()).watches).toBe(0);
    });
  }
});

test.describe('the page and the shell of a phone app', () => {
  test('E06-REQ-11, E06-REQ-12, E06-REQ-16: it asks, watches while the map is visible, and goes to the approximate position', async ({ sunshine }) => {
    await openPhone(sunshine, { access: 'missing' }, { zoom: 9 });
    const told = () => sunshine.told('sunshinePosition');
    await sunshine.location.click();
    expect(await sunshine.told('sunshineAskLocation')).toEqual(['']);
    expect(await told()).toEqual([]);
    await sunshine.shellSays('sunshineLocation', { access: 'approximate' });
    await sunshine.shellSends('sunshinelocationasked', 'allowed');
    expect(await told()).toEqual(['watch']);
    await expect(sunshine.notice).toHaveText(NOTICES.approximate);
    await sunshine.locationIs('waiting');
    await sunshine.shellSends('sunshineposition', fix({ ...MURREN, accuracy: 2000 }));
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
    await sunshine.settings.click();
    await expect.poll(told).toEqual(['watch', 'stop']);
    await sunshine.shellSends('sunshineposition', fix({ lat: 46.6, lon: 7.9 }));
    await sunshine.page.evaluate(() => dispatchEvent(new Event('sunshineback')));
    await expect.poll(told).toEqual(['watch', 'stop', 'watch']);
    // The position under the page didn't count.
    await sunshine.location.click();
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
    await sunshine.isSeen(false);
    await sunshine.isSeen(true);
    await sunshine.location.click();
    await expect.poll(told).toEqual(['watch', 'stop', 'watch', 'stop', 'watch', 'again']);
  });

  test('E06-REQ-31, INV-5: the position is told to nobody, and kept only as the last view after a tap', async ({ sunshine }) => {
    await openPhone(sunshine, { access: 'precise' });
    // The last digits show the position in every way to write it, but not that of a tile.
    const secret = { lat: 46.559_273_1, lon: 7.892_184_9 };
    const all = () => sunshine.page.evaluate(() => JSON.stringify([(window as unknown as { told: unknown }).told, { ...localStorage }, document.body.innerHTML]));
    await sunshine.shellSends('sunshineposition', fix(secret));
    await sunshine.locationIs('ready');
    await sunshine.page.waitForTimeout(300);
    expect(await all()).not.toMatch(/46\.559|7\.892/);
    await sunshine.location.click();
    await expect(sunshine.coordinates).toHaveText('46.5593° N, 7.8922° E');
    await expect.poll(async () => (await sunshine.told('sunshineState')).at(-1)).toContain('46.5592731');
    const states = (await sunshine.told('sunshineState')).length;
    expect(states).toBeGreaterThan(0);
    await sunshine.tilesArrive();
    expect(sunshine.others).toEqual([]);
    expect((await all()).match(/46\.5592731/g)?.length).toBeLessThanOrEqual(states);
  });
});

test.describe('VIEW-9: Start at My location', () => {
  const settings = { startAt: 'My location' };

  test('E06-REQ-27, E06-REQ-05, E06-REQ-08: a launch opens the last view, waits, goes there and corrects itself', async ({ sunshine }) => {
    const device = await open(sunshine, 'granted', { zoom: 9, settings });
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
    await sunshine.locationIs('waiting');
    await device.isAt({ lat: 46.57, lon: 7.9, accuracy: 800 });
    await expect(sunshine.coordinates).toHaveText('46.5700° N, 7.9000° E');
    await sunshine.page.waitForTimeout(1100);
    await device.isAt(MURREN);
    await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
    expect(await sunshine.zoom()).toBeCloseTo(13, 1);
  });

  test('E06-REQ-28: without access it stays at the last view, silently', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt', { settings });
    await sunshine.locationIs('idle');
    await sunshine.page.waitForTimeout(1000);
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
    await expect(sunshine.notice).toHaveCount(0);
    expect(await device.seen()).toEqual({ dialogs: 0, watches: 0, asked: [] });
  });

  for (const [name, options, state] of [
    ['a return', { startAt: 'My location', isLaunch: false }, 'idle'],
    ['a launch with `Last view`', { startAt: 'Last view' }, 'idle'],
    ['a launch with `My location`', { startAt: 'My location' }, 'waiting'],
  ] as const) {
    test(`E06-REQ-27: in a phone app, after ${name} the button is ${state}`, async ({ sunshine }) => {
      await openPhone(sunshine, { access: 'precise' }, options);
      await sunshine.locationIs(state);
    });
  }

  test('E06-REQ-29, E06-REQ-30: the choice asks where access is missing, stays, and a note says what is missing', async ({ sunshine }) => {
    const device = await open(sunshine, 'prompt');
    const NOTE = 'Location access is off: the map opens at the last view.';
    await sunshine.settings.click();
    const entry = sunshine.entry('Start at');
    await entry.click();
    await expect(sunshine.page.getByRole('radio')).toHaveText(['Last view', 'My location', 'Alps overview']);
    await sunshine.page.getByRole('radio', { name: 'My location' }).click();
    await expect(entry).toHaveText(`Start atMy location${NOTE}`);
    const note = entry.locator('small').nth(1);
    expect(await styles(note, ['font-size', 'color'])).toEqual({ 'font-size': size('secondary', 'fontSize'), color: colour('slate') });
    expect((await device.seen()).dialogs).toBe(1);
    await device.answer('denied');
    await expect(entry).toHaveText(`Start atMy location${NOTE}`);
    // Chosen again, it asks again where the browser still would.
    await device.change('prompt');
    await entry.click();
    await sunshine.page.getByRole('radio', { name: 'My location' }).click();
    expect((await device.seen()).dialogs).toBe(2);
    await device.answer('granted');
    await expect(entry).toHaveText('Start atMy location');
    // Under a page, the browser is asked for nothing more.
    await expect.poll(async () => (await device.seen()).watches).toBe(0);
    await device.change('prompt');
    await expect(entry).toHaveText(`Start atMy location${NOTE}`);
    await sunshine.back.click();
    await expect(sunshine.notice).toHaveCount(0);
    await expect(sunshine.coordinates).toHaveText(START_TEXT);
  });
});

test('SITE-5: with the browser’s own geolocation, a tap goes there, and the next visit shows the dot without a tap', async ({ sunshine, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: MURREN.lat, longitude: MURREN.lon, accuracy: 12 });
  await sunshine.openAt(NOON);
  await sunshine.location.click();
  await expect(sunshine.coordinates).toHaveText(MURREN_TEXT);
  await sunshine.locationIs('ready');
  await sunshine.rest();
  await sunshine.page.reload();
  await sunshine.locationIs('ready');
  await context.setGeolocation({ latitude: 46.6, longitude: 7.9, accuracy: 12 });
  await sunshine.page.waitForTimeout(1500);
  await sunshine.location.click();
  await expect(sunshine.coordinates).toHaveText('46.6000° N, 7.9000° E');
});

test('E06-REQ-34, INV-3: no pause of more than 100 ms while positions arrive and the map and the sun are dragged', ALONE, async ({ sunshine }) => {
  const device = await open(sunshine, 'granted', { settings: { timings: true, overlay: true } });
  await sunshine.page.waitForTimeout(2000);
  const pause = await sunshine.quietestPause(async (round) => {
    await sunshine.page.evaluate((from) => {
      const { device: one } = window as unknown as { device: { report(place: Place): void } };
      for (let i = 0; i < 20; i++) setTimeout(() => one.report({ lat: from.lat + i / 5000, lon: from.lon, accuracy: 400 }), i * 100);
    }, INTERLAKEN);
    const way = round % 2 ? -1 : 1;
    await sunshine.fingers([(t) => [195 + way * 100 * (t - 0.5), 400]], 60);
    await sunshine.sun.focus();
    for (let i = 0; i < 10; i++) await sunshine.page.keyboard.press(way > 0 ? 'ArrowRight' : 'ArrowLeft');
  });
  expect(pause).toBeLessThanOrEqual(100);
  expect((await device.seen()).watches).toBe(1);
});
