/**
 * STEPS.md 6.15 Accessibility checks: steps 185–193 and 246. Names, roles, values and the reading
 * order come from Chromium's accessibility tree (support/ax.ts); live regions and key shortcuts
 * from the page's attributes, as the browser derives them; step 193 presses Tab.
 */
import { expect } from '@playwright/test';
import { axNodeOf, backendIdOf, firstAnnounced, prop, readingOrder, type AxNode } from '../support/ax';
import { then } from '../support/define';
import type { RoleValue, Target } from '../support/params';
import type { ScenarioWorld } from '../support/world';

const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

then(185, 'the accessible name of {target} is {text}', async (w, { p: [t, name] }) => {
  const n = await axNodeOf(w, t as Target);
  const got = str(n.name?.value);
  if (got !== name) throw new Error(`the accessible name of ${(t as Target).raw} is "${got}"`);
});

/** The accessible value: the value text where the element gives one, else its value. */
function accessibleValue(n: AxNode): string {
  const text = str(prop(n, 'valuetext'));
  return text !== '' ? text : str(n.value?.value);
}

then(186, 'the accessible value of {target} is {text}', async (w, { p: [t, value] }) => {
  const got = accessibleValue(await axNodeOf(w, t as Target));
  if (got !== value) throw new Error(`the accessible value of ${(t as Target).raw} is "${got}"`);
});

/** The roles of the accessibility tree that each `{role}` is announced as (Chromium's names). */
const ROLES: Record<RoleValue, string[]> = {
  'a button': ['button'],
  'a switch': ['switch'],
  'a slider': ['slider'],
  'an adjustable control': ['slider', 'spinbutton'],
  'a link': ['link'],
  'a heading': ['heading'],
  'a text field': ['textbox', 'searchbox'],
  'a group of single choices': ['radiogroup'],
};

then(187, '{target} is announced as {role}', async (w, { p: [t, role] }) => {
  const n = await axNodeOf(w, t as Target);
  const got = str(n.role?.value);
  if (n.ignored) throw new Error(`${(t as Target).raw} is not announced`);
  if (!ROLES[role as RoleValue].includes(got))
    throw new Error(`${(t as Target).raw} is announced as ${got}, not ${role}`);
});

then(188, '{target} offers the accessibility actions {text-list}', async (w, { p: [t, actions] }) => {
  // The web's forms of UI-46's actions (accessibility-and-language: the tape is a slider whose
  // Earlier and Later are the arrow keys; the focusable map offers Zoom in and Zoom out as its + and
  // - keys, named in aria-keyshortcuts).
  const n = await axNodeOf(w, t as Target);
  if (n.ignored) throw new Error(`${(t as Target).raw} is not announced`);
  const focusable = prop(n, 'focusable') === true;
  const role = str(n.role?.value);
  const keys = str(prop(n, 'keyshortcuts')).split(/\s+/);
  for (const a of actions as string[]) {
    const ok =
      a === 'Earlier' || a === 'Later'
        ? focusable && ['slider', 'spinbutton'].includes(role)
        : a === 'Zoom in'
          ? focusable && keys.includes('+')
          : a === 'Zoom out'
            ? focusable && keys.includes('-')
            : null;
    if (ok === null) throw new Error(`UI-46 names no web form of the action ${a}`);
    if (!ok)
      throw new Error(
        `${(t as Target).raw} (${role}, ${focusable ? 'focusable' : 'not focusable'}, key shortcuts "${keys.join(' ')}") does not offer ${a}`,
      );
  }
});

then(189, '{target} is not announced', async (w, { p: [t] }) => {
  // Nothing of it, itself or anything inside, is in the tree that screen readers read.
  const order = await readingOrder(w);
  const at = firstAnnounced(order, await backendIdOf(w, t as Target));
  if (at !== null)
    throw new Error(
      `${(t as Target).raw} is announced: ${str(order[at]!.role?.value)} "${str(order[at]!.name?.value)}"`,
    );
});

