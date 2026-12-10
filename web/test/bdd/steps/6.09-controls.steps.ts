/** STEPS.md 6.9 Taps, typing, keys and controls: steps 79–82, 84–99 and 221 (83 is for the apps). */
import { when } from '../support/define';
import { isMap, KEYS, switchState, tapTarget, trackingReturn } from '../support/actions';
import type { ClockValue, DateValue, Dir, Target } from '../support/params';
import type { ScenarioWorld, XY } from '../support/world';

const id = (testId: string): Target => ({ kind: 'id', id: testId, raw: `#${testId}` });
const text = (t: string): Target => ({ kind: 'text', text: t, raw: t });
const UNIT: Record<Dir, XY> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};

when(79, 'the user taps {target}( in {target})', async (w, { p: [t, within] }) => {
  // On a link in a line, on the link's text; the second target narrows where the first is looked
  // for. σ for #location-button and a search result (5.3).
  await tapTarget(w, t as Target, within as Target | undefined);
});

when(80, 'the user drags {target} {n} pt {dir}', async (w, { p: [t, n, dir] }) => {
  // One drag that starts at the element's centre.
  const el = await w.element(t as Target);
  const b = await el.evaluate((e) => window.__sunshineBddHelpers!.box(e));
  const a = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const u = UNIT[dir as Dir];
  await w.drag(a, { x: a.x + u.x * (n as number), y: a.y + u.y * (n as number) });
  await w.sigma();
});

when(81, 'the user goes back', async (w) => {
  // The browser's back button (UI-2, WEB-9). When it leaves the website, the app's page is gone:
  // the world and the records are taken before.
  await trackingReturn(w, async () => {
    const page = w.requirePage();
    const before = page.url();
    await w.takeSnapshotIfLeaving(async () => {
      await page.goBack({ waitUntil: 'commit' });
      return page.url() !== before && !page.url().startsWith(`${w.origin}/`);
    });
  });
});

when(82, 'the user taps outside the dialog', async (w) => {
  // A tap on the window's point farthest from the open dialog's bounds (the backdrop).
  const page = w.requirePage();
  const d = await page.evaluate(() => {
    const open = [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]')].filter((e) =>
      window.__sunshineBddHelpers!.rendered(e),
    );
    return open.length === 1 ? window.__sunshineBddHelpers!.box(open[0]!) : open.length;
  });
  if (typeof d === 'number') throw new Error(`${d} dialogs are open; the step needs one`);
  const candidates: XY[] = [
    { x: 4, y: 4 },
    { x: w.dev.width - 4, y: 4 },
    { x: 4, y: w.dev.height - 4 },
    { x: w.dev.width - 4, y: w.dev.height - 4 },
    { x: w.dev.width / 2, y: 4 },
    { x: w.dev.width / 2, y: w.dev.height - 4 },
  ];
  const outside = (p: XY): number => Math.max(d.x - p.x, p.x - (d.x + d.width), d.y - p.y, p.y - (d.y + d.height));
  const best = candidates.sort((a, b) => outside(b) - outside(a))[0]!;
  if (outside(best) <= 0) throw new Error('the dialog covers the whole window: there is no outside to tap');
  await w.tapAt(best);
});

when(84, 'the user types {text}( in {target})', async (w, { p: [s, t] }) => {
  // Into the focused field (or the target, focused first), one character at a time, each a change
  // of the text (SRCH-5), all at the current S.
  const page = w.requirePage();
  if (t !== undefined)
    await (
      await w.element(t as Target)
    ).evaluate((e) => (window.__sunshineBddHelpers!.operated(e) as HTMLElement).focus());
  await page.keyboard.type(await w.resolveText(s as string));
});

when(85, 'the user replaces the text of {target} with {text}', async (w, { p: [t, s] }) => {
  // One change of the whole text.
  const el = await w.element(t as Target);
  const field = await el.evaluateHandle((e) => window.__sunshineBddHelpers!.operated(e));
  await field.asElement()!.fill(await w.resolveText(s as string));
});

