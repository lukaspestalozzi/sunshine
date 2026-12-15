// Taps, typing, keys, switches, sliders, the date and clock dialogs, back, scrolling (openspec/STEPS.md
// 6.9, D5.5, D8). Package 02 wrote the interface; package 10 owns the file.
//
// Every action acts as a user does, through the browser's input: a tap or a drag with a touch of the
// emulated touch screen (Chromium's CDP, D5.5), or with the mouse after step 47; keys with the keyboard;
// a choice of a `<select>` with Playwright's `selectOption`, which is how a browser lets a user choose.
// Scrolling sets the scroll offset of the scrolling element (a wheel would scroll smoothly, in real time).
//
// A definition does its action once. Where an action has parts (a drag of a slider that stops at a value
// text, a date dialog that turns its months), the part waits for idle (5.2) before it reads what the app
// shows, as every step ends with the app idle: no part sleeps, and no part waits for a state to appear.

import type { ElementHandle, Locator } from '@playwright/test';
import { type Target, targetText } from './params.ts';
import type { World, WorldPart } from './world.ts';

// --- pure parts, tested in controls.test.ts --------------------------------------------------------

/** The keys of step 86, by the names a step writes, as Playwright's keyboard presses them. */
export const STEP_KEYS: Readonly<Record<string, string>> = {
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

/** The key that a step of 86 names, for Playwright; fails on a key that the step does not list. */
export function stepKey(written: string): string {
  const key = STEP_KEYS[written];
  if (key === undefined) {
    throw new Error(`\`${written}\` is no key of step 86; it presses ${Object.keys(STEP_KEYS).join(', ')}`);
  }
  return key;
}

/** The names of keys in an accessible description, longest first, with the key that each stands for. */
const DESCRIBED_KEYS: readonly (readonly [string, string])[] = [
  ['left arrow', 'ArrowLeft'],
  ['right arrow', 'ArrowRight'],
  ['up arrow', 'ArrowUp'],
  ['down arrow', 'ArrowDown'],
  ['arrowleft', 'ArrowLeft'],
  ['arrowright', 'ArrowRight'],
  ['arrowup', 'ArrowUp'],
  ['arrowdown', 'ArrowDown'],
  ['arrow left', 'ArrowLeft'],
  ['arrow right', 'ArrowRight'],
  ['arrow up', 'ArrowUp'],
  ['arrow down', 'ArrowDown'],
  ['page down', 'PageDown'],
  ['pagedown', 'PageDown'],
  ['page up', 'PageUp'],
  ['pageup', 'PageUp'],
  ['spacebar', 'Space'],
  ['escape', 'Escape'],
  ['return', 'Enter'],
  ['equals', '='],
  ['minus', '-'],
  ['enter', 'Enter'],
  ['space', 'Space'],
  ['right', 'ArrowRight'],
  ['equal', '='],
  ['plus', '+'],
  ['left', 'ArrowLeft'],
  ['home', 'Home'],
  ['down', 'ArrowDown'],
  ['esc', 'Escape'],
  ['end', 'End'],
  ['tab', 'Tab'],
  ['up', 'ArrowUp'],
  ['←', 'ArrowLeft'],
  ['→', 'ArrowRight'],
  ['↑', 'ArrowUp'],
  ['↓', 'ArrowDown'],
  ['+', '+'],
  ['−', '-'],
  ['-', '-'],
  ['=', '='],
];

const QUOTES = '`\'"‘’“”';

/**
 * D8 decision 10: the key with which a focused element performs an accessibility action, as its accessible
 * description names it. The description names each action and then its key, in parentheses or after a
 * colon, the key quoted or not: `Zoom in (+), Zoom out (-)`, `Earlier: Left arrow. Later: Right arrow.`,
 * `Earlier (\`ArrowLeft\`)`. A key is a character (`+`, `-`, `−`, `=`, an arrow `←`) or a name (`Left`,
 * `Left arrow`, `ArrowLeft`, `Plus`, `Minus`, `Enter`, ...), letter case aside. The action's name is
 * compared exactly. Null when the description names no key for the action.
 */
export function keyOfAction(description: string, action: string): string | null {
  const text = description.replace(/\s+/g, ' ');
  for (let at = text.indexOf(action); at >= 0; at = text.indexOf(action, at + 1)) {
    const before = at === 0 ? '' : (text[at - 1] as string);
    if (/[\p{L}\p{N}]/u.test(before)) continue;
    let rest = text.slice(at + action.length);
    if (/^[\p{L}\p{N}]/u.test(rest)) continue;
    // `Name` (`key`) or `Name: key`, quotes around the name or the key allowed.
    rest = rest.replace(new RegExp(`^[${QUOTES}]*`), '');
    const separator = /^\s*(?:\(|:)\s*/.exec(rest);
    if (separator === null) continue;
    rest = rest.slice(separator[0].length).replace(new RegExp(`^[${QUOTES}]*`), '');
    const lower = rest.toLowerCase();
    for (const [name, key] of DESCRIBED_KEYS) {
      if (!lower.startsWith(name)) continue;
      const after = rest.slice(name.length);
      // A named key ends at a word's end: `Leftmost` is no `Left`.
      if (/^\p{L}/u.test(name) && /^[\p{L}\p{N}]/u.test(after)) continue;
      return key;
    }
  }
  return null;
}

/** A month as a whole number: year × 12 + the month from 0. */
export function monthNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
  if (m === null) throw new Error(`${date} is no date YYYY-MM-DD`);
  return Number(m[1]) * 12 + Number(m[2]) - 1;
}

/** The month that a grid of day buttons shows: the month to which most of its days belong (a grid may show
 *  some days of the months around it). Null for a grid without days. */
export function shownMonth(dates: readonly string[]): number | null {
  const counts = new Map<number, number>();
  for (const date of dates) counts.set(monthNumber(date), (counts.get(monthNumber(date)) ?? 0) + 1);
  let best: number | null = null;
  let most = 0;
  for (const [month, count] of counts) {
    if (count > most) {
      best = month;
      most = count;
    }
  }
  return best;
}

/** A month number as `YYYY-MM`, for messages. */
export function monthText(month: number): string {
  return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;
}

/** The horizontal positions, in pt, that a drag along a slider visits after it presses at `from`: first
 *  towards the right end, then back to the left end, in moves of at most `step` pt. */
export function sliderPath(from: number, left: number, right: number, step: number): number[] {
  const out: number[] = [];
  let x = from;
  while (x < right) {
    x = Math.min(right, x + step);
    out.push(x);
  }
  while (x > left) {
    x = Math.max(left, x - step);
    out.push(x);
  }
  return out;
}

/** The points of a straight drag in moves of at most 20 pt (D5.5), without the start. */
export function dragPath(
  from: { readonly x: number; readonly y: number },
  dx: number,
  dy: number,
): { x: number; y: number }[] {
  const moves = Math.max(1, Math.ceil(Math.hypot(dx, dy) / MOVE_PT));
  return Array.from({ length: moves }, (_, i) => ({
    x: from.x + (dx * (i + 1)) / moves,
    y: from.y + (dy * (i + 1)) / moves,
  }));
}

/** The longest move of a pointer between two of its events (D5.5). */
export const MOVE_PT = 20;

/** The points at which a tap is outside a box and inside the window: 4 pt inside each corner of the window,
 *  then 4 pt inside the middle of each edge. */
export function outsidePoints(
  box: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
  width: number,
  height: number,
): { x: number; y: number }[] {
  const m = 4;
  const candidates = [
    { x: m, y: m },
    { x: width - m, y: m },
    { x: m, y: height - m },
    { x: width - m, y: height - m },
    { x: width / 2, y: m },
    { x: width / 2, y: height - m },
    { x: m, y: height / 2 },
    { x: width - m, y: height / 2 },
  ];
  return candidates.filter((p) => p.x < box.left || p.x > box.right || p.y < box.top || p.y > box.bottom);
}

// --- the part ----------------------------------------------------------------------------------------

export interface Controls extends WorldPart {
  /** A tap on the one element of a target, as step 79 taps: a line that holds exactly one link is tapped on
   *  the link; an element is scrolled into view only when no part of it can be tapped where it is. */
  tap(target: Target, within?: Target): Promise<void>;
  /** Step 84: types a text key by key at the cursor of the field, which is focused first, or of the focused
   *  field when `field` is null; each character is one change of the text. */
  type(field: Target | null, text: string): Promise<void>;
  /** Step 85: replaces the whole text of a field in one change. */
  replace(field: Target, text: string): Promise<void>;
  /** Step 86: presses a key by the name that the step writes, on the target (focused first) or on the focused
   *  element. Resolves with the test ids of the element that got the key and of those around it, the nearest
   *  first. */
  press(key: string, on?: Target): Promise<string[]>;
  /** The key that the target's accessible description names for an action (D8 decision 10). */
  actionKey(action: string, on: Target): Promise<string>;
  /** Step 87: presses the key of `actionKey` on the target, focused first; resolves as `press` does. */
  perform(action: string, on: Target): Promise<string[]>;
  /** Step 80: one drag that starts at the centre of the element, by dx and dy in pt. */
  drag(target: Target, dx: number, dy: number): Promise<void>;
  /** Step 88: taps the switch unless it is already in that state. */
  turn(target: Target, on: boolean): Promise<void>;
  /** Steps 89 and 90: drags a slider to the stop whose value text is the text; lets go unless `hold`. */
  slide(target: Target, valueText: string, hold: boolean): Promise<void>;
  /** Step 91: lets go of the slider that step 90 holds. */
  letGo(): Promise<void>;
  /** Step 92: picks a date in the open date dialog with its own controls (D8 decision 8), without OK. */
  pickDate(date: string): Promise<void>;
  /** Step 93: sets the open clock dialog's hour and minute (D8 decision 8), without OK. */
  pickClock(hour: number, minute: number): Promise<void>;
  /** Step 82: a tap outside the one open dialog. */
  tapOutsideDialog(): Promise<void>;
  /** Step 81: the browser's back button. */
  back(): Promise<void>;
  /** Step 98: scrolls the scrolling element of a target by dy pt (down is positive). */
  scrollBy(target: Target, dy: number): Promise<void>;
  /** Step 99: scrolls the scrolling elements from `target`'s parent up to `within` (included), the innermost
   *  first, by the least that brings the target into their view. `within` defaults to the page. */
  scrollTo(target: Target, within?: Target): Promise<void>;
}

/** What one finger or the mouse holds down. */
interface Held {
  readonly x: number;
  readonly y: number;
}

/** Whether an element is a switch, a slider, a field: read in the page. */
const OPERATED = {
  switch: '[role="switch"], input[type="checkbox"]',
  slider: 'input[type="range"], [role="slider"]',
} as const;

export function createControls(world: World): Controls {
  let held: Held | null = null;

  // --- the pointer: a touch by CDP in Chromium (D5.5), or the mouse after step 47 ---

  const touch = (what: string, type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    world.cdp
      .session(what)
      .send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });

  const pointer = {
    async down(what: string, x: number, y: number): Promise<void> {
      if (held !== null) throw new Error(`${what}: a finger is still held down (step 90); step 91 lets it go`);
      if (world.device.pointer === 'mouse') {
        await world.page.mouse.move(x, y);
        await world.page.mouse.down();
      } else await touch(what, 'touchStart', x, y);
      await world.inputArrived();
      held = { x, y };
    },
    async move(what: string, x: number, y: number): Promise<void> {
      if (world.device.pointer === 'mouse') await world.page.mouse.move(x, y);
      else await touch(what, 'touchMove', x, y);
      await world.inputArrived();
      held = { x, y };
    },
    async up(what: string): Promise<void> {
      const at = held;
      if (at === null) throw new Error(`${what}: no finger is held down`);
      held = null;
      if (world.device.pointer === 'mouse') await world.page.mouse.up();
      else await touch(what, 'touchEnd', at.x, at.y);
      await world.inputArrived();
    },
  };

  /** Taps at one point, `count` times one after the other. With Chromium's touch, the taps go as CDP touch
   *  events that are sent without waiting for each other, in order; else as `world.tapAt`, one by one. */
  const tapsAt = async (x: number, y: number, count: number): Promise<void> => {
    if (world.device.pointer === 'mouse' || !world.cdp.available || count === 1) {
      for (let i = 0; i < count; i++) await world.tapAt(x, y);
      return;
    }
    const sent: Promise<unknown>[] = [];
    for (let i = 0; i < count; i++) {
      sent.push(touch('a tap', 'touchStart', x, y), touch('a tap', 'touchEnd', x, y));
    }
    await Promise.all(sent);
    await world.inputArrived();
  };

  // --- elements ---

  const tapLocator = async (locator: Locator, name: string): Promise<void> => {
    const where = await world.dom(locator, 'tapPoint');
    if ('blocked' in where) throw new Error(`${name} cannot be tapped: ${where.blocked}`);
    await world.tapAt(where.x, where.y);
  };

  const tap = async (target: Target, within?: Target): Promise<void> => {
    let locator = await world.one(target, within);
    // A line that holds one link is tapped on the link's text (step 79).
    const link = locator.locator('a');
    const inControl = await locator.evaluate(
      (element) => element.closest('a, button, [role="button"], [role="link"]') !== null,
    );
    if (!inControl && (await link.count()) === 1) locator = link;
    await tapLocator(locator, targetText(target));
  };

  /** The one element of a target that the user operates: the target itself, or the one element of that kind
   *  inside it, where the test id sits on a wrapper. */
  const operated = async (target: Target, kind: keyof typeof OPERATED): Promise<Locator> => {
    const locator = await world.one(target);
    const selector = OPERATED[kind];
    if (await locator.evaluate((element, s) => element.matches(s), selector)) return locator;
    const inner = locator.locator(selector);
    const count = await inner.count();
    if (count !== 1) {
      throw new Error(
        `${targetText(target)} is no ${kind}${count === 0 ? ' and holds none' : `: it holds ${count} of them`}`,
      );
    }
    return inner;
  };

  const shownOrFail = async (locator: Locator, name: string): Promise<void> => {
    if (!(await world.dom(locator, 'shown'))) throw new Error(`${name} is not shown`);
  };

  /** The element that has the keyboard focus, as a locator; null when it is the page's body. */
  const focusedField = async (): Promise<Locator> => {
    const editable = await world.page.evaluate(() => {
      const active = document.activeElement;
      if (active === null || active === document.body) return 'nothing';
      if (active instanceof HTMLTextAreaElement) return 'field';
      if (active instanceof HTMLInputElement) {
        return ['text', 'search', 'url', 'email', 'tel', 'password', 'number'].includes(active.type)
          ? 'field'
          : `an <input type="${active.type}">`;
      }
      if ((active as HTMLElement).isContentEditable) return 'field';
      return `<${active.tagName.toLowerCase()}>`;
    });
    if (editable !== 'field') throw new Error(`no field has the keyboard focus: ${editable} has it`);
    return world.page.locator('*:focus');
  };

  const field = async (target: Target): Promise<Locator> => {
    const locator = await world.one(target);
    await shownOrFail(locator, targetText(target));
    // The field inside a wrapper that carries the test id.
    if (await locator.evaluate((element) => element.matches('input, textarea, [contenteditable]'))) return locator;
    const inner = locator.locator('input, textarea, [contenteditable]');
    if ((await inner.count()) !== 1) throw new Error(`${targetText(target)} is no text field`);
    return inner;
  };

  // --- the dialogs of D8 decision 8 ---

  const openDialog = async (id: string, name: string): Promise<Locator> => {
    const dialog = world.el({ kind: 'id', id });
    const count = await dialog.count();
    if (count === 0) throw new Error(`the ${name} is not open: \`#${id}\` is not on the screen`);
    if (count > 1) throw new Error(`\`#${id}\` is on the screen ${count} times`);
    if (!(await world.dom(dialog, 'shown'))) throw new Error(`the ${name} is not open: \`#${id}\` is not shown`);
    return dialog;
  };

  interface DateGrid {
    readonly days: readonly { readonly date: string; readonly enabled: boolean }[];
    readonly min: string | null;
    readonly max: string | null;
    /** Where to tap the button that turns towards the goal's month, as `tapPoint` gives it; null without one. */
    readonly turn: { readonly x: number; readonly y: number } | { readonly blocked: string } | null;
  }

  /** The dialog's days, its range and where the month button towards `goal` (a month number) can be tapped:
   *  one read of the page. A button whose middle another element covers is found by `tapPoint`. */
  const readGrid = async (dialog: ElementHandle<Element>, goal: number): Promise<DateGrid> => {
    const read = await dialog.evaluate((element) => {
      const shown = (e: Element): boolean => {
        for (const rect of e.getClientRects()) if (rect.width > 0 && rect.height > 0) return true;
        return false;
      };
      const days = [...element.querySelectorAll('[data-date]')].filter(shown).map((day) => ({
        date: day.getAttribute('data-date') ?? '',
        enabled: !(day as HTMLButtonElement).disabled && day.getAttribute('aria-disabled') !== 'true',
      }));
      const button = (action: string) => {
        const found = element.querySelectorAll(`[data-action="${action}"]`);
        if (found.length !== 1) return null;
        const b = found[0] as HTMLButtonElement;
        const r = b.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const hit = element.ownerDocument.elementFromPoint(x, y);
        const disabled = b.disabled || b.getAttribute('aria-disabled') === 'true';
        return { x, y, disabled, clear: hit !== null && (hit === b || b.contains(hit)) };
      };
      return {
        days,
        min: element.getAttribute('data-min'),
        max: element.getAttribute('data-max'),
        previous: button('previous-month'),
        next: button('next-month'),
      };
    });
    const month = shownMonth(read.days.map((d) => d.date));
    const base = { days: read.days, min: read.min, max: read.max };
    if (month === null || month === goal) return { ...base, turn: null };
    const action = goal > month ? 'next-month' : 'previous-month';
    const button = action === 'next-month' ? read.next : read.previous;
    if (button === null) return { ...base, turn: null };
    if (button.disabled) return { ...base, turn: { blocked: 'it is disabled, the date is not offered' } };
    if (button.clear) return { ...base, turn: { x: button.x, y: button.y } };
    const located = world.el({ kind: 'id', id: 'date-dialog' }).locator(`[data-action="${action}"]`);
    return { ...base, turn: await world.dom(located, 'tapPoint') };
  };

  const monthOf = (grid: DateGrid): number => {
    const month = shownMonth(grid.days.map((d) => d.date));
    if (month === null) throw new Error('the date dialog shows no day buttons (`[data-date]`, D8)');
    return month;
  };

  // --- scrolling ---

  /** Scrolls the scrolling element of an element (itself, else the nearest that holds it, else the page) by dy
   *  pt; resolves with how far it moved. */
  const scrollOf = (locator: Locator, dy: number): Promise<number> =>
    locator.evaluate((element, by) => {
      const view = element.ownerDocument.defaultView as Window;
      const scrolls = (e: Element): boolean => /^(auto|scroll|overlay)$/.test(view.getComputedStyle(e).overflowY);
      let scroller: Element = element.ownerDocument.scrollingElement ?? element.ownerDocument.documentElement;
      for (let at: Element | null = element; at; at = at.parentElement) {
        if (scrolls(at)) {
          scroller = at;
          break;
        }
      }
      const before = scroller.scrollTop;
      scroller.scrollBy({ top: by, behavior: 'instant' });
      return scroller.scrollTop - before;
    }, dy);

  /** Presses a key by Playwright's name on the target (focused first) or on the focused element; resolves with
   *  the test ids of the element that got it and of those around it, the nearest first. */
  const pressKey = async (key: string, on?: Target): Promise<string[]> => {
    if (on !== undefined) {
      const locator = await world.one(on);
      await shownOrFail(locator, targetText(on));
      await locator.focus();
    }
    const ids = await world.page.evaluate(() => {
      const out: string[] = [];
      for (let at: Element | null = document.activeElement; at; at = at.parentElement) {
        const id = at.getAttribute('data-testid');
        if (id) out.push(id);
      }
      return out;
    });
    await world.page.keyboard.press(key);
    return ids;
  };

  return {
    tap,

    async type(target, text) {
      const into = target === null ? await focusedField() : await field(target);
      if (target !== null) await into.focus();
      // One key per character, each an input event of its own: one change of the text each (FIND-2).
      for (const character of text) await world.page.keyboard.type(character);
    },

    async replace(target, text) {
      const into = await field(target);
      // `fill` selects the whole text and puts the new one in its place as one input event.
      await into.fill(text);
    },

    press(key, on) {
      return pressKey(stepKey(key), on);
    },

    async actionKey(action, on) {
      const locator = await world.one(on);
      const description = await locator.evaluate((element) => {
        // The accessible description: `aria-describedby`, else `aria-description`, else `title`.
        const ids = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id !== '');
        if (ids.length > 0) {
          return ids.map((id) => element.ownerDocument.getElementById(id)?.textContent ?? '').join(' ');
        }
        return element.getAttribute('aria-description') ?? element.getAttribute('title') ?? '';
      });
      const key = keyOfAction(description, action);
      if (key === null) {
        throw new Error(
          `the accessible description of ${targetText(on)} names no key for the action \`${action}\` (D8 decision 10): ` +
            (description.trim() === '' ? 'it has none' : `"${description.replace(/\s+/g, ' ').trim()}"`),
        );
      }
      return key;
    },

    async perform(action, on) {
      return pressKey(await this.actionKey(action, on), on);
    },

    async drag(target, dx, dy) {
      const what = 'a drag';
      const locator = await world.one(target);
      await shownOrFail(locator, targetText(target));
      const box = await locator.evaluate((element) => {
        const r = element.getBoundingClientRect();
        const view = element.ownerDocument.defaultView as Window;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, width: view.innerWidth, height: view.innerHeight };
      });
      if (box.x < 0 || box.y < 0 || box.x > box.width || box.y > box.height) {
        throw new Error(`the centre of ${targetText(target)} lies outside the window`);
      }
      await pointer.down(what, box.x, box.y);
      for (const p of dragPath(box, dx, dy)) await pointer.move(what, p.x, p.y);
      await pointer.up(what);
    },

    async turn(target, on) {
      const control = await operated(target, 'switch');
      const state = await control.evaluate((element) =>
        element instanceof HTMLInputElement ? String(element.checked) : element.getAttribute('aria-checked'),
      );
      if (state !== 'true' && state !== 'false') {
        throw new Error(`${targetText(target)} is neither on nor off: aria-checked is ${state ?? 'not set'}`);
      }
      if ((state === 'true') === on) return;
      await tapLocator(control, targetText(target));
    },

    async slide(target, valueText, hold) {
      const what = 'a drag of a slider';
      const slider = await operated(target, 'slider');
      await shownOrFail(slider, targetText(target));
      const read = (): Promise<string> =>
        slider.evaluate((element) => {
          const text = element.getAttribute('aria-valuetext');
          if (text !== null) return text;
          return element instanceof HTMLInputElement ? element.value : (element.getAttribute('aria-valuenow') ?? '');
        });
      const where = await slider.evaluate((element) => {
        element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        const r = element.getBoundingClientRect();
        const number = (name: string, fallback: number): number => {
          const value = Number(element.getAttribute(name));
          return element.hasAttribute(name) && Number.isFinite(value) ? value : fallback;
        };
        let min = number('aria-valuemin', 0);
        let max = number('aria-valuemax', 100);
        let value = number('aria-valuenow', (min + max) / 2);
        let stops = 0;
        if (element instanceof HTMLInputElement) {
          min = Number(element.min || 0);
          max = Number(element.max || 100);
          value = Number(element.value);
          const step = Number(element.step || 1);
          stops = Number.isFinite(step) && step > 0 ? Math.round((max - min) / step) : 0;
        }
        const fraction = max > min ? (value - min) / (max - min) : 0.5;
        return { left: r.left, right: r.right, y: r.top + r.height / 2, width: r.width, fraction, stops };
      });
      if (where.width < 3) throw new Error(`${targetText(target)} has no width to drag along`);
      const left = where.left + 1;
      const right = where.right - 1;
      const from = Math.min(right, Math.max(left, where.left + where.fraction * where.width));
      const stopWidth = where.stops > 0 ? where.width / where.stops : 8;
      const step = Math.max(1, Math.min(MOVE_PT, stopWidth / 2));
      const seen: string[] = [];
      const reached = async (): Promise<boolean> => {
        await world.idle();
        const text = await read();
        if (seen.at(-1) !== text) seen.push(text);
        return text === valueText;
      };
      await pointer.down(what, from, where.y);
      let found = await reached();
      for (const x of found ? [] : sliderPath(from, left, right, step)) {
        await pointer.move(what, x, where.y);
        if (await reached()) {
          found = true;
          break;
        }
      }
      if (!found) {
        await pointer.up(what);
        throw new Error(
          `no stop of ${targetText(target)} has the value text \`${valueText}\`; the drag passed ${seen.map((t) => `\`${t}\``).join(', ')}`,
        );
      }
      if (!hold) await pointer.up(what);
    },

    async letGo() {
      if (held === null) throw new Error('no finger holds a slider: step 90 holds one');
      await pointer.up('letting go of the slider');
    },

    async pickDate(date) {
      const name = 'date dialog';
      const located = await openDialog('date-dialog', name);
      const dialog = await located.elementHandle();
      if (dialog === null) throw new Error('the date dialog is gone');
      const goal = monthNumber(date);
      let grid = await readGrid(dialog, goal);
      if ((grid.min !== null && date < grid.min) || (grid.max !== null && date > grid.max)) {
        throw new Error(`the date dialog does not offer ${date}: it offers ${grid.min ?? '…'} to ${grid.max ?? '…'}`);
      }
      // Turns the months with the dialog's own buttons, and checks after each batch of taps that the month moved
      // by as many. One tap first; while the button stays where it was, the next taps go in batches of up to
      // 12, sent one after the other without waiting (the date dialog of 2100-12-31 takes 900 taps); where it
      // moves, one tap at a time. Each batch reads the page once: the month shown and where the button is.
      let expected: number | null = null;
      let last: { readonly x: number; readonly y: number; readonly action: string } | null = null;
      let steady = true;
      for (let month = monthOf(grid); month !== goal; month = monthOf(grid)) {
        if (expected !== null && month !== expected) {
          throw new Error(
            `the date dialog's month buttons turned to ${monthText(month)}, not to ${monthText(expected)}, after ${last?.action} taps`,
          );
        }
        const action: string = goal > month ? 'next-month' : 'previous-month';
        const turn = grid.turn;
        if (turn === null) throw new Error(`the date dialog has no one \`[data-action="${action}"]\` (D8)`);
        if ('blocked' in turn) {
          throw new Error(
            `the date dialog's ${action} button cannot be tapped at ${monthText(month)}: ${turn.blocked}`,
          );
        }
        if (last !== null && (last.action !== action || last.x !== turn.x || last.y !== turn.y)) steady = false;
        const taps = Math.min(Math.abs(goal - month), steady && last !== null ? 12 : 1);
        await tapsAt(turn.x, turn.y, taps);
        expected = month + (action === 'next-month' ? taps : -taps);
        last = { x: turn.x, y: turn.y, action };
        grid = await readGrid(dialog, goal);
      }
      if (expected !== null) await world.idle();
      const day = grid.days.find((d) => d.date === date);
      if (day === undefined) throw new Error(`the date dialog shows no day button for ${date} in its month`);
      if (!day.enabled) throw new Error(`the date dialog does not offer ${date}: its day is disabled`);
      await dialog.dispose();
      await tapLocator(located.locator(`[data-date="${date}"]`), `the day ${date} of the date dialog`);
    },

    async pickClock(hour, minute) {
      const name = 'clock dialog';
      const dialog = await openDialog('time-dialog', name);
      const parts = [
        ['hour', hour],
        ['minute', minute],
      ] as const;
      for (const [part, value] of parts) {
        const select = dialog.locator(`select[data-part="${part}"]`);
        if ((await select.count()) !== 1)
          throw new Error(`the clock dialog has no one \`select[data-part="${part}"]\``);
        const two = String(value).padStart(2, '0');
        const options = await select.evaluate((element) =>
          [...(element as HTMLSelectElement).options].map((o) => ({
            label: (o.textContent ?? '').trim(),
            value: o.value,
            disabled: o.disabled,
          })),
        );
        let index = options.findIndex((o) => o.label === two);
        if (index < 0) index = options.findIndex((o) => o.value === two || o.value === String(value));
        if (index < 0) {
          throw new Error(
            `the clock dialog's ${part} offers no ${two}: it offers ${options.map((o) => o.label).join(' ')}`,
          );
        }
        if (options[index]?.disabled) throw new Error(`the clock dialog's ${part} ${two} is disabled`);
        await select.selectOption({ index });
        await world.idle();
      }
    },

    async tapOutsideDialog() {
      const dialogs = world.page.locator('dialog[open], [role="dialog"], [role="alertdialog"]');
      const open: Locator[] = [];
      for (const dialog of await dialogs.all()) if (await world.dom(dialog, 'shown')) open.push(dialog);
      // A dialog inside another one is part of it.
      const outermost: Locator[] = [];
      for (const dialog of open) {
        const inside = await dialog.evaluate(
          (element) =>
            (element.parentElement?.closest('dialog[open], [role="dialog"], [role="alertdialog"]') ?? null) !== null,
        );
        if (!inside) outermost.push(dialog);
      }
      if (outermost.length === 0) throw new Error('no dialog is open');
      if (outermost.length > 1) throw new Error(`${outermost.length} dialogs are open: the tap outside is unclear`);
      const dialog = outermost[0] as Locator;
      const at = await dialog.evaluate((element) => {
        const r = element.getBoundingClientRect();
        const view = element.ownerDocument.defaultView as Window;
        return {
          box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
          width: view.innerWidth,
          height: view.innerHeight,
        };
      });
      const point = outsidePoints(at.box, at.width, at.height)[0];
      if (point === undefined) throw new Error('the dialog fills the window: no point lies outside it');
      await world.tapAt(point.x, point.y);
    },

    async back() {
      const page = world.page;
      await page.goBack({ waitUntil: 'commit' });
      // Back on the map leaves the page as the browser does (step 81): the app is then no longer running.
      const stays = await page.evaluate(() => window.__sunshine !== undefined).catch(() => false);
      if (!stays) await world.close();
    },

    async scrollBy(target, dy) {
      const locator = await world.one(target);
      await shownOrFail(locator, targetText(target));
      await scrollOf(locator, dy);
    },

    async scrollTo(target, within) {
      let root: Locator | null = null;
      if (within !== undefined) {
        root = await world.one(within);
        await shownOrFail(root, targetText(within));
      }
      const inner = await world.one(target, within);
      const rootHandle = root === null ? null : await root.elementHandle();
      const done = await inner.evaluate((element, rootElement) => {
        const view = element.ownerDocument.defaultView as Window;
        const doc = element.ownerDocument;
        const scrolls = (e: Element): boolean =>
          e === doc.scrollingElement || /^(auto|scroll|overlay)$/.test(view.getComputedStyle(e).overflowY);
        // The scrolling elements from the target's parent up to the root (`within`), the innermost first; a
        // root that does not scroll itself adds the nearest scrolling element that holds it.
        const chain: Element[] = [];
        let at = element.parentElement;
        for (; at; at = at.parentElement) {
          if (scrolls(at)) chain.push(at);
          if (at === rootElement) break;
        }
        if (rootElement !== null && !scrolls(rootElement)) {
          for (let up = rootElement.parentElement; up; up = up.parentElement) {
            if (scrolls(up)) {
              chain.push(up);
              break;
            }
          }
        }
        if (chain.length === 0 && doc.scrollingElement) chain.push(doc.scrollingElement);
        for (const scroller of chain) {
          const e = element.getBoundingClientRect();
          let top = 0;
          let bottom = view.innerHeight;
          if (scroller !== doc.scrollingElement) {
            const r = scroller.getBoundingClientRect();
            top = r.top + scroller.clientTop;
            bottom = top + scroller.clientHeight;
          }
          let by = 0;
          if (e.top < top || e.height > bottom - top) by = e.top - top;
          else if (e.bottom > bottom) by = e.bottom - bottom;
          if (by !== 0) scroller.scrollBy({ top: by, behavior: 'instant' });
        }
        const e = element.getBoundingClientRect();
        return e.bottom > 0 && e.top < view.innerHeight && e.right > 0 && e.left < view.innerWidth;
      }, rootHandle);
      await rootHandle?.dispose();
      if (!done) throw new Error(`${targetText(target)} cannot be scrolled into the window`);
    },

    pageGone() {
      held = null;
    },
  };
}
