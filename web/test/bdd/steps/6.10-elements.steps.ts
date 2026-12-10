/** STEPS.md 6.10 Element checks: steps 100–112, 114–118, 120–123 and 222–225 (113 and 119 are for
 *  the apps). Each reads the page as it is when the app is idle (5.2); none waits for a state. */
import { expect } from '@playwright/test';
import { findOrNull, shownElement, switchState } from '../support/actions';
import { then, unavailable } from '../support/define';
import {
  countHolds,
  type Count,
  type DateValue,
  type ClockValue,
  type Target,
  type TextTolerance,
} from '../support/params';
import { compareLines, compareWithTolerance, matchPattern, type PlaceholderRow } from '../support/text';
import type { ScenarioWorld } from '../support/world';

const id = (testId: string): Target => ({ kind: 'id', id: testId, raw: `#${testId}` });

/** The visible text (3.4) of a shown element. */
async function visibleText(w: ScenarioWorld, t: Target): Promise<string> {
  const el = await shownElement(w, t);
  return el.evaluate((e) => window.__sunshineBddHelpers!.visibleText(e));
}

then(100, '{target} is( not) shown', async (w, { p: [t], opt: [not] }) => {
  // While the app is not running (closed, or left by the back), nothing of it is shown.
  const el = w.running ? await findOrNull(w, t as Target) : null;
  const shown = el ? await el.evaluate((e) => window.__sunshineBddHelpers!.shown(e)) : false;
  if (not && shown) throw new Error(`${(t as Target).raw} is shown`);
  if (!not && !shown)
    throw new Error(`${(t as Target).raw} is not shown${el ? ' (it is there, but hidden or on another screen)' : ''}`);
});

then(101, '{target} is fully visible', async (w, { p: [t] }) => {
  const el = await w.element(t as Target);
  const problem = await el.evaluate((e) => window.__sunshineBddHelpers!.fullyVisibleProblem(e));
  if (problem) throw new Error(`${(t as Target).raw} is not fully visible: ${problem}`);
});

then(102, '{target} shows {text}( {text-tolerance})', async (w, { p: [t, s, tol] }) => {
  const actual = await visibleText(w, t as Target);
  const expected = await w.resolveText(s as string);
  if (tol) {
    const problem = compareWithTolerance(actual, expected, tol as TextTolerance);
    if (problem) throw new Error(`${(t as Target).raw} shows "${actual}": ${problem}`);
  } else expect(actual, `the visible text of ${(t as Target).raw}`).toBe(expected);
});

then(103, '{target} shows {text} where:', async (w, { p: [t, s], rows }) => {
  const actual = await visibleText(w, t as Target);
  const problem = matchPattern(
    actual,
    s as string,
    rows as unknown as PlaceholderRow[],
    await w.fixedPlaceholders(s as string),
  );
  if (problem) throw new Error(`${(t as Target).raw}: ${problem}`);
});

then(104, '{target} shows the lines:', async (w, { p: [t], rows }) => {
  const el = await shownElement(w, t as Target);
  const actual = await el.evaluate((e) => window.__sunshineBddHelpers!.lines(e));
  const expected = rows.map((r) => r['line']!);
  const fixed = await w.fixedPlaceholders(expected.join('\n'));
  const problem = compareLines(actual, expected, fixed);
  if (problem) throw new Error(`${(t as Target).raw}: ${problem}`);
});

