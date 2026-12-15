// The device (openspec/STEPS.md 4.1 and 6.6, D5.5): its time zone, its window, its input, its settings,
// and the page's life in the foreground and the background. Package 08.
//
// What the device can change, and when (each as D5.5 says):
//
// | What                         | Mechanism                                                       | When                    |
// | ---------------------------- | --------------------------------------------------------------- | ----------------------- |
// | time zone (step 2)           | Chromium: CDP `Emulation.setTimezoneOverride` on every page of  | any time; after the     |
// |                              | the app and at once on the running one. Firefox, WebKit: the    | context is made only in |
// |                              | context's `timezoneId`.                                         | Chromium                |
// | window, insets (44, 45)      | the context's viewport and `page.setViewportSize`; insets by    | any time (Chromium)     |
// |                              | CDP `Emulation.setSafeAreaInsetsOverride`                       |                         |
// | text size (46)               | CDP `Page.setFontSizes`, `standard` = 16 px × percent / 100     | any time (Chromium)     |
// | mouse and keyboard (47)      | a context with `hasTouch: false`                                | before the context      |
// | reduce motion, dark mode (48)| the context's options and `page.emulateMedia`                   | any time                |
// | 12-hour clock (48), language | the context's `locale`: the language's tag, with the Unicode    | before the context      |
// | (49)                         | extension `-u-hc-h12` or `-u-hc-h23` once step 48 set the clock |                         |
// | no wake lock (50)            | the wake lock stand-in is removed at the next page load         | while the app is closed |
// | background, screen (55-57)   | the visibility stand-in                                         | while the app runs      |
// | pixels per pt (210)          | the context's `deviceScaleFactor`                               | before the context      |
//
// "Before the context" means before the scenario's browser context exists: it is made at the first page that
// the scenario opens, the app's or the harness's blank page (for example by a step that stores data before
// the launch). A step that can no longer take effect fails and says so; it is never ignored.

import type { BrowserContextOptions, Page } from '@playwright/test';
import type { VisibilityDriver } from './page/visibility.ts';
import type { WakeLockDriver, WakeLockEvent } from './page/wake-lock.ts';
import type { Insets } from './params.ts';
import { DEFAULT_ZONE } from './seed.ts';
import type { World, WorldPart } from './world.ts';

export type { Insets };

/** The settings of step 48 (3.3 `{setting}`). */
export type Setting = 'reduce-motion setting' | 'screen reader' | 'dark mode' | '12-hour clock';

/** The window in pt with its insets (step 44). */
export interface DeviceWindow {
  readonly width: number;
  readonly height: number;
  readonly insets: Insets;
}

/** 4.1: 400 × 850 pt, portrait, without insets. */
export const DEFAULT_DEVICE_WINDOW: DeviceWindow = {
  width: 400,
  height: 850,
  insets: { top: 0, bottom: 0, left: 0, right: 0 },
};

/** 4.1 and D5.5: the language English (United States). */
export const DEFAULT_LANGUAGE_TAG = 'en-US';

/** D5.5: the browser's default font size, which a text size of 100 % keeps. */
export const DEFAULT_FONT_PX = 16;

export interface Device extends WorldPart {
  /** The device's time zone now (step 2); `Europe/Zurich` by default (4.1). */
  readonly zone: string;
  /** The zone that the running app is in: the device's zone when the app last started or returned to the
   *  front (step 2, CLOCK-1); null while the app has not started. */
  readonly appZone: string | null;
  /** What a tap is made with: a touch, or the mouse after step 47. */
  readonly pointer: 'touch' | 'mouse';
  /** The window in pt with its insets (steps 44, 45). */
  readonly window: DeviceWindow;
  /** The text size in percent (step 46). */
  readonly textSize: number;
  /** The display's pixels per pt (step 210). */
  readonly pixelsPerPt: number;
  /** The browser's locale: the language's tag, with the clock's hour cycle once step 48 set it. */
  readonly locale: string;
  readonly reducedMotion: boolean;
  readonly darkMode: boolean;
  /** Whether the browser offers a screen wake lock (step 50). */
  readonly wakeLockOffered: boolean;
  /** False while the user has left the app (step 55) until it returns (step 56). */
  readonly foreground: boolean;
  /** False while the screen is off (step 57). */
  readonly screenOn: boolean;