when(86, 'the user presses {text}( on {target})', async (w, { p: [key, t] }) => {
  const k = KEYS[key as string];
  if (!k) throw new Error(`step 86 takes the keys ${Object.keys(KEYS).join(', ')}, not ${key}`);
  const page = w.requirePage();
  const el = t === undefined ? null : await w.element(t as Target);
  if (el) await el.evaluate((e) => (window.__sunshineBddHelpers!.operated(e) as HTMLElement).focus());
  const onMap = el
    ? await isMap(el)
    : await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'map');
  await trackingReturn(w, async () => {
    await page.keyboard.press(k);
  });
  if (onMap) await w.sigma();
});

/** UI-46 on the web: the keys of the accessibility actions. */
const ACTION_KEYS: Record<string, string> = {
  Earlier: 'ArrowLeft',
  Later: 'ArrowRight',
  'Zoom in': '+',
  'Zoom out': '-',
};

when(87, 'the user performs the accessibility action {text} on {target}', async (w, { p: [action, t] }) => {
  const key = ACTION_KEYS[action as string];
  if (!key) throw new Error(`UI-46 names no key for the action ${action} on the web`);
  const el = await w.element(t as Target);
  await el.evaluate((e) => (window.__sunshineBddHelpers!.operated(e) as HTMLElement).focus());
  await w.requirePage().keyboard.press(key);
  if (await isMap(el)) await w.sigma();
});

when(88, 'the user turns {target} on/off', async (w, { p: [t], alt: [state] }) => {
  // Taps the switch unless it is already in that state.
  if ((await switchState(w, t as Target)) !== (state === 'on')) await tapTarget(w, t as Target);
});

/** The slider's value text: its accessible value (`aria-valuetext`, else its value). */
async function sliderText(w: ScenarioWorld, t: Target): Promise<string> {
  const el = await w.element(t);
  return el.evaluate((e) => {
    const c = window.__sunshineBddHelpers!.operated(e);
    return (
      c.getAttribute('aria-valuetext') ??
      (c instanceof HTMLInputElement ? c.value : (c.getAttribute('aria-valuenow') ?? ''))
    );
  });
}

/**
 * Steps 89 and 90: drags the slider's thumb to the stop whose value text is the text. The finger
 * goes down on the thumb (at the position of the current value on a native range input) and moves
 * along the track 1 pt at a time, first towards the end, then back to the start, until the value
 * text is the one asked for; the app is idle at each reading.
 */
async function dragSlider(w: ScenarioWorld, t: Target, wanted: string): Promise<XY> {
  const el = await w.element(t);
  const g = await el.evaluate((e) => {
    const c = window.__sunshineBddHelpers!.operated(e) as HTMLInputElement;
    const r = c.getBoundingClientRect();
    const min = Number(c.min || 0);
    const max = Number(c.max || 100);
    const v = Number(c.value);
    return { x: r.x, y: r.y + r.height / 2, width: r.width, frac: max > min ? (v - min) / (max - min) : 0 };
  });
  // Chromium's thumb is 16 px wide: its centre runs from 8 px to width − 8 px.
  const half = Math.min(8, g.width / 4);
  const xAt = (f: number): number => g.x + half + f * (g.width - 2 * half);
  let at: XY = { x: xAt(g.frac), y: g.y };
  await w.pressAt(at);
  await w.idle();
  if ((await sliderText(w, t)) === wanted) return at;
  for (const end of [g.x + g.width - 1, g.x + 1]) {
    const dir = Math.sign(end - at.x);
    while (dir !== 0 && (end - at.x) * dir > 0) {
      const next = { x: at.x + dir, y: at.y };
      await w.moveHeld(at, next);
      at = next;
      await w.idle();
      if ((await sliderText(w, t)) === wanted) return at;
    }
  }
  await w.liftHeld();
  throw new Error(`no stop of ${t.raw} has the value text ${wanted}`);
}

when(89, 'the user moves the slider {target} to {text}', async (w, { p: [t, s] }) => {
  await dragSlider(w, t as Target, s as string);
  await w.liftHeld();
});

when(90, 'the user moves the slider {target} to {text} without letting go', async (w, { p: [t, s] }) => {
  const at = await dragSlider(w, t as Target, s as string);
  w.held = { kind: 'slider', at };
});