then(105, '{target} wraps into the lines( {text-tolerance}):', async (w, { p: [t, tol], rows }) => {
  const el = await shownElement(w, t as Target);
  const actual = await el.evaluate((e) => window.__sunshineBddHelpers!.wrappedLines(e));
  const expected = await Promise.all(rows.map((r) => w.resolveText(r['line']!)));
  if (actual.length !== expected.length) {
    throw new Error(
      `${(t as Target).raw} wraps into ${actual.length} lines ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
    );
  }
  expected.forEach((e, i) => {
    const problem = tol
      ? compareWithTolerance(actual[i]!, e, tol as TextTolerance)
      : actual[i] === e
        ? null
        : `"${actual[i]}" is not "${e}"`;
    if (problem) throw new Error(`${(t as Target).raw}, line ${i + 1}: ${problem}`);
  });
});

then(106, '{target} is enabled/disabled', async (w, { p: [t], alt: [state] }) => {
  const el = await shownElement(w, t as Target);
  const disabled = await el.evaluate((e) => {
    const c = window.__sunshineBddHelpers!.operated(e);
    return (
      c.matches(':disabled') ||
      c.closest('[aria-disabled="true"]') !== null ||
      e.closest('[aria-disabled="true"]') !== null
    );
  });
  if (disabled !== (state === 'disabled'))
    throw new Error(`${(t as Target).raw} is ${disabled ? 'disabled' : 'enabled'}`);
});

then(107, '{target} is( not) selected', async (w, { p: [t], opt: [not] }) => {
  // A toggle segment (aria-pressed, aria-checked of a radio, a checked input) or an option marked
  // in a choice dialog (aria-selected, aria-checked, checked); on the element or the one it wraps.
  const el = await shownElement(w, t as Target);
  const selected = await el.evaluate((e) => {
    const read = (c: Element): boolean | null => {
      for (const a of ['aria-pressed', 'aria-selected', 'aria-checked']) {
        const v = c.getAttribute(a);
        if (v === 'true' || v === 'false' || v === 'mixed') return v === 'true';
      }
      if (c instanceof HTMLInputElement && (c.type === 'radio' || c.type === 'checkbox')) return c.checked;
      if (c instanceof HTMLOptionElement) return c.selected;
      return null;
    };
    return read(window.__sunshineBddHelpers!.operated(e)) ?? read(e);
  });
  if (selected === null)
    throw new Error(`${(t as Target).raw} exposes no selection state: it is no toggle segment or option`);
  if (selected === !!not) throw new Error(`${(t as Target).raw} is ${selected ? '' : 'not '}selected`);
});

then(108, '{target} is on/off', async (w, { p: [t], alt: [state] }) => {
  await shownElement(w, t as Target);
  const on = await switchState(w, t as Target);
  if (on !== (state === 'on')) throw new Error(`${(t as Target).raw} is ${on ? 'on' : 'off'}`);
});

then(109, '{target} has the keyboard focus', async (w, { p: [t] }) => {
  const el = await w.element(t as Target);
  const focused = await el.evaluate((e) => {
    const a = document.activeElement;
    return document.hasFocus() && a !== null && (a === e || a === window.__sunshineBddHelpers!.operated(e));
  });
  if (!focused) {
    const who = await w
      .requirePage()
      .evaluate(() =>
        document.activeElement ? window.__sunshineBddHelpers!.describeElement(document.activeElement) : 'nothing',
      );
    throw new Error(`${(t as Target).raw} does not have the keyboard focus; ${who} has it`);
  }
});

then(110, 'the search results are:', async (w, { rows, header }) => {
  for (const h of header)
    if (!['title', 'line', 'distance'].includes(h)) throw new Error(`step 110 has no column ${h}`);
  const count = await w.requirePage().evaluate(() => {
    const h = window.__sunshineBddHelpers!;
    let n = 0;
    while (h.byTestId(`search-result-${n + 1}`).some(h.shown)) n += 1;
    return n;
  });
  if (count !== rows.length) throw new Error(`${count} search results are shown, expected ${rows.length}`);
  for (let i = 0; i < rows.length; i += 1) {
    const within = id(`search-result-${i + 1}`);
    for (const h of header) {
      const actual = await visibleText(w, id(`search-result-${i + 1}-${h}`));
      const expected = await w.resolveText(rows[i]![h]!);
      if (actual !== expected) throw new Error(`${within.raw}'s ${h} is "${actual}", expected "${expected}"`);
    }
  }
});

/** WHATWG serialization of an address (step 111). */
const serialized = (u: string): string => {
  try {
    return new URL(u).href;
  } catch {
    return u;
  }
};