/** The politeness of the live region that an element's changes are announced in: the nearest
 *  ancestor-or-self with `aria-live`, else with a live role (status and log: polite; alert:
 *  assertive; marquee, timer: off), or an `<output>` (status). Null: no live region. */
async function politeness(w: ScenarioWorld, t: Target): Promise<string | null> {
  const el = await w.element(t);
  return el.evaluate((e) => {
    for (let a: Element | null = e; a; a = a.parentElement) {
      const live = a.getAttribute('aria-live');
      if (live !== null) return live;
      const role = a.getAttribute('role') ?? (a.tagName === 'OUTPUT' ? 'status' : null);
      if (role === 'status' || role === 'log') return 'polite';
      if (role === 'alert') return 'assertive';
      if (role === 'marquee' || role === 'timer') return 'off';
    }
    return null;
  });
}

then(190, '{target} is announced politely when it changes', async (w, { p: [t] }) => {
  const p = await politeness(w, t as Target);
  if (p !== 'polite')
    throw new Error(`${(t as Target).raw} lies in ${p === null ? 'no live region' : `a live region that is ${p}`}`);
});

then(246, '{target} is not announced when it changes', async (w, { p: [t] }) => {
  const p = await politeness(w, t as Target);
  if (p !== null && p !== 'off') throw new Error(`${(t as Target).raw} lies in a live region that is ${p}`);
});

then(191, 'the screen reader reads {target-list} in this order', async (w, { p: [targets] }) => {
  const order = await readingOrder(w);
  const at: number[] = [];
  for (const t of targets as Target[]) {
    const i = firstAnnounced(order, await backendIdOf(w, t));
    if (i === null) throw new Error(`${t.raw} is not announced`);
    at.push(i);
  }
  for (let i = 1; i < at.length; i += 1) {
    if (at[i]! <= at[i - 1]!)
      throw new Error(`${(targets as Target[])[i]!.raw} is read before ${(targets as Target[])[i - 1]!.raw}`);
  }
});

then(192, '{target} names the key shortcuts {text}', async (w, { p: [t, keys] }) => {
  const el = await w.element(t as Target);
  const v = await el.evaluate(
    (e) =>
      window.__sunshineBddHelpers!.operated(e).getAttribute('aria-keyshortcuts') ?? e.getAttribute('aria-keyshortcuts'),
  );
  expect(v, `the aria-keyshortcuts of ${(t as Target).raw}`).toBe(keys);
});

then(193, '{target} can be reached with the Tab key', async (w, { p: [t] }) => {
  // The Tab key moves through the page's tab order and, past its end, starts again from the start of
  // the page. The definitions press Tab until the focus reaches the element (or the element it
  // wraps), or until it comes back to an element it was on (a whole round: not reached). The focus
  // is given back to where it was afterwards.
  const page = w.requirePage();
  const el = await w.element(t as Target);
  const before = await page.evaluateHandle(() => document.activeElement);
  const seen: string[] = [];
  let reached = false;
  try {
    for (let i = 0; i < 400 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      await w.idle();
      const r = await el.evaluate((e) => {
        const a = document.activeElement;
        const h = window.__sunshineBddHelpers!;
        if (a && (a === e || a === h.operated(e))) return { reached: true, key: '' };
        // A key of the focused element: its path in the document.
        const path: number[] = [];
        for (let n: Element | null = a; n && n.parentElement; n = n.parentElement)
          path.unshift([...n.parentElement.children].indexOf(n));
        return { reached: false, key: a && a !== document.body ? path.join('.') : '' };
      });
      if (r.reached) reached = true;
      else if (r.key !== '') {
        if (seen.includes(r.key)) break;
        seen.push(r.key);
      }
    }
  } finally {
    await before.evaluate((b) => {
      if (b instanceof HTMLElement && b !== document.body) b.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement | null)?.blur();
    });
    await w.idle();
  }
  if (!reached)
    throw new Error(
      `the Tab key does not reach ${(t as Target).raw}: it goes through ${seen.length} elements and back`,
    );
});
