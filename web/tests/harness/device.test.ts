import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import {
  createDevice,
  DEFAULT_DEVICE_WINDOW,
  fontSizePx,
  languageTag,
  localeOf,
  orientationOf,
  rotated,
} from './device.ts';
import type { Engine } from './registry.ts';
import type { World } from './world.ts';

/** A world with what the device uses of it; `calls` records what reached the page and the CDP session. */
function fakeWorld(engine: Engine = 'chromium') {
  const calls: unknown[][] = [];
  const state = { hasContext: false, running: false, load: 0 };
  const page = {
    setViewportSize: async (size: unknown) => {
      calls.push(['viewport', size]);
    },
    emulateMedia: async (media: unknown) => {
      calls.push(['media', media]);
    },
    evaluate: async (_fn: unknown, arg: unknown) => {
      calls.push(['evaluate', arg]);
    },
  };
  const world = {
    engine,
    get hasContext() {
      return state.hasContext;
    },
    get running() {
      return state.running;
    },
    get load() {
      return state.load;
    },
    get page() {
      if (!state.running) throw new Error('the app is not running');
      return page;
    },
    cdp: {
      session: (what: string) => {
        if (engine !== 'chromium') throw new Error(`${what} is available in Chromium only`);
        return {
          send: async (method: string, params: unknown) => {
            calls.push([method, params]);
            return {};
          },
        };
      },
    },
  };
  const device = createDevice(world as unknown as World);
  const launch = async () => {
    device.contextOptions?.();
    state.hasContext = true;
    await device.beforeLoad?.();
    await device.pageMade?.(page as unknown as Page);
    state.running = true;
    state.load++;
    device.appStarted();
  };
  return { device, calls, state, launch };
}

test('the text size is the browser font size of 16 px scaled', () => {
  assert.equal(fontSizePx(100), 16);
  assert.equal(fontSizePx(200), 32);
  assert.equal(fontSizePx(150), 24);
});

test('a rotation swaps the sides and turns the insets a quarter turn, and back', () => {
  const portrait = { width: 400, height: 850, insets: { top: 47, bottom: 34, left: 1, right: 2 } };
  assert.equal(orientationOf(400, 850), 'portrait');
  assert.equal(orientationOf(850, 400), 'landscape');
  assert.equal(orientationOf(500, 500), 'portrait');
  const landscape = rotated(portrait, 'landscape');
  assert.deepEqual(landscape, { width: 850, height: 400, insets: { left: 47, bottom: 1, right: 34, top: 2 } });
  assert.deepEqual(rotated(landscape, 'portrait'), portrait);
  assert.equal(rotated(portrait, 'portrait'), portrait);
  assert.equal(rotated(landscape, 'landscape'), landscape);
});

test('a language is named in English with its region', () => {
  assert.equal(languageTag('German (Switzerland)'), 'de-CH');
  assert.equal(languageTag('German (Germany)'), 'de-DE');
  assert.equal(languageTag('English (United States)'), 'en-US');
  assert.equal(languageTag('French (France)'), 'fr-FR');
  assert.equal(languageTag('English (United Kingdom)'), 'en-GB');
  assert.equal(languageTag('Italian'), 'it');
  assert.throws(() => languageTag('Klingon'), /no language/);
  assert.throws(() => languageTag('German (Atlantis)'), /no region/);
});

test("the locale carries the clock's hour cycle only where step 48 set it", () => {
  assert.equal(localeOf('en-US', null), 'en-US');
  assert.equal(localeOf('de-DE', true), 'de-DE-u-hc-h12');
  assert.equal(localeOf('en-US', false), 'en-US-u-hc-h23');
  for (const [locale, cycle] of [
    ['de-DE-u-hc-h12', 'h12'],
    ['en-US-u-hc-h23', 'h23'],
  ] as const) {
    assert.equal(new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle, cycle);
  }
});

test('the context has the defaults of 4.1; Chromium takes its zone by CDP', () => {
  const { device } = fakeWorld('chromium');
  assert.deepEqual(device.contextOptions?.(), {
    viewport: { width: 400, height: 850 },
    deviceScaleFactor: 1,
    hasTouch: true,
    locale: 'en-US',
    reducedMotion: 'no-preference',
    colorScheme: 'light',
  });
  assert.equal(fakeWorld('firefox').device.contextOptions?.().timezoneId, 'Europe/Zurich');
  assert.deepEqual(device.window, DEFAULT_DEVICE_WINDOW);
  assert.deepEqual(device.pageState?.(), { visibility: { visible: true }, wakeLock: { supported: true } });
});

test('what is set before the context reaches its options', async () => {
  const { device } = fakeWorld('webkit');
  device.useMouse();
  device.setLanguage('German (Germany)');
  await device.setSetting('12-hour clock', true);
  await device.setSetting('dark mode', true);
  await device.setSetting('reduce-motion setting', true);
  device.setPixelsPerPt(2);
  await device.setWindow(720, 450);
  await device.setZone('America/New_York');
  device.offerNoWakeLock();
  assert.deepEqual(device.contextOptions?.(), {
    viewport: { width: 720, height: 450 },
    deviceScaleFactor: 2,
    hasTouch: false,
    locale: 'de-DE-u-hc-h12',
    reducedMotion: 'reduce',
    colorScheme: 'dark',
    timezoneId: 'America/New_York',
  });
  assert.deepEqual(device.pageState?.().wakeLock, { supported: false });
});