then(111, 'the address {text} is opened outside the app', async (w, { p: [s] }) => {
  const wanted = serialized(await w.resolveText(s as string));
  const hit = w.opened.filter((o) => serialized(o.url) === wanted);
  if (hit.length === 0) {
    throw new Error(`${wanted} was not opened; opened: ${w.opened.map((o) => o.url).join(', ') || 'nothing'}`);
  }
  if (!hit.some((o) => o.newTab)) throw new Error(`${wanted} was opened in the app's own tab, not in a new tab`);
  // The app's screen stays as it was: its page still holds the app.
  if (!w.running || !w.requirePage().url().startsWith(`${w.origin}/`)) throw new Error("the app's page did not stay");
});

then(112, 'no address has been opened outside the app', async (w) => {
  if (w.opened.length > 0) throw new Error(`opened: ${w.opened.map((o) => o.url).join(', ')}`);
});

then(
  114,
  'the choice dialog {text} lists the options {text-list}, with {text} marked',
  async (w, { p: [title, options, marked] }) => {
    const dialog = await shownElement(w, id('choice-dialog'));
    const read = await dialog.evaluate((d) => {
      const h = window.__sunshineBddHelpers!;
      // The title: the dialog's accessible name from aria-labelledby or aria-label, else its heading.
      const ids = d.getAttribute('aria-labelledby');
      const title = ids
        ? ids
            .split(/\s+/)
            .map((i) => document.getElementById(i))
            .filter((e): e is HTMLElement => !!e)
            .map((e) => h.visibleText(e))
            .join(' ')
        : (d.getAttribute('aria-label') ??
          (() => {
            const hd = d.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]');
            return hd ? h.visibleText(hd) : null;
          })());
      const opts = [...d.querySelectorAll('[data-testid^="choice-option-"]')].filter(h.shown).map((o) => {
        const c = h.operated(o);
        const states = [
          c.getAttribute('aria-checked'),
          c.getAttribute('aria-selected'),
          o.getAttribute('aria-checked'),
          o.getAttribute('aria-selected'),
        ];
        const checked = (c instanceof HTMLInputElement && c.checked) || states.includes('true');
        return { text: h.visibleText(o), marked: checked };
      });
      return { title, opts };
    });
    if (read.title !== title) throw new Error(`the choice dialog is titled "${read.title}", not "${title}"`);
    const texts = read.opts.map((o) => o.text);
    expect(texts, 'the options of #choice-dialog').toEqual(options as string[]);
    const markedOnes = read.opts.filter((o) => o.marked).map((o) => o.text);
    expect(markedOnes, 'the marked options').toEqual([marked as string]);
  },
);

then(115, 'the date dialog is open at {date}', async (w, { p: [d] }) => {
  await shownElement(w, id('date-dialog'));
  const field = await shownElement(w, id('date-dialog-field'));
  const v = await field.evaluate((e) => (window.__sunshineBddHelpers!.operated(e) as HTMLInputElement).value);
  if (v !== (d as DateValue).text) throw new Error(`the date dialog is open at "${v}", not ${(d as DateValue).text}`);
});

then(116, 'the clock dialog is open at {clock}', async (w, { p: [c] }) => {
  // #time-dialog-field is the 24-hour text field `HH:MM` (architecture §11 D1): its hours run from
  // 0 to 23 by its format; the dialog offers no AM/PM choice when no control or text in it reads
  // AM or PM and its field is no <input type="time"> (whose clock follows the locale).
  const dialog = await shownElement(w, id('time-dialog'));
  const field = await shownElement(w, id('time-dialog-field'));
  const f = await field.evaluate((e) => {
    const c = window.__sunshineBddHelpers!.operated(e) as HTMLInputElement;
    return { tag: c.tagName.toLowerCase(), type: c.type, value: c.value };
  });
  if (f.tag !== 'input' || f.type === 'time')
    throw new Error(`#time-dialog-field is <${f.tag} type="${f.type}">, not a 24-hour text field`);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.value))
    throw new Error(`#time-dialog-field holds "${f.value}", not a 24-hour HH:MM`);
  if (f.value !== (c as ClockValue).text)
    throw new Error(`the clock dialog is open at ${f.value}, not ${(c as ClockValue).text}`);
  const ampm = await dialog.evaluate(
    (d) =>
      /\b(AM|PM|a\.m\.|p\.m\.)\b/i.test(window.__sunshineBddHelpers!.visibleText(d)) ||
      d.querySelector('select') !== null,
  );
  if (ampm) throw new Error('the clock dialog offers an AM/PM choice');
});