  /** For the world: the app has started, so it takes the device's zone. */
  appStarted(): void;
  /** Step 2: before the first launch, the zone the app starts in; later, the device's zone changes now. */
  setZone(zone: string): Promise<void>;
  /** Step 47: pointer steps use the mouse; before the context only. */
  useMouse(): void;
  /** Step 44: the window in pt, with insets (none when not given); a change of the window when the app runs. */
  setWindow(width: number, height: number, insets?: Insets): Promise<void>;
  /** Step 45: width and height swap and the insets turn with the device; nothing changes when the window is
   *  in that orientation already. */
  rotate(to: 'portrait' | 'landscape'): Promise<void>;
  /** Step 46: the text size of the browser, in percent. */
  setTextSize(percent: number): Promise<void>;
  /** Step 48. */
  setSetting(setting: Setting, on: boolean): Promise<void>;
  /** Step 49: the language by its English name, as `German (Switzerland)`. */
  setLanguage(name: string): void;
  /** Step 50: the browser offers no screen wake lock from the next page load. */
  offerNoWakeLock(): void;
  /** Step 210: the display's density; before the context only. */
  setPixelsPerPt(n: number): void;
  /** Steps 55 and 56. */
  setForeground(foreground: boolean): Promise<void>;
  /** Step 57. */
  setScreen(on: boolean): Promise<void>;
  /** Whether the app's page is visible now, as the page reads `document.visibilityState` (step 162). */
  visible(): Promise<boolean>;
  /** The wake lock requests and releases of the app's page so far, and whether a lock is held now (step 161). */
  wakeLock(): Promise<{ readonly held: boolean; readonly log: readonly WakeLockEvent[] }>;
}

// --- arithmetic of the device, pure ----------------------------------------------------------------

/** D5.5: the browser's standard font size for a text size in percent. */
export function fontSizePx(percent: number): number {
  return (DEFAULT_FONT_PX * percent) / 100;
}

/** The orientation of a window: landscape when it is wider than high. */
export function orientationOf(width: number, height: number): 'portrait' | 'landscape' {
  return width > height ? 'landscape' : 'portrait';
}

/**
 * Step 45: the window after the device is rotated. A rotation to landscape turns the device a quarter turn
 * anticlockwise, so that the portrait top lies on the left: the top inset becomes the left one, the left the
 * bottom, the bottom the right and the right the top. A rotation to portrait turns it back. A window that is in
 * that orientation already stays as it is.
 */
