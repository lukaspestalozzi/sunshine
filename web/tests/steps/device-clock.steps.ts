// STEPS.md "Steps: device and clock". Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { fail, notStep } from '../support/helpers';
import { instantOfDateTime } from '../support/time';
import { LONG_LIMIT_MS } from '../support/world';

function beforeLaunch(world: { context: unknown }, step: string): void {
  if (world.context) fail(`${step}: this step arranges the browser before the first launch of the scenario`);
}

Step("the device's time zone is {string}", async ({ world }, zone: string) => {
  new Intl.DateTimeFormat('en-US', { timeZone: zone });
  world.timezone = zone;
  if (world.context) await world.overrideZone(zone);
});

Step("the device's time zone changes to {string}", async ({ world }, zone: string) => {
  new Intl.DateTimeFormat('en-US', { timeZone: zone });
  world.timezone = zone;
  await world.overrideZone(zone);
  await world.afterInput();
});

Step('the current time is {string}', async ({ world }, text: string) => {
  const t = instantOfDateTime(text, world.timezone);
  world.simNow = t;
  if (world.context) await world.context.clock.setSystemTime(t);
  world.noteClock();
  if (world.page && !world.page.isClosed()) await world.tick();
});

Step('the clock advances by {float} s', async ({ world }, s: number) => {
  if (s < 0) fail('the clock only advances');
  await world.advance(s * 1000);
});

Step('the app settles', async ({ world }) => {
  await world.settle();
});

Step('the Sun & shade day is complete', async ({ world }) => {
  await world.settle(
    LONG_LIMIT_MS,
    async () => {
      const a = await world.activity();
      if (a.backgroundDay) return false;
      const p = await world.element('tape-progress');
      return p.found && p.text === '100 %';
    },
    'the Sun & shade day is complete',
  );
});

async function setWindow(world: any, w: number, h: number, insets: { top: number; bottom: number; left: number; right: number } | null) {
  world.viewport = { width: w, height: h };
  if (insets) world.insets = insets;
  if (world.page && !world.page.isClosed()) {
    // The window has its new size once the page has had its `resize` event (the browser sends it
    // at its next rendering opportunity, which can come after a frame of the steps).
    const changed = await world.page.evaluate(
      ([ww, hh]: number[]) => {
        if (window.innerWidth === ww && window.innerHeight === hh) return false;
        (window as any).__sunshineResized = false;
        window.addEventListener('resize', () => ((window as any).__sunshineResized = true), { once: true });
        return true;
      },
      [w, h],
    );
    await world.page.setViewportSize({ width: w, height: h });
    if (changed) {
      await world.page
        .waitForFunction(() => (window as any).__sunshineResized === true, null, { timeout: 10_000 })
        .catch(() => fail(`the page had no resize event for ${w} × ${h} pt`));
    }
    await world.applyInsets();
    await world.afterInput();
  }
}

Step('the window is {int} × {int} pt', async ({ world }, w: number, h: number) => {
  await setWindow(world, w, h, { top: 0, bottom: 0, left: 0, right: 0 });
});

Step(
  'the window is {int} × {int} pt with the insets top {int}, bottom {int}, left {int} and right {int}',
  async ({ world }, w: number, h: number, top: number, bottom: number, left: number, right: number) => {
    await setWindow(world, w, h, { top, bottom, left, right });
  },
);

Step('the window is resized to {int} × {int} pt', async ({ world }, w: number, h: number) => {
  world.requirePage();
  await setWindow(world, w, h, null);
});

Step(
  'the device is rotated to {int} × {int} pt with the insets top {int}, bottom {int}, left {int} and right {int}',
  async ({ world }, w: number, h: number, top: number, bottom: number, left: number, right: number) => {
    world.requirePage();
    await setWindow(world, w, h, { top, bottom, left, right });
  },
);

Step("the screen's pixel density is {float} px per pt", async ({ world }, d: number) => {
  beforeLaunch(world, "the screen's pixel density");
  world.dpr = d;
});

Step('the text size is {int} %', async ({ world }, p: number) => {
  beforeLaunch(world, 'the text size');
  world.textPercent = p;
});

Step('the user style sheet sets the text spacing of WCAG 1.4.12', async ({ world }) => {
  world.state.textSpacing = true;
  await world.pushState();
});

Step('reduce motion is on', async ({ world }) => {
  world.reducedMotion = true;
  if (world.page && !world.page.isClosed()) await world.page.emulateMedia({ reducedMotion: 'reduce' });
});

Step('dark mode is on', async ({ world }) => {
  world.dark = true;
  if (world.page && !world.page.isClosed()) await world.page.emulateMedia({ colorScheme: 'dark' });
});

Step("the device's language and region are {string}", async ({ world }, tag: string) => {
  beforeLaunch(world, "the device's language and region");
  Intl.getCanonicalLocales(tag);
  world.locale = tag;
});

Step('the device uses the 12-hour clock', async ({ world }) => {
  beforeLaunch(world, 'the 12-hour clock');
  world.hour12 = true;
});

Step('a screen reader is on', async ({ world }) => {
  world.state.appConfig.screenReader = true;
  await world.pushState();
});

Step('the device has {int} processor cores', async ({ world }, n: number) => {
  world.state.hardwareConcurrency = n;
  await world.pushState();
});

async function network(world: any, online: boolean, internet: boolean) {
  const was = world.state.online && !world.noInternet;
  world.state.online = online;
  world.noInternet = online && !internet;
  world.net.failAll = !(online && internet);
  await world.pushState();
  if (world.page && !world.page.isClosed()) {
    const nowOnline = online;
    if (was !== (online && internet) || nowOnline !== was) {
      await world.page.evaluate((on: boolean) => (window as any).__sunshineSim.online(on), nowOnline);
    }
    await world.afterInput();
  }
}

Step('the device is online', async ({ world }) => {
  await network(world, true, true);
});

Step('the device is offline', async ({ world }) => {
  await network(world, false, false);
});

Step('the device is connected to a network without internet access', async ({ world }) => {
  await network(world, true, false);
});

Step("the device's storage is low", async ({ world: _world }) => notStep("the device's storage is low"));
Step("the device's storage is no longer low", async ({ world: _world }) => notStep("the device's storage is no longer low"));
Step("the device's storage is full", async ({ world: _world }) => notStep("the device's storage is full"));