then(117, 'the date dialog offers the dates from {date} to {date}', async (w, { p: [a, b] }) => {
  await shownElement(w, id('date-dialog'));
  const field = await shownElement(w, id('date-dialog-field'));
  const r = await field.evaluate((e) => {
    const c = window.__sunshineBddHelpers!.operated(e) as HTMLInputElement;
    return { type: c.type, min: c.min, max: c.max };
  });
  if (r.type !== 'date') throw new Error(`#date-dialog-field is no <input type="date"> but type "${r.type}"`);
  // YYYY-MM-DD strings compare as dates; an empty min or max sets no bound.
  if (r.min !== '' && r.min > (a as DateValue).text)
    throw new Error(`the earliest date is ${r.min}, after ${(a as DateValue).text}`);
  if (r.max !== '' && r.max < (b as DateValue).text)
    throw new Error(`the latest date is ${r.max}, before ${(b as DateValue).text}`);
});

then(118, 'no dialog is shown', async (w) => {
  // The app's dialogs, the browser's own (alert, confirm, prompt: recorded at this step), the
  // location prompt of the simulated platform and the notification prompt.
  const page = w.requirePage();
  const open = await page.evaluate(() =>
    window.__sunshineBddHelpers!.openDialogs().map((d) => window.__sunshineBddHelpers!.describeElement(d)),
  );
  if (open.length > 0) throw new Error(`a dialog is shown: ${open.join(', ')}`);
  const js = w.jsDialogs.filter((d) => d.step === w.stepIndex);
  if (js.length > 0) throw new Error(`a dialog of the browser is open: ${js[0]!.message}`);
  if (await w.seam((api) => api.world.promptOpen(), null)) throw new Error('the location prompt is shown');
});

then(120, 'the screen holds no control other than {target-list}', async (w, { p: [targets] }) => {
  const list = (targets as Target[]).map((t) => [t.kind, t.kind === 'id' ? t.id : t.text] as const);
  const page = w.requirePage();
  const { controls } = await page.evaluate((l) => {
    const h = window.__sunshineBddHelpers!;
    return { controls: h.strayControls(l.map(([k, v]) => h.find(k, v, null))).controls };
  }, list);
  if (controls.length > 0) throw new Error(`other controls are on the screen: ${controls.join(', ')}`);
  // Elements that react to a tap through a listener of their own (the browser's debugger).
  if (!w.cdp) unavailable('step 120 reads event listeners through the Chromium debugger');
  const expr = `(() => { const h = window.__sunshineBddHelpers; return h.strayControls(${JSON.stringify(list)}.map(([k, v]) => h.find(k, v, null))).candidates; })()`;
  const arr = await w.cdp.send('Runtime.evaluate', { expression: expr, returnByValue: false });
  if (!arr.result.objectId) throw new Error('the page gave no elements');
  const props = await w.cdp.send('Runtime.getProperties', { objectId: arr.result.objectId, ownProperties: true });
  const tapTypes = new Set([
    'click',
    'dblclick',
    'auxclick',
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'touchstart',
    'touchend',
  ]);
  const reacting: string[] = [];
  for (const p of props.result) {
    if (!/^\d+$/.test(p.name) || !p.value?.objectId) continue;
    const { listeners } = await w.cdp.send('DOMDebugger.getEventListeners', { objectId: p.value.objectId, depth: 0 });
    const types = [...new Set(listeners.filter((l) => tapTypes.has(l.type)).map((l) => l.type))];
    if (types.length === 0) continue;
    const d = await w.cdp.send('Runtime.callFunctionOn', {
      objectId: p.value.objectId,
      functionDeclaration: 'function () { return window.__sunshineBddHelpers.describeElement(this); }',
      returnByValue: true,
    });
    reacting.push(`${d.result.value as string} (${types.join(', ')})`);
  }
  await w.cdp.send('Runtime.releaseObject', { objectId: arr.result.objectId });
  if (reacting.length > 0) throw new Error(`other elements react to a tap: ${reacting.join(', ')}`);
});

