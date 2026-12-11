/**
 * Actions on elements that several steps share: the tap of step 79, the return to the map screen
 * that step 238 measures from, and keys.
 */
import type { ElementHandle } from '@playwright/test';
import type { Target } from './params';
import type { ScenarioWorld } from './world';

/** Runs an action that may leave a page; if the map screen is current after it and a page was
 *  before, the action started the map screen's return (step 238 counts frames from its start). */
export async function trackingReturn(w: ScenarioWorld, action: () => Promise<void>): Promise<void> {
  const before = w.running ? await currentScreen(w) : null;
  const frames = before && before !== 'map-screen' ? await w.frames() : [];
  const seq = frames.length > 0 ? frames[frames.length - 1]!.seq : 0;
  const launch = w.launchCount;
  await action();
  if (before && before !== 'map-screen' && w.running && w.launchCount === launch) {
    await w.idle();
    if ((await currentScreen(w)) === 'map-screen') w.returnFrameSeq = { launch, afterSeq: seq };
  }
}

export async function currentScreen(w: ScenarioWorld): Promise<string | null> {
  return w.requirePage().evaluate(() => window.__sunshineBddHelpers!.currentScreen());
}

/** A point at which a tap reaches the element. Scrolls it into view first only when no part of it
 *  can be tapped where it is, by the least scrolling that makes it tappable (step 79). */
export async function tapPointOf(
  w: ScenarioWorld,
  el: ElementHandle<Element>,
  raw: string,
): Promise<{ x: number; y: number }> {
  let p = await el.evaluate((e) => window.__sunshineBddHelpers!.tapPoint(e));
  if (!p) {
    await el.evaluate((e) => e.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }));
    await w.idle();
    p = await el.evaluate((e) => window.__sunshineBddHelpers!.tapPoint(e));
  }
  if (!p) throw new Error(`${raw} cannot be tapped: no point of it is free, also after scrolling it into view`);
  return p;
}

/** Brings the element's visible bounds into view for reading its pixels (steps 136, 137), by the
 *  least scrolling and only when they are not wholly in view: inside the window and inside every
 *  ancestor that clips or scrolls. */
export async function scrollIntoViewForPixels(w: ScenarioWorld, el: ElementHandle<Element>): Promise<void> {
  const inView = (): Promise<boolean> =>
    el.evaluate((e) => {
      const b = window.__sunshineBddHelpers!.visibleBounds(e);
      let [l, t, r, btm] = [0, 0, innerWidth, innerHeight];
      for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const q = a.getBoundingClientRect();
        if (s.overflowX !== 'visible')
          [l, r] = [Math.max(l, q.left + a.clientLeft), Math.min(r, q.left + a.clientLeft + a.clientWidth)];
        if (s.overflowY !== 'visible')
          [t, btm] = [Math.max(t, q.top + a.clientTop), Math.min(btm, q.top + a.clientTop + a.clientHeight)];
      }
      return b.x >= l - 0.5 && b.y >= t - 0.5 && b.x + b.width <= r + 0.5 && b.y + b.height <= btm + 0.5;
    });
  if (await inView()) return;
  await el.evaluate((e) => e.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }));
  await w.idle();
}

/** Whether a tap on the element takes σ (STEPS.md 5.3): `#location-button` and a search result
 *  (`#search-result-<n>` or a part of it). */
export async function tapTakesSigma(el: ElementHandle<Element>): Promise<boolean> {
  return el.evaluate((e) => {
    for (let x: Element | null = e; x; x = x.parentElement) {
      const id = x.getAttribute('data-testid') ?? '';
      if (id === 'location-button' || /^search-result-\d+$/.test(id)) return true;
    }
    return false;
  });
}

/** Step 79. */
export async function tapTarget(w: ScenarioWorld, t: Target, within?: Target): Promise<void> {
  await trackingReturn(w, async () => {
    const el = await w.element(t, within);
    const sigma = await tapTakesSigma(el);
    const p = await tapPointOf(w, el, t.raw);
    await w.tapAt(p);
    if (sigma) await w.sigma();
    else await w.idle();
  });
}

/** Playwright's names of the keys of step 86. */
export const KEYS: Record<string, string> = {
  Tab: 'Tab',
  'Shift+Tab': 'Shift+Tab',
  Enter: 'Enter',
  Space: 'Space',
  Escape: 'Escape',
  Backspace: 'Backspace',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  '+': '+',
  '=': '=',
  '-': '-',
};

/** Whether the element is the map (`#map`): key steps on it take σ. */
export async function isMap(el: ElementHandle<Element> | null): Promise<boolean> {
  return el ? el.evaluate((e) => e.getAttribute('data-testid') === 'map') : false;
}

/** The state of a switch: `aria-checked` of a switch, or a checkbox's checked. */
export async function switchState(w: ScenarioWorld, t: Target): Promise<boolean> {
  const el = await w.element(t);
  const s = await el.evaluate((e) => {
    const c = window.__sunshineBddHelpers!.operated(e);
    const aria = c.getAttribute('aria-checked') ?? e.getAttribute('aria-checked');
    if (aria === 'true' || aria === 'false') return aria === 'true';
    if (c instanceof HTMLInputElement && c.type === 'checkbox') return c.checked;
    return null;
  });
  if (s === null) throw new Error(`${t.raw} is no switch: it exposes no checked state`);
  return s;
}

/** The element of a target, or null when there is none (an ambiguous target still fails). */
export async function findOrNull(w: ScenarioWorld, t: Target, within?: Target): Promise<ElementHandle<Element> | null> {
  try {
    return await w.element(t, within);
  } catch (e) {
    if (/no element carries the test id|no shown element has the visible text/.test(String(e))) return null;
    throw e;
  }
}

/** The element of a target that a check reads; it must be shown (step 100). */
export async function shownElement(w: ScenarioWorld, t: Target, within?: Target): Promise<ElementHandle<Element>> {
  const el = await w.element(t, within);
  if (!(await el.evaluate((e) => window.__sunshineBddHelpers!.shown(e)))) throw new Error(`${t.raw} is not shown`);
  return el;
}
