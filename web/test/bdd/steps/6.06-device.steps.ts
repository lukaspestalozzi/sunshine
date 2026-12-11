/**
 * STEPS.md 6.6 Device, window and lifecycle: steps 44–57, 210, 216 and 217 (58–61, 209, 211–215,
 * 218 and 219 are not on the web).
 */
import { pageHasDelivered } from '../support/delivered';
import { given, unavailable, when } from '../support/define';
import { ENGINE_OF_NAME } from '../support/browsers';
import { languageTag } from '../support/language';
import type { Position, SettingValue } from '../support/params';
import { TEXT_SPACING_SCRIPT, type ScenarioWorld } from '../support/world';
import { addSettings } from '../support/storage-seed';

/** A setting of the browser context itself: only before the first launch creates the context. */
function beforeContext(w: ScenarioWorld, step: number, what: string): void {
  if (w.context) throw new Error(`step ${step} (${what}) is only possible before the first launch on the web`);
}

/** Applies the window to the running page: its viewport and the insets through the seam. */
async function applyWindow(w: ScenarioWorld): Promise<void> {
  if (w.running) {
    const page = w.requirePage();
    await page.setViewportSize({ width: w.dev.width, height: w.dev.height });
    // The page gets the new size at its next frame, not when setViewportSize resolves, and σ's
    // idle must not pass before the app has seen it; the same for the insets.
    await pageHasDelivered(page);
    await w.seam((api, i) => api.world.setInsets(i), w.dev.insets);
    await pageHasDelivered(page);
  }
}

given(44, 'the window is {n} × {n} pt( with the insets {insets})', async (w, { p: [width, height, insets] }) => {
  // Web: the viewport in CSS px (= pt) and the safe-area insets (`--safe-*`, the seam).
  w.dev.width = width as number;
  w.dev.height = height as number;
  w.dev.insets = (insets as ScenarioWorld['dev']['insets'] | undefined) ?? { top: 0, bottom: 0, left: 0, right: 0 };
  w.dev.landscape = w.dev.width > w.dev.height;
  await applyWindow(w);
  await w.sigma();
});

given(45, 'the device is rotated to portrait/landscape', async (w, { alt: [to] }) => {
  const landscape = to === 'landscape';
  const isLandscape = w.dev.width > w.dev.height;
  if (landscape !== isLandscape) {
    // Width and height swap; the insets turn with the device: turned to landscape its top lies at
    // the left (a quarter turn anticlockwise), and back.
    const i = w.dev.insets;
    w.dev.insets = landscape
      ? { left: i.top, bottom: i.left, right: i.bottom, top: i.right }
      : { top: i.left, left: i.bottom, bottom: i.right, right: i.top };
    [w.dev.width, w.dev.height] = [w.dev.height, w.dev.width];
  }
  w.dev.landscape = landscape;
  await applyWindow(w);
  await w.sigma();
});

given(46, 'the text size is {n} %', async (w, { p: [pct] }) => {
  // The browser's font size (UI-47): Chromium's font size settings through CDP; Firefox's font
  // size preference, which a browser takes at its start, so only before the first launch.
  w.dev.textPct = pct as number;
  if (w.dev.engine === 'webkit') unavailable('WebKit: Playwright cannot set its font size');
  if (w.dev.engine === 'firefox') beforeContext(w, 46, "Firefox's font size");
  if (w.running) await w.applyTextSize();
});

given(47, 'the user uses a mouse and keyboard', async (w) => {
  // Pointer steps then use the mouse; before the first launch the browser also has no touch screen.
  w.dev.input = 'mouse';
});

given(48, "the device's {setting} is on/off", async (w, { p: [setting], alt: [state] }) => {
  const on = state === 'on';
  switch (setting as SettingValue) {
    case 'reduce-motion setting':
      w.dev.reducedMotion = on;
      if (w.running) await w.requirePage().emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
      return;
    case 'dark mode':
      w.dev.dark = on;
      if (w.running) await w.requirePage().emulateMedia({ colorScheme: on ? 'dark' : 'light' });
      return;
    case '12-hour clock':
      // The browser's clock convention is its locale's hour cycle (`-u-hc-h12` or `-u-hc-h23`).
      // Firefox ignores it, so there the clock follows the language.
      w.dev.hour12 = on;
      if (w.dev.engine === 'firefox') unavailable('Firefox takes no hour cycle in its locale');
      if (w.context) await w.applyLocale();
      return;
    case 'screen reader':
      // STEPS.md 3.3: the apps where the platform can tell; a web page cannot tell that a screen
      // reader runs, so the device's setting changes nothing that the website sees.
      w.dev.screenReader = on;
      return;
  }
});

given(49, "the device's language is {text}", async (w, { p: [name] }) => {
  w.dev.language = languageTag(name as string);
  if (w.context) {
    if (w.dev.engine !== 'chromium') beforeContext(w, 49, 'the language in Firefox or WebKit');
    await w.applyLocale();
  }
});

given(50, 'the browser offers no screen wake lock', async (w) => {
  if (w.running) throw new Error('step 50 is a fact of the browser, set before the launch');
  w.wakeLockAvailable = false;
});

when(51, 'the app is launched', async (w) => {
  await w.launch();
});

when(52, 'the app is launched showing {position} at map zoom {zoom}', async (w, { p: [pos, zoom] }) => {
  // Stores that last view (`Start at` must be `Last view`), then step 51.
  const startAt = w.storage.seed?.settings?.filter((s) => s.setting === 'Start at').pop();
  if (startAt && startAt.value !== 'Last view')
    throw new Error(`step 52 needs Start at = Last view, not ${startAt.value}`);
  const p = pos as Position;
  addSettings(w, [{ setting: 'Last view', value: `${p.written} at map zoom ${zoom as number}` }]);
  await w.launch();
});

when(53, 'the user reloads the page', async (w) => {
  await w.reload();
});

when(54, 'the app is closed', async (w) => {
  await w.close();
});

when(55, 'the app goes to the background', async (w) => {
  // Web: the page becomes hidden (DOM-30).
  w.background = true;
  await w.applyVisibility();
});

when(56, 'the app returns to the foreground', async (w) => {
  w.background = false;
  await w.applyVisibility();
});

when(57, 'the screen turns off/on', async (w, { alt: [state] }) => {
  w.screenOff = state === 'off';
  await w.applyVisibility();
});

given(210, 'the display has {n} pixels per pt', async (w, { p: [n] }) => {
  // Web: devicePixelRatio, the context's device scale factor; the window's size in pt stays.
  beforeContext(w, 210, 'the display density');
  w.dev.dpr = n as number;
});

given(216, 'the browser is {text}', async (w, { p: [name] }) => {
  const engine = ENGINE_OF_NAME[name as string];
  if (!engine) throw new Error(`the browser engines are Chromium, Firefox and WebKit, not ${name}`);
  beforeContext(w, 216, 'the browser');
  w.dev.engine = engine;
});

given(217, "the user's style sheet sets the text spacing of WCAG 1.4.12", async (w) => {
  w.dev.textSpacing = true;
  if (w.context) await w.context.addInitScript({ content: TEXT_SPACING_SCRIPT });
  if (w.running) await w.requirePage().evaluate(TEXT_SPACING_SCRIPT);
});