then(121, "the browser's address is the same as at the launch", async (w) => {
  const now = w.requirePage().url();
  if (now !== w.launchUrl) throw new Error(`the address is ${now}, at the launch it was ${w.launchUrl}`);
});

then(122, "the page's robots directive is {text}", async (w, { p: [s] }) => {
  const metas = await w
    .requirePage()
    .evaluate(() =>
      [...document.querySelectorAll('meta[name]')]
        .filter((m) => m.getAttribute('name')!.toLowerCase() === 'robots')
        .map((m) => m.getAttribute('content')),
    );
  if (metas.length !== 1) throw new Error(`the page has ${metas.length} robots meta elements`);
  if (metas[0] !== s) throw new Error(`the robots directive is "${metas[0]}", not "${s}"`);
});

then(123, "the website's file {text} has the lines:", async (w, { p: [path], rows }) => {
  // Fetched from the website's root as served (not through the app). A final line break ends the
  // last line; it does not start an empty one.
  const res = await fetch(new URL(path as string, `${w.origin}/`));
  if (res.status !== 200) throw new Error(`${path} is answered with HTTP ${res.status}`);
  const text = await res.text();
  const lines = text.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  const expected = await Promise.all(rows.map((r) => w.resolveText(r['line']!)));
  expect(lines, `the lines of ${path}`).toEqual(expected);
});

then(222, '{target} shows the text noted as {label}', async (w, { p: [t, label] }) => {
  const note = w.notes.get(label as string);
  if (note?.text === undefined) throw new Error(`no text is noted as ${label}`);
  const actual = await visibleText(w, t as Target);
  if (actual !== note.text)
    throw new Error(`${(t as Target).raw} shows "${actual}", the text noted as ${label} is "${note.text}"`);
});

then(223, '{target} is( not) underlined', async (w, { p: [t], opt: [not] }) => {
  const el = await shownElement(w, t as Target);
  const c = await el.evaluate((e) => window.__sunshineBddHelpers!.underlineCounts(e));
  if (c.underlined + c.plain === 0) throw new Error(`${(t as Target).raw} shows no text`);
  if (!not && c.plain > 0)
    throw new Error(`${c.plain} of ${c.underlined + c.plain} characters of ${(t as Target).raw} are not underlined`);
  if (not && c.underlined > 0) throw new Error(`${c.underlined} characters of ${(t as Target).raw} are underlined`);
});

then(224, '{target} is the HTML element {text}', async (w, { p: [t, tag] }) => {
  const el = await w.element(t as Target);
  const actual = await el.evaluate((e) => window.__sunshineBddHelpers!.operated(e).tagName.toLowerCase());
  if (actual !== tag) throw new Error(`${(t as Target).raw} is <${actual}>, not <${tag}>`);
});

then(
  225,
  "the debug box's {text} line counts {count} network/storage/memory tile/tiles",
  async (w, { p: [label, count], alt: [source] }) => {
    // DEBUG_TILE_LINE_FORMAT of the contract: `<label> <total> (<n> network, <m> memory, <u> unavailable)`.
    const el = await shownElement(w, id('debug-box'));
    const lines = await el.evaluate((e) => window.__sunshineBddHelpers!.lines(e));
    const line = lines.filter((l) => l.startsWith(`${label as string} `));
    if (line.length !== 1)
      throw new Error(`the debug box has ${line.length} lines that start with "${label}": ${JSON.stringify(lines)}`);
    const m = new RegExp(`(\\d+) ${source}\\b`).exec(line[0]!);
    const n = m ? Number(m[1]) : 0;
    if (!countHolds(count as Count, n))
      throw new Error(`"${line[0]}" counts ${n} ${source} tiles, not ${(count as Count).text}`);
  },
);