export function rotated(window: DeviceWindow, to: 'portrait' | 'landscape'): DeviceWindow {
  if (orientationOf(window.width, window.height) === to) return window;
  const i = window.insets;
  const insets =
    to === 'landscape'
      ? { left: i.top, bottom: i.left, right: i.bottom, top: i.right }
      : { top: i.left, left: i.bottom, bottom: i.right, right: i.top };
  return { width: window.height, height: window.width, insets };
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

function codeByName(type: 'language' | 'region', name: string): string | null {
  const names = new Intl.DisplayNames(['en'], { type, fallback: 'none' });
  for (const a of LETTERS) {
    for (const b of LETTERS) {
      const code = type === 'language' ? `${a}${b}` : `${a}${b}`.toUpperCase();
      let shown: string | undefined;
      try {
        shown = names.of(code);
      } catch {
        shown = undefined;
      }
      // A name of a code that is no longer used is the name of its successor: the canonical code is taken
      // (`DD` becomes `DE`, `iw` becomes `he`).
      if (shown === name) {
        return type === 'language'
          ? (Intl.getCanonicalLocales(code)[0] as string)
          : (Intl.getCanonicalLocales(`und-${code}`)[0] as string).slice(4);
      }
    }
  }
  return null;
}

/**
 * Step 49: the BCP 47 tag of a language as the step names it: `<language>` or `<language> (<region>)`, the
 * names in English as `Intl.DisplayNames` gives them for the two-letter codes (`German (Switzerland)` is
 * `de-CH`). Throws for a name that is none.
 */
export function languageTag(name: string): string {
  const m = /^([^()]+?)(?: \(([^()]+)\))?$/.exec(name);
  const language = m === null ? null : codeByName('language', m[1] as string);
  if (m === null || language === null) {
    throw new Error(`"${name}" is no language that the definitions know: write it as \`German (Switzerland)\``);
  }
  if (m[2] === undefined) return language;
  const region = codeByName('region', m[2]);
  if (region === null) throw new Error(`"${m[2]}" in "${name}" is no region that the definitions know`);
  return `${language}-${region}`;
}

/** The browser's locale for a language's tag and the device's clock: the Unicode extension of the hour cycle
 *  says 12 or 24 hours where step 48 set the clock; without it the language's own convention holds. */
export function localeOf(tag: string, twelveHours: boolean | null): string {
  if (twelveHours === null) return tag;
  return `${tag}-u-hc-${twelveHours ? 'h12' : 'h23'}`;
}

// --- the part ----------------------------------------------------------------------------------------

export function createDevice(world: World): Device {
  let zone = DEFAULT_ZONE;
  let appZone: string | null = null;
  let pointer: 'touch' | 'mouse' = 'touch';
  let win: DeviceWindow = DEFAULT_DEVICE_WINDOW;
  let textSize = 100;
  let pixelsPerPt = 1;
  let languageTagNow = DEFAULT_LANGUAGE_TAG;
  let twelveHours: boolean | null = null;
  let reducedMotion = false;
  let darkMode = false;
  let wakeLockOffered = true;
  let foreground = true;
  let screenOn = true;
  /** The zone of the context, where the engine takes it from the context (Firefox, WebKit). */
  let contextZone: string | null = null;

  const beforeContext = (what: string, step: number): void => {
    if (world.hasContext) {
      throw new Error(
        `step ${step} stands before the scenario's browser context is made, as ${what} is an option of the ` +
          'context (D5.5): before the first launch and before any step that opens a page, such as one that stores data',
      );
    }
  };
  const running = (what: string): Page => {
    if (!world.running) throw new Error(`${what} needs the running app: no step has launched it, or it was closed`);
    return world.page;
  };
  const media = () =>
    ({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference', colorScheme: darkMode ? 'dark' : 'light' }) as const;
  const viewport = () => ({ width: win.width, height: win.height });
  const cdp = (what: string) => world.cdp.session(what);
  const sendInsets = async (): Promise<void> => {
    const { top, bottom, left, right } = win.insets;
    await cdp('the insets').send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top, topMax: top, bottom, bottomMax: bottom, left, leftMax: left, right, rightMax: right },
    });
  };
  const hasInsets = (): boolean => Object.values(win.insets).some((v) => v !== 0);
  const setVisible = async (page: Page): Promise<void> => {
    const visible = foreground && screenOn;
    await page.evaluate((v) => {
      const driver = window.__sunshineWorld?.visibility as VisibilityDriver | undefined;
      if (driver === undefined) throw new Error('the page has no visibility stand-in');
      driver.set(v);
    }, visible);
    // CLOCK-1: the app takes the device's zone again when it returns to the front.
    if (visible) appZone = zone;
  };

  return {
    get zone() {
      return zone;
    },
    get appZone() {
      return appZone;
    },
    get pointer() {
      return pointer;
    },
    get window() {
      return win;
    },
    get textSize() {
      return textSize;
    },
    get pixelsPerPt() {
      return pixelsPerPt;
    },
    get locale() {
      return localeOf(languageTagNow, twelveHours);
    },
    get reducedMotion() {
      return reducedMotion;
    },
    get darkMode() {
      return darkMode;
    },
    get wakeLockOffered() {
      return wakeLockOffered;
    },
    get foreground() {
      return foreground;
    },
    get screenOn() {
      return screenOn;
    },

    appStarted() {
      appZone = zone;
    },

    async setZone(next) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: next });
      } catch {
        throw new Error(`\`${next}\` is no IANA time zone`);
      }
      if (world.engine !== 'chromium' && contextZone !== null && contextZone !== next) {
        // D5.5, D9 gap 11: Firefox and WebKit take the zone from the context only.
        throw new Error(
          `a change of the time zone after the browser context is made is available in Chromium only (D5.5), not in ${world.engine}`,
        );
      }
      zone = next;
      // The device's zone changes now; the running app keeps its own until it returns to the front (step 56)
      // or is launched again: that is the app's to do (CLOCK-1).
      if (world.running && world.engine === 'chromium') {
        await cdp('a change of the time zone').send('Emulation.setTimezoneOverride', { timezoneId: zone });
      }
    },

    useMouse() {
      beforeContext('the mouse and keyboard', 47);
      pointer = 'mouse';
    },

    async setWindow(width, height, insets) {
      for (const [side, n] of [
        ['width', width],
        ['height', height],
      ] as const) {
        if (!Number.isInteger(n) || n < 1) throw new Error(`the window's ${side} is a whole number of pt from 1: ${n}`);
      }
      const next: DeviceWindow = { width, height, insets: insets ?? DEFAULT_DEVICE_WINDOW.insets };
      for (const [side, n] of Object.entries(next.insets)) {
        if (!(n >= 0)) throw new Error(`the ${side} inset is no size: ${n}`);
      }
      const hadInsets = hasInsets();
      win = next;
      if (!world.running) return;
      const page = world.page;
      await page.setViewportSize(viewport());
      if (hadInsets || hasInsets()) await sendInsets();
    },

    async rotate(to) {
      const hadInsets = hasInsets();
      const next = rotated(win, to);
      if (next === win) return;
      win = next;
      if (!world.running) return;
      await world.page.setViewportSize(viewport());
      if (hadInsets) await sendInsets();
    },

    async setTextSize(percent) {
      if (!(percent > 0)) throw new Error(`a text size is a percentage above 0: ${percent}`);
      textSize = percent;
      if (world.running) {
        await cdp('the text size').send('Page.setFontSizes', { fontSizes: { standard: fontSizePx(textSize) } });
      }
    },

    async setSetting(setting, on) {
      if (setting === 'screen reader') {
        // 3.3: whether a screen reader runs is told only where the platform can tell, which a website cannot.
        throw new Error('a website cannot tell whether a screen reader runs: the setting is for the apps only (3.3)');
      }
      if (setting === '12-hour clock') {
        // D5.5: a browser has no clock setting apart from its locale.
        beforeContext("the device's clock", 48);
        twelveHours = on;
        return;
      }
      if (setting === 'reduce-motion setting') reducedMotion = on;
      else if (setting === 'dark mode') darkMode = on;
      else throw new Error(`"${setting}" is no setting of step 48`);
      if (world.running) await world.page.emulateMedia(media());
    },

    setLanguage(name) {
      const tag = languageTag(name);
      beforeContext("the device's language", 49);
      languageTagNow = tag;
    },

    offerNoWakeLock() {
      if (world.running) {
        throw new Error(
          "the browser's interfaces are those of its page loads: step 50 stands while the app is not running",
        );
      }
      wakeLockOffered = false;
    },

    setPixelsPerPt(n) {
      if (!(n > 0)) throw new Error(`a display has more than 0 pixels per pt: ${n}`);
      beforeContext("the display's density", 210);
      pixelsPerPt = n;
    },

    async setForeground(next) {
      const page = running(next ? 'a return to the foreground' : 'going to the background');
      if (next === foreground) {
        throw new Error(next ? 'the app is in the foreground already' : 'the app is in the background already');
      }
      if (next && !screenOn) throw new Error('the screen is off: the user turns it on before coming back (step 57)');
      foreground = next;
      await setVisible(page);
    },

    async setScreen(on) {
      const page = running(on ? 'turning the screen on' : 'turning the screen off');
      if (on === screenOn) throw new Error(`the screen is ${on ? 'on' : 'off'} already`);
      screenOn = on;
      await setVisible(page);
    },

    async visible() {
      return running('reading whether the page is visible').evaluate(() => document.visibilityState === 'visible');
    },

    async wakeLock() {
      return running('reading the wake lock').evaluate(() => {
        const driver = window.__sunshineWorld?.wakeLock as WakeLockDriver | undefined;
        if (driver === undefined) throw new Error('the page has no wake lock stand-in');
        return { held: driver.held(), log: driver.log() };
      });
    },

    contextOptions(): BrowserContextOptions {
      // Chromium gets its zone by CDP, which a `timezoneId` of the context would block (D5.5).
      contextZone = world.engine === 'chromium' ? null : zone;
      return {
        viewport: viewport(),
        deviceScaleFactor: pixelsPerPt,
        hasTouch: pointer === 'touch',
        locale: localeOf(languageTagNow, twelveHours),
        ...media(),
        ...(world.engine === 'chromium' ? {} : { timezoneId: zone }),
      };
    },

    pageState() {
      return { visibility: { visible: true }, wakeLock: { supported: wakeLockOffered } };
    },

    async beforeLoad() {
      // A launch and a reload are the user's, at the app in front with the screen on.
      foreground = true;
      screenOn = true;
    },

    async pageMade(page: Page) {
      // The context's options hold for its first pages; what changed since is set on the page.
      await page.setViewportSize(viewport());
      await page.emulateMedia(media());
      if (world.engine !== 'chromium') return;
      const session = cdp('the time zone');
      await session.send('Emulation.setTimezoneOverride', { timezoneId: zone });
      if (hasInsets()) await sendInsets();
      if (textSize !== 100) {
        await session.send('Page.setFontSizes', { fontSizes: { standard: fontSizePx(textSize) } });
      }
    },
  };
}