test('the options of the context cannot change once it is made', async () => {
  const { device, state } = fakeWorld('firefox');
  device.contextOptions?.();
  state.hasContext = true;
  assert.throws(() => device.useMouse(), /step 47 stands before/);
  assert.throws(() => device.setLanguage('French (France)'), /step 49 stands before/);
  assert.throws(() => device.setPixelsPerPt(2), /step 210 stands before/);
  await assert.rejects(device.setSetting('12-hour clock', false), /step 48 stands before/);
  // Firefox and WebKit take the zone from the context only.
  await device.setZone('Europe/Zurich');
  await assert.rejects(device.setZone('Asia/Tokyo'), /Chromium only/);
  assert.equal(device.zone, 'Europe/Zurich');
});

test('a website cannot tell a screen reader; a zone and a window must be real', async () => {
  const { device } = fakeWorld();
  await assert.rejects(device.setSetting('screen reader', true), /apps only/);
  await assert.rejects(device.setZone('Mars/Olympus'), /no IANA time zone/);
  await assert.rejects(device.setWindow(0, 850), /whole number/);
  await assert.rejects(device.setWindow(400, 850.5), /whole number/);
  await assert.rejects(device.setTextSize(0), /above 0/);
  assert.throws(() => device.setPixelsPerPt(-1), /more than 0/);
});

test('in Chromium each page of the app gets the zone, the insets and the text size by CDP', async () => {
  const { device, calls, launch } = fakeWorld();
  await device.setZone('Asia/Tokyo');
  await device.setWindow(375, 667, { top: 47, bottom: 34, left: 0, right: 0 });
  await device.setTextSize(200);
  assert.equal(calls.length, 0);
  await launch();
  assert.deepEqual(calls, [
    ['viewport', { width: 375, height: 667 }],
    ['media', { reducedMotion: 'no-preference', colorScheme: 'light' }],
    ['Emulation.setTimezoneOverride', { timezoneId: 'Asia/Tokyo' }],
    [
      'Emulation.setSafeAreaInsetsOverride',
      { insets: { top: 47, topMax: 47, bottom: 34, bottomMax: 34, left: 0, leftMax: 0, right: 0, rightMax: 0 } },
    ],
    ['Page.setFontSizes', { fontSizes: { standard: 32 } }],
  ]);
  assert.equal(device.appZone, 'Asia/Tokyo');
});

test('while the app runs a change reaches its page at once', async () => {
  const { device, calls, launch } = fakeWorld();
  await launch();
  calls.length = 0;
  await device.setZone('America/New_York');
  await device.setTextSize(150);
  await device.setSetting('dark mode', true);
  await device.setWindow(720, 450, { top: 10, bottom: 0, left: 0, right: 0 });
  await device.rotate('portrait');
  await device.rotate('portrait');
  assert.deepEqual(calls, [
    ['Emulation.setTimezoneOverride', { timezoneId: 'America/New_York' }],
    ['Page.setFontSizes', { fontSizes: { standard: 24 } }],
    ['media', { reducedMotion: 'no-preference', colorScheme: 'dark' }],
    ['viewport', { width: 720, height: 450 }],
    [
      'Emulation.setSafeAreaInsetsOverride',
      { insets: { top: 10, topMax: 10, bottom: 0, bottomMax: 0, left: 0, leftMax: 0, right: 0, rightMax: 0 } },
    ],
    ['viewport', { width: 450, height: 720 }],
    [
      'Emulation.setSafeAreaInsetsOverride',
      { insets: { top: 0, topMax: 0, bottom: 0, bottomMax: 0, left: 0, leftMax: 0, right: 10, rightMax: 10 } },
    ],
  ]);
  // The running app keeps its zone until it returns to the front (CLOCK-1).
  assert.equal(device.zone, 'America/New_York');
  assert.equal(device.appZone, 'Europe/Zurich');
  assert.throws(() => device.offerNoWakeLock(), /not running/);
});

test('background, foreground and the screen make the page hidden or visible', async () => {
  const { device, calls, launch } = fakeWorld();
  await assert.rejects(device.setForeground(false), /needs the running app/);
  await launch();
  calls.length = 0;
  await assert.rejects(device.setForeground(true), /in the foreground already/);
  await device.setForeground(false);
  await device.setZone('Asia/Tokyo');
  await device.setScreen(false);
  await assert.rejects(device.setScreen(false), /off already/);
  await assert.rejects(device.setForeground(true), /turns it on/);
  await device.setScreen(true);
  assert.equal(device.appZone, 'Europe/Zurich');
  await device.setForeground(true);
  assert.equal(device.appZone, 'Asia/Tokyo');
  const visibilities = calls.filter((c) => c[0] === 'evaluate').map((c) => c[1]);
  assert.deepEqual(visibilities, [false, false, false, true]);
  // A launch or a reload is at the app in front, with the screen on.
  await device.setScreen(false);
  await device.beforeLoad?.();
  assert.equal(device.screenOn, true);
  assert.equal(device.foreground, true);
});
