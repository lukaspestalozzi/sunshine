// The steps of the device, the window and the lifecycle (openspec/STEPS.md 6.1 step 2, 6.6, D5.5): the time
// zone (2), the window (44, 45), the text size (46), the input (47), the settings (48), the language (49), the
// wake lock (50), background, foreground and the screen (55 to 57), the display's density (210) and the
// browser engine (216). Package 08. The world's side is `tests/harness/device.ts`; the stand-ins are
// `tests/harness/page/visibility.ts` and `page/wake-lock.ts`.
//
// Each definition changes the device once; the runner waits for idle and adds the settle second where the
// row gives σ (44, 45). What the app does in answer is the app's.

import type { Setting } from '../harness/device.ts';
import { alternatives, arg, insets, num, optionals, text, whole, zone } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';

// 2: the device's time zone is {zone}
// Before the first launch: the zone the app starts in, and so the zone of the scenario's start (4.1). Later: the
// device's zone changes now; the running app keeps its own until it returns to the front (step 56, or the screen
// turning on with the app in front) or is launched again (CLOCK-1). Chromium sets the zone by CDP on every page
// of the app; Firefox and WebKit take it from the browser context, so there the step stands before the context
// is made (before the first launch and any page of the scenario), and a later change fails (D5.5, D9 gap 11).
defineStep(2, async (world, call) => {
  await world.device.setZone(zone(arg(call, 'zone')));
});

// 44: the window is {n} × {n} pt( with the insets {insets})
// The size in pt is the viewport in CSS px (1 px per pt unless step 210 says otherwise), whole numbers from 1.
// Insets are the CSS safe-area insets, `env(safe-area-inset-*)`, by CDP; without insets the window has none.
// Before the launch: the window the app starts in; while the app runs, a change of the window (VIEW-4).
// Chromium only (D5.5): the insets need CDP.
defineStep(
  44,
  async (world, call) => {
    const width = whole(arg(call, 'n', 0));
    const height = whole(arg(call, 'n', 1));
    const withInsets = optionals(call)[0] === true;
    await world.device.setWindow(width, height, withInsets ? insets(arg(call, 'insets')) : undefined);
  },
  { engines: ['chromium'] },
);

// 45: the device is rotated to portrait/landscape
// Width and height swap; the insets turn with the device: to landscape a quarter turn anticlockwise (the
// portrait top inset becomes the left one), to portrait back. A window wider than high is landscape, any other
// portrait; a rotation to the orientation that the window has already changes nothing. Before the launch it sets
// the window the app starts in. Chromium only, as step 44 (D5.5).
defineStep(
  45,
  async (world, call) => {
    await world.device.rotate(alternatives(call)[0] as 'portrait' | 'landscape');
  },
  { engines: ['chromium'] },
);

// 46: the text size is {n} %
// The browser's font size setting (SITE-6, D9 gap 8): CDP `Page.setFontSizes` with the standard size
// 16 px × n / 100, on every page of the app; while the app runs it changes at once. Chromium only (D5.5).
defineStep(
  46,
  async (world, call) => {
    await world.device.setTextSize(num(arg(call, 'n')));
  },
  { engines: ['chromium'] },
);

// 47: the user uses a mouse and keyboard
// A browser context without touch (`hasTouch: false`); pointer steps then use the mouse (SITE-4). Before the
// scenario's browser context is made only: the step fails after it.
defineStep(47, async (world) => {
  world.device.useMouse();
});

// 48: the device's {setting} is on/off
// Reduce motion and dark mode: `prefers-reduced-motion` and `prefers-color-scheme` of the page, at any time.
// The 12-hour clock: the browser has no clock setting apart from its locale (D5.5), so the locale gets the
// Unicode extension of the hour cycle, `-u-hc-h12` when on and `-u-hc-h23` when off; without step 48 the
// language's own convention holds (en-US: 12 hours). It stands before the browser context is made. A screen
// reader is a setting of the apps only (3.3): the step fails on the web.
defineStep(48, async (world, call) => {
  await world.device.setSetting(arg(call, 'setting') as Setting, alternatives(call)[0] === 'on');
});

// 49: the device's language is {text}
// The browser's locale (D5.5): `<language> (<region>)` by their English names, as `German (Switzerland)` for
// `de-CH`; with the hour cycle of step 48 if that stands. Before the browser context is made only.
defineStep(49, async (world, call) => {
  world.device.setLanguage(text(arg(call, 'text')));
});

// 50: the browser offers no screen wake lock
// The wake lock stand-in removes `navigator.wakeLock` (and `WakeLock`, `WakeLockSentinel`) from the next page
// load of the scenario on (CFG-2). A browser's interfaces are those of its page load: the step stands while the
// app is not running.
defineStep(50, async (world) => {
  world.device.offerNoWakeLock();
});

// 55: the app goes to the background
// The page becomes hidden (SITE-3): `document.visibilityState` is `hidden` and `visibilitychange` fires; a held
// wake lock is released, as browsers do. Needs the running app in the foreground.
defineStep(55, async (world) => {
  await world.device.setForeground(false);
});

// 56: the app returns to the foreground
// The page is shown again: `visible` and `visibilitychange`. The app takes the device's zone now (CLOCK-1).
// Needs the running app in the background, with the screen on.
defineStep(56, async (world) => {
  await world.device.setForeground(true);
});

// 57: the screen turns off/on
// Off: the page becomes hidden as in step 55; on: it is visible again unless the app is in the background (then
// the app takes the device's zone, as at a return). Needs the running app; the screen must be in the other state.
defineStep(57, async (world, call) => {
  await world.device.setScreen(alternatives(call)[0] === 'on');
});

// 210: the display has {n} pixels per pt
// `devicePixelRatio`: the browser context's `deviceScaleFactor`; the window's size in pt stays. Before the
// browser context is made only.
defineStep(210, async (world, call) => {
  world.device.setPixelsPerPt(num(arg(call, 'n')));
});

// 216: the browser is {text}
// The runner starts the engine by the scenario's tag (2.7); the step checks that the engine is the one named:
// `Chromium`, `Firefox` or `WebKit`. It stands before the launch.
const ENGINES = { Chromium: 'chromium', Firefox: 'firefox', WebKit: 'webkit' } as const;
defineStep(216, async (world, call) => {
  const name = text(arg(call, 'text'));
  const engine = ENGINES[name as keyof typeof ENGINES];
  if (engine === undefined)
    throw new Error(`\`${name}\` is no browser engine of step 216: Chromium, Firefox or WebKit`);
  if (world.load > 0) throw new Error('the browser is named before the launch (step 216)');
  if (world.engine !== engine) {
    throw new Error(
      `the scenario runs in ${world.engine}, not in ${name}: the runner starts the engine by its tag (2.7)`,
    );
  }
});