when(91, 'the user lets go of the slider', async (w) => {
  if (!w.held || w.held.kind !== 'slider') throw new Error('no slider is held (step 90)');
  w.held = null;
  await w.liftHeld();
});

/** Steps 92, 93: the dialogs' fields of the website (UI-49, architecture section 5). */
async function fillField(w: ScenarioWorld, field: string, value: string): Promise<void> {
  const el = await w.element(id(field));
  await el.fill(value);
}

when(92, 'the user picks {date} in the date dialog', async (w, { p: [d] }) => {
  // Sets the open date dialog's value, without confirming: `#date-dialog-field` is an
  // <input type="date">, filled as YYYY-MM-DD.
  await fillField(w, 'date-dialog-field', (d as DateValue).text);
});

when(93, 'the user picks {clock} in the clock dialog', async (w, { p: [c] }) => {
  // `#time-dialog-field` is a 24-hour text field, filled as HH:MM (architecture §11 D1).
  await fillField(w, 'time-dialog-field', (c as ClockValue).text);
});

when(94, 'the user searches for {text}', async (w, { p: [s] }) => {
  // Taps #coordinates-label, types the text (step 84), then 1 s passes.
  await tapTarget(w, id('coordinates-label'));
  await w.idle();
  await w.requirePage().keyboard.type(await w.resolveText(s as string));
  await w.idle();
  await w.advance(1000);
});

when(95, 'the user selects the date {date}', async (w, { p: [d] }) => {
  await tapTarget(w, id('date-button'));
  await fillField(w, 'date-dialog-field', (d as DateValue).text);
  await w.idle();
  await tapTarget(w, id('date-dialog-ok'));
});

when(96, 'the user selects the time {clock}', async (w, { p: [c] }) => {
  await tapTarget(w, id('selected-time'));
  await fillField(w, 'time-dialog-field', (c as ClockValue).text);
  await w.idle();
  await tapTarget(w, id('time-dialog-ok'));
});

when(97, 'the user chooses {text} for {text}', async (w, { p: [option, entry] }) => {
  // On the Settings page: taps the choice entry whose label is the second text, then the option
  // that is the first (SET-3), in the choice dialog.
  await tapTarget(w, text(entry as string));
  await tapTarget(w, text(option as string), id('choice-dialog'));
});

when(98, 'the user scrolls {target} up/down by {n} pt', async (w, { p: [t, n], alt: [dir] }) => {
  // Scrolls the scrolling element (the target or the nearest that scrolls around it) as the
  // platform's scroll action does, by exactly that much.
  const el = await w.element(t as Target);
  await el.evaluate(
    (e, dy) => {
      const s = window.__sunshineBddHelpers!.scroller(e) ?? e;
      s.scrollBy({ top: dy, behavior: 'instant' });
    },
    (n as number) * (dir === 'down' ? 1 : -1),
  );
});

when(99, 'the user scrolls {target} until {target} is in view', async (w, { p: [t, inner] }) => {
  // The least scrolling of the first that shows the second whole inside its visible part.
  const box = await w.element(t as Target);
  const el = await w.element(inner as Target, t as Target);
  await box.evaluate((b, e) => {
    const s = (window.__sunshineBddHelpers!.scroller(b) ?? b) as Element;
    const sr = s.getBoundingClientRect();
    const er = (e as Element).getBoundingClientRect();
    let dy = 0;
    if (er.top < sr.top) dy = er.top - sr.top;
    else if (er.bottom > sr.bottom) dy = Math.min(er.bottom - sr.bottom, er.top - sr.top);
    s.scrollBy({ top: dy, behavior: 'instant' });
  }, el);
});

when(221, 'the text/bounds of {target} is/are noted as {label}', async (w, { alt: [what], p: [t, label] }) => {
  // Records, for the rest of the scenario, the element's visible text (3.4) or visible bounds (6.11).
  const el = await w.element(t as Target);
  const note = w.notes.get(label as string) ?? {};
  if (what === 'text') note.text = await el.evaluate((e) => window.__sunshineBddHelpers!.visibleText(e));
  else note.bounds = await el.evaluate((e) => window.__sunshineBddHelpers!.visibleBounds(e));
  w.notes.set(label as string, note);
});
