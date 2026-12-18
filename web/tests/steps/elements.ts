// The element checks (openspec/STEPS.md 6.10): steps 101, 103 to 112, 114 to 118, 120 to 123, 222, 224,
// 225 and 264 (100 and 102 are in base.ts). Package 11; step 264: change web-0-13.
//
// Every check reads the page once and compares as 3.8 says; none waits for a state. A target is found as
// 3.2 says (`world.one`): a check of an element that is not on the screen fails at once. Where a step reads
// a state that the platform's accessibility carries (selected, on, disabled, focus, a name), it reads the
// element that carries the test id, or, where the id sits on a wrapper, the one control inside it that
// lies inside no other test id (`a11y.ts`, `operable`).

import { textDifference } from '../harness/compare.ts';
import { sameAddress } from '../harness/links.ts';
import {
  alternatives,
  arg,
  args,
  clock,
  count,
  countHolds,
  date,
  label,
  optionals,
  type Target,
  targetList,
  targetText,
  text,
  textList,
  textTolerance,
  withPlaceholders,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import {
  column,
  debugTileCount,
  fileLines,
  lineMatches,
  linesDifference,
  matchWhere,
  readWhereTable,
} from '../harness/text.ts';
import type { World } from '../harness/world.ts';

const id = (testId: string): Target => ({ kind: 'id', id: testId });

/** A target that must be on the screen and shown. */
async function shownOne(world: World, target: Target) {
  const locator = await world.one(target);
  if (!(await world.dom(locator, 'shown'))) throw new Error(`${targetText(target)} is hidden`);
  return locator;
}

// --- 101 -------------------------------------------------------------------------------------------------

/**
 * In the page: null when the element lies entirely inside the window and inside the visible part of every
 * element around it that clips it (an `overflow` other than `visible`, by the rules of containing blocks for
 * `absolute` and `fixed`), and no other element covers any part of it; else why not. Edges are compared
 * with ±0.5 pt (3.8). Covering is sampled on a grid of 9 × 9 points of its box, 1 pt inside its edges: at each point where the
 * element itself is hit, an element above it that is not around it and paints something there (a
 * background, a border, a shadow, text, an image, a drawing or a form control) covers it. For the sampling
 * every element takes pointer events for a moment, so that an overlay that lets taps through still counts
 * as covering.
 */
function fullyVisible(element: Element): string | null {
  const E = 0.5;
  const doc = element.ownerDocument;
  const view = doc.defaultView as Window;
  const describe = (e: Element): string => {
    const testId = e.getAttribute('data-testid');
    if (testId) return `#${testId}`;
    const around = e.parentElement?.closest('[data-testid]');
    return `<${e.tagName.toLowerCase()}>${around ? ` in #${around.getAttribute('data-testid')}` : ''}`;
  };
  const r = (n: number): number => Math.round(n * 10) / 10;
  const box = element.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return 'it has no size on the screen';
  if (box.left < -E || box.top < -E || box.right > view.innerWidth + E || box.bottom > view.innerHeight + E) {
    return `it is not entirely inside the window of ${view.innerWidth} × ${view.innerHeight} pt: its box is (${r(box.left)}, ${r(box.top)}) to (${r(box.right)}, ${r(box.bottom)})`;
  }
  let position = view.getComputedStyle(element).position;
  for (let at = element.parentElement; at && at !== doc.body && at !== doc.documentElement; at = at.parentElement) {
    const style = view.getComputedStyle(at);
    const containing =
      style.transform !== 'none' ||
      style.filter !== 'none' ||
      style.contain.includes('paint') ||
      style.perspective !== 'none';
    const positioned = style.position !== 'static';
    // Whether `at` lies on the chain of containing blocks of the box: only those clip it.
    const containsIt = position === 'fixed' ? containing : position === 'absolute' ? positioned || containing : true;
    if (containsIt && (style.overflowX !== 'visible' || style.overflowY !== 'visible')) {
      const outer = at.getBoundingClientRect();
      const left = outer.left + at.clientLeft;
      const top = outer.top + at.clientTop;
      const right = left + at.clientWidth;
      const bottom = top + at.clientHeight;
      if (box.left < left - E || box.top < top - E || box.right > right + E || box.bottom > bottom + E) {
        return `it is not entirely inside the visible part of ${describe(at)}: its box is (${r(box.left)}, ${r(box.top)}) to (${r(box.right)}, ${r(box.bottom)}), the visible part (${r(left)}, ${r(top)}) to (${r(right)}, ${r(bottom)})`;
      }
    }
    if (containsIt) position = style.position;
  }
  const paints = (e: Element): boolean => {
    const check = (e as Element & { checkVisibility?: (o: object) => boolean }).checkVisibility;
    if (typeof check === 'function' && !check.call(e, { checkOpacity: true, checkVisibilityCSS: true })) return false;
    const tag = e.tagName.toLowerCase();
    if (
      ['img', 'canvas', 'svg', 'video', 'iframe', 'input', 'textarea', 'select', 'button', 'object', 'embed'].includes(
        tag,
      )
    )
      return true;
    if (e.namespaceURI === 'http://www.w3.org/2000/svg') return true;
    const s = view.getComputedStyle(e);
    const opaque = (colour: string): boolean => !/^(transparent|rgba\(.*,\s*0\)|rgb\(.*\/\s*0\))$/.test(colour.trim());
    if (opaque(s.backgroundColor) || s.backgroundImage !== 'none') return true;
    if (s.boxShadow !== 'none' || s.backdropFilter !== 'none') return true;
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const width = Number.parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`));
      if (width > 0 && opaque(s.getPropertyValue(`border-${side.toLowerCase()}-color`))) return true;
    }
    for (const child of e.childNodes) if (child.nodeType === 3 && (child.nodeValue ?? '').trim() !== '') return true;
    return false;
  };
  const sheet = new (view as unknown as { CSSStyleSheet: typeof CSSStyleSheet }).CSSStyleSheet();
  sheet.replaceSync('*, *::before, *::after { pointer-events: auto !important; }');
  // A copy: `adoptedStyleSheets` is a live array, which would hold the added sheet too when it is set back.
  const before = [...doc.adoptedStyleSheets];
  doc.adoptedStyleSheets = [...before, sheet];
  try {
    const N = 9;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        // 1 pt inside the edges: a hit test at an edge may land on the neighbour.
        const x = box.width > 2 ? box.left + 1 + ((box.width - 2) * i) / (N - 1) : box.left + box.width / 2;
        const y = box.height > 2 ? box.top + 1 + ((box.height - 2) * j) / (N - 1) : box.top + box.height / 2;
        const stack = doc.elementsFromPoint(x, y);
        const at = stack.findIndex((e) => e === element || element.contains(e));
        if (at < 0) continue;
        for (const above of stack.slice(0, at)) {
          if (above.contains(element)) continue;
          if (paints(above)) return `${describe(above)} covers it at (${r(x)}, ${r(y)})`;
        }
      }
    }
  } finally {
    doc.adoptedStyleSheets = before;
  }
  return null;
}

// 101: {target} is fully visible
defineStep(101, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const locator = await shownOne(world, target);
  const why = await locator.evaluate(fullyVisible);
  if (why !== null) throw new Error(`${targetText(target)} is not fully visible: ${why}`);
});

// --- texts -----------------------------------------------------------------------------------------------

// 103: {target} shows {text} where:
// The placeholders of {text} itself (`<version>`, `<origin>`) are replaced first. The values of the table:
// `any time` is `H:MM` or `HH:MM` (24-hour); `any number` a decimal number with an optional sign (`-` or
// `−`); `any whole number` digits with an optional sign; `any duration` one or more `{n} {unit}` with the
// units of 3.2 (`8 h 25 min`); `any text` anything, also nothing; `at least {n}` and `at most {n}` a number
// within that bound; a time `HH:MM` or a number without a tolerance must be equal as a time or a number; any
// other value is a text that must be there exactly (text.ts, `placeholderValue`).
defineStep(103, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const pattern = world.written(arg(call, 'text'));
  const values = readWhereTable(call.table);
  const actual = await world.text.of(target);
  const why = matchWhere(actual, pattern, values);
  if (why !== null) throw new Error(`${targetText(target)}: ${why}`);
});

// 104: {target} shows the lines:
// A line is a part of 3.4 (a block: a line, a cell, a row) or a run of text between two `<br>`, read as 3.4
// reads a text; empty lines are left out. `<name>` in a row matches any text, also none.
defineStep(104, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const rows = column(call.table, 'line');
  const lines = await world.text.lines(target);
  const why = linesDifference(lines, rows, (line, row) =>
    lineMatches(line, row) ? null : `\`${line}\` is not \`${row}\``,
  );
  if (why !== null) throw new Error(`${targetText(target)}: ${why}`);
});

// 105: {target} wraps into the lines( {text-tolerance}):
// The rows are read from where the browser draws each character: characters whose boxes share a line of the
// window make a row, in reading order; characters of two blocks side by side in one row are joined by one
// space; white space is made one space and trimmed at the breaks.
defineStep(105, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const written = args(call, 'text-tolerance')[0];
  const tolerance = written === undefined ? null : textTolerance(written);
  const rows = column(call.table, 'line');
  const drawn = await world.text.drawnRows(target);
  const why = linesDifference(drawn, rows, (line, row) => textDifference(line, row, tolerance));
  if (why !== null) throw new Error(`${targetText(target)}: ${why}`);
});

// 222: {target} shows the text noted as {label}
// The note of step 221 is a text, or an object with the text in `text` (package 10 writes it).
defineStep(222, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const name = label(arg(call, 'label'));
  const noted = world.notes.noted(name);
  let expected: string | null = null;
  if (typeof noted === 'string') expected = noted;
  else if (typeof noted === 'object' && noted !== null && typeof (noted as { text?: unknown }).text === 'string') {
    expected = (noted as { text: string }).text;
  }
  if (expected === null) throw new Error(`what is noted as \`${name}\` is no text: step 221 noted its bounds`);
  const actual = await world.text.of(target);
  if (actual !== expected)
    throw new Error(`${targetText(target)} shows \`${actual}\`, the text noted as \`${name}\` is \`${expected}\``);
});

// --- states ----------------------------------------------------------------------------------------------

// 106: {target} is enabled/disabled
// Disabled: `:disabled`, or `aria-disabled="true"` on the element or around it. The element must be shown.
defineStep(106, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  await shownOne(world, target);
  const want = alternatives(call)[0] as 'enabled' | 'disabled';
  const states = await world.a11y.states(target);
  const is = states.disabled ? 'disabled' : 'enabled';
  if (is !== want) throw new Error(`${targetText(target)} is ${is}`);
});

// 107: {target} is( not) selected
// Selected: `aria-checked`, `aria-selected` or `aria-pressed` is `true`, or a native checkbox, radio button
// or option is checked or selected (D8: the segments and options are `role="radio"` with `aria-checked`).
defineStep(107, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  await shownOne(world, target);
  const not = optionals(call)[0] === true;
  const { selected } = await world.a11y.states(target);
  if (selected === not) throw new Error(`${targetText(target)} is ${selected ? '' : 'not '}selected`);
});

// 108: {target} is on/off
// A switch: role `switch` or `checkbox` with `aria-checked` or a native checkbox (D8: `<button
// role="switch">`), or a toggle button with `aria-pressed`. Any other element fails: it is no switch.
defineStep(108, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  await shownOne(world, target);
  const want = alternatives(call)[0] as 'on' | 'off';
  const { switched } = await world.a11y.states(target);
  if (switched === null) throw new Error(`${targetText(target)} is no switch: it has no on or off state`);
  if (switched !== want) throw new Error(`${targetText(target)} is ${switched}`);
});

// 109: {target} has the keyboard focus
// The document's active element is the element (or the control inside its wrapper).
defineStep(109, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  await world.one(target);
  const { focused } = await world.a11y.states(target);
  if (!focused) {
    const where = await world.page.evaluate(() => {
      const at = document.activeElement;
      if (!at || at === document.body) return 'nothing';
      const testId = at.getAttribute('data-testid') ?? at.closest('[data-testid]')?.getAttribute('data-testid');
      return testId ? `#${testId}` : `<${at.tagName.toLowerCase()}>`;
    });
    throw new Error(`${targetText(target)} does not have the keyboard focus: ${where} has it`);
  }
});

// --- the search results ----------------------------------------------------------------------------------

// 110: the search results are:
// The results are the shown elements `#search-result-<n>`; they must be numbered 1 to the number of rows
// with no gap, and none beyond. An empty cell expects the part to be absent, hidden or empty.
defineStep(110, async (world, call) => {
  await numberedRows(world, call.table, 'search-result', 'results');
});

// 264: the recent entries are:
// As step 110, for the recent entries `#search-recent-<n>` (FIND-8; change web-0-13).
defineStep(264, async (world, call) => {
  await numberedRows(world, call.table, 'search-recent', 'recent entries');
});

/** Steps 110 and 264: the shown elements `#<prefix>-<n>` hold exactly the rows, in order; the columns
 *  `title`, `line` and `distance` are compared with the parts `-title`, `-line` and `-distance`. */
async function numberedRows(
  world: World,
  table: readonly (readonly string[])[] | null,
  prefix: string,
  what: string,
): Promise<void> {
  if (table === null || table.length === 0) throw new Error('the step has no table');
  const columns = table[0] as readonly string[];
  for (const name of columns) {
    if (!['title', 'line', 'distance'].includes(name)) throw new Error(`the table has no column \`${name}\``);
  }
  const rows = table.slice(1);
  const numbers = await world.page.evaluate(
    (p) =>
      [...document.querySelectorAll(`[data-testid^="${p}-"]`)]
        .map((e) => new RegExp(`^${p}-(\\d+)$`).exec(e.getAttribute('data-testid') ?? '')?.[1])
        .filter((n): n is string => n !== undefined)
        .map(Number),
    prefix,
  );
  const shown: number[] = [];
  for (const n of [...new Set(numbers)].sort((a, b) => a - b)) {
    const found = await world.el(id(`${prefix}-${n}`)).all();
    let visible = 0;
    for (const e of found) if (await world.dom(e, 'shown')) visible++;
    if (visible > 1) throw new Error(`#${prefix}-${n} is shown ${visible} times: a target is unique (3.2)`);
    if (visible === 1) shown.push(n);
  }
  const expected = rows.map((_, i) => i + 1);
  if (shown.join() !== expected.join()) {
    throw new Error(
      `the shown ${what} are ${shown.length === 0 ? 'none' : shown.map((n) => `#${prefix}-${n}`).join(', ')}; expected ${rows.length}, from #${prefix}-1 on`,
    );
  }
  const wrong: string[] = [];
  for (const [i, row] of rows.entries()) {
    for (const [c, name] of columns.entries()) {
      const want = row[c] as string;
      const part = id(`${prefix}-${i + 1}-${name}`);
      const elements = await world.el(part).all();
      let got: string | null = null;
      for (const e of elements) if (await world.dom(e, 'shown')) got = await world.dom(e, 'visibleText');
      if (elements.length > 1) wrong.push(`#${prefix}-${i + 1}-${name} is there ${elements.length} times`);
      else if ((got ?? '') !== want) {
        wrong.push(
          `#${prefix}-${i + 1}-${name} shows ${got === null ? 'nothing' : `\`${got}\``}, expected \`${want}\``,
        );
      }
    }
  }
  if (wrong.length > 0) throw new Error(wrong.join('; '));
}

// --- addresses opened outside ----------------------------------------------------------------------------

// 111: the address {text} is opened outside the app
// The addresses that the app opened in a new tab since the previous step 111 (or since the scenario's start)
// must hold it, compared as the URL standard writes them out (links.ts). "The app's screen stays as it was":
// the app's tab is still open, in front, at its own origin.
defineStep(111, async (world, call) => {
  const expected = world.written(arg(call, 'text'));
  const opened = world.links.take();
  if (!opened.some((address) => sameAddress(address, expected))) {
    throw new Error(
      opened.length === 0
        ? `no address has been opened outside the app since the last check; expected ${expected}`
        : `the app opened ${opened.join(', ')}; expected ${expected}`,
    );
  }
  if (!world.running) throw new Error('the app is no longer running');
  const at = new URL(world.page.url());
  if (at.origin !== world.origin) throw new Error(`the app's tab left the app: it shows ${world.page.url()}`);
});

// 112: no address has been opened outside the app
// Since the scenario's start.
defineStep(112, async (world) => {
  const opened = world.links.opened();
  if (opened.length > 0) throw new Error(`the app opened ${opened.join(', ')} outside the app`);
});

// --- dialogs (D8: the contract of the date, clock and choice dialogs) ------------------------------------

/** A dialog of the app: shown, and, as a `<dialog>`, open. */
async function openDialog(world: World, testId: string) {
  const target = id(testId);
  const locator = await world.one(target);
  const state = await locator.evaluate((e) => ({ tag: e.tagName.toLowerCase(), open: e.hasAttribute('open') }));
  if ((state.tag === 'dialog' && !state.open) || !(await world.dom(locator, 'shown'))) {
    throw new Error(`#${testId} is not open`);
  }
  return locator;
}

// 114: the choice dialog {text} lists the options {text-list}, with {text} marked
// The title is the visible text of the first heading inside the dialog (`h1` to `h6` or `role="heading"`),
// else the dialog's accessible name. The options are the shown elements `#choice-option-<option>` inside it,
// in the order of the document; marked is step 107's selected.
defineStep(114, async (world, call) => {
  const [titleRaw, markedRaw] = args(call, 'text');
  const title = world.written(titleRaw as string);
  const marked = world.written(markedRaw as string);
  const options = textList(arg(call, 'text-list')).map((t) => withPlaceholders(t, world));
  const dialog = await openDialog(world, 'choice-dialog');
  const heading = dialog.locator('h1, h2, h3, h4, h5, h6, [role="heading"]').first();
  const shownTitle =
    (await heading.count()) > 0 && (await world.dom(heading, 'shown'))
      ? await world.dom(heading, 'visibleText')
      : await world.a11y.name(id('choice-dialog'));
  const problems: string[] = [];
  if (shownTitle !== title) problems.push(`it is titled \`${shownTitle}\``);
  const ids = await dialog.evaluate((e) =>
    [...e.querySelectorAll('[data-testid^="choice-option-"]')].map((o) => o.getAttribute('data-testid') as string),
  );
  const listed: string[] = [];
  const marks: string[] = [];
  for (const optionId of ids) {
    const locator = dialog.locator(`[data-testid="${optionId}"]`);
    if (!(await world.dom(locator, 'shown'))) continue;
    const name = await world.dom(locator, 'visibleText');
    listed.push(name);
    if ((await world.a11y.states(id(optionId))).selected) marks.push(name);
  }
  if (listed.join('\u0000') !== options.join('\u0000')) {
    problems.push(`its options are ${listed.map((o) => `\`${o}\``).join(', ') || 'none'}`);
  }
  if (marks.length !== 1 || marks[0] !== marked) {
    problems.push(marks.length === 0 ? 'no option is marked' : `marked: ${marks.map((o) => `\`${o}\``).join(', ')}`);
  }
  if (problems.length > 0) throw new Error(`the choice dialog: ${problems.join('; ')}`);
});

const isoDate = (d: { y: number; m: number; d: number }): string =>
  `${String(d.y).padStart(4, '0')}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;

// 115: the date dialog is open at {date}
// The selected date is the dialog's `data-value` (D8).
defineStep(115, async (world, call) => {
  const expected = isoDate(date(arg(call, 'date')));
  const dialog = await openDialog(world, 'date-dialog');
  const value = await dialog.getAttribute('data-value');
  if (value !== expected) throw new Error(`the date dialog is open at ${value ?? 'no date (it has no data-value)'}`);
});

// 116: the clock dialog is open at {clock}
// D8: `select[data-part="hour"]` and `select[data-part="minute"]` in `#time-dialog`. The hours must be exactly
// the options 0 to 23 and the minutes 0 to 59, each once, in order, by their values; the selected options
// give the reading. No text of the dialog, its options included, may offer AM or PM.
defineStep(116, async (world, call) => {
  const want = clock(arg(call, 'clock'));
  const dialog = await openDialog(world, 'time-dialog');
  const read = await dialog.evaluate((e) => {
    const select = (part: string): HTMLSelectElement | null => e.querySelector(`select[data-part="${part}"]`);
    const hour = select('hour');
    const minute = select('minute');
    const values = (s: HTMLSelectElement | null): string[] | null => (s ? [...s.options].map((o) => o.value) : null);
    return {
      hours: values(hour),
      minutes: values(minute),
      hour: hour ? hour.value : null,
      minute: minute ? minute.value : null,
      texts: `${e.textContent ?? ''} ${[...e.querySelectorAll('option')].map((o) => o.textContent).join(' ')}`,
    };
  });
  if (read.hours === null || read.minutes === null) {
    throw new Error('the clock dialog has no select[data-part="hour"] and select[data-part="minute"] (D8)');
  }
  const run = (values: readonly string[], n: number): boolean =>
    values.length === n && values.every((v, i) => /^\d{1,2}$/.test(v) && Number(v) === i);
  const problems: string[] = [];
  if (!run(read.hours, 24)) problems.push(`its hours are ${read.hours.join(', ')}, not 0 to 23`);
  if (!run(read.minutes, 60)) problems.push(`its minutes are not 0 to 59`);
  if (/(^|[^a-z])[ap]\.?m\.?($|[^a-z])/i.test(read.texts)) problems.push('it offers AM or PM');
  const at = `${read.hour}:${read.minute}`;
  if (Number(read.hour) !== want.h || Number(read.minute) !== want.min) problems.push(`it is open at ${at}`);
  if (problems.length > 0) throw new Error(`the clock dialog: ${problems.join('; ')}`);
});

// 117: the date dialog offers the dates from {date} to {date}
// The dialog's `data-min` and `data-max` (D8) hold the range: `data-min` at or before the first date,
// `data-max` at or after the second.
defineStep(117, async (world, call) => {
  const [from, to] = args(call, 'date').map((d) => isoDate(date(d)));
  const dialog = await openDialog(world, 'date-dialog');
  const min = await dialog.getAttribute('data-min');
  const max = await dialog.getAttribute('data-max');
  if (min === null || max === null || !/^\d{4}-\d{2}-\d{2}$/.test(min) || !/^\d{4}-\d{2}-\d{2}$/.test(max)) {
    throw new Error(`the date dialog has no data-min and data-max as YYYY-MM-DD (D8): found ${min} and ${max}`);
  }
  if (min > (from as string) || max < (to as string))
    throw new Error(`the date dialog offers the dates from ${min} to ${max}`);
});

// 118: no dialog is shown
// Of the app: no shown `<dialog>`, element with the role `dialog` or `alertdialog`, nor `#date-dialog`,
// `#time-dialog`, `#choice-dialog` or `#delete-dialog`. Of the platform: the location prompt of 4.4 is not
// open. A browser's own `alert` is not seen: Playwright dismisses it.
defineStep(118, async (world) => {
  const selector =
    'dialog, [role~="dialog"], [role~="alertdialog"], [data-testid="date-dialog"], [data-testid="time-dialog"], [data-testid="choice-dialog"], [data-testid="delete-dialog"]';
  const open: string[] = [];
  for (const locator of await world.page.locator(selector).all()) {
    if (!(await world.dom(locator, 'shown'))) continue;
    const testId = await locator.getAttribute('data-testid');
    open.push(testId ? `#${testId}` : `<${await locator.evaluate((e) => e.tagName.toLowerCase())}>`);
  }
  if (open.length > 0) throw new Error(`a dialog is shown: ${open.join(', ')}`);
  if (await world.location.promptOpen()) throw new Error("the browser's location prompt is open");
});

// --- the screen, the page and the site -------------------------------------------------------------------

// 120: the screen holds no control other than {target-list}
// A control is a shown element that is announced as a button, link, switch, slider, text field or another
// control role (checkbox, radio, combobox, spinbutton, listbox, option, menu item, tab, scrollbar), or that
// reacts to a tap: it has a listener of `click`, `dblclick`, `auxclick`, `pointerdown`, `pointerup`,
// `mousedown`, `mouseup`, `touchstart` or `touchend`, or an `onclick` attribute. An element that holds one of
// the targets is no control for its listeners (a tap on it lands on a target); listeners of the document
// and the window are not an element's. Elements inside `inert` are left out. A target that is not on the
// screen allows nothing and is no failure.
// Chromium only (D5.5 addition): the listeners of an element are read through the DevTools protocol
// (`getEventListeners`), which Firefox and WebKit do not offer to Playwright; there the step fails.
defineStep(
  120,
  async (world, call) => {
    const targets = targetList(arg(call, 'target-list')).map((t) =>
      t.kind === 'id' ? t : ({ kind: 'text', text: withPlaceholders(t.text, world) } as const),
    );
    const strays = await world.a11y.strayControls(targets);
    if (strays.length > 0) throw new Error(`the screen holds other controls: ${strays.join(', ')}`);
  },
  { engines: ['chromium'] },
);

// 121: the browser's address is the same as at the launch
// The address of the app's tab now equals, as a string, its address right after its latest load (a launch or
// a reload).
defineStep(121, async (world) => {
  const then = world.links.launchAddress();
  const now = world.page.url();
  if (then === null) throw new Error('the app has not been launched');
  if (now !== then) throw new Error(`the browser's address is ${now}; at the launch it was ${then}`);
});

// 122: the page's robots directive is {text}
// The app's document has exactly one `<meta name="robots">` (the name in any case), and its `content` is the
// text exactly.
defineStep(122, async (world, call) => {
  const expected = world.written(arg(call, 'text'));
  const contents = await world.page.evaluate(() =>
    [...document.querySelectorAll('meta')]
      .filter((m) => (m.getAttribute('name') ?? '').trim().toLowerCase() === 'robots')
      .map((m) => m.getAttribute('content') ?? ''),
  );
  if (contents.length !== 1) {
    throw new Error(
      `the page has ${contents.length} robots directives${contents.length > 0 ? `: ${contents.join(', ')}` : ''}`,
    );
  }
  if (contents[0] !== expected) throw new Error(`the page's robots directive is \`${contents[0]}\``);
});

// 123: the website's file {text} has the lines:
// The file is fetched from the website's origin by the harness's blank page (world.ts), so the app's page is
// untouched; the request passes through the world's routes as any request to the origin does. It must be
// answered 200. A line ends with LF or CRLF; a final line end adds no empty line. Rows are compared exactly.
defineStep(123, async (world, call) => {
  const file = world.written(arg(call, 'text')).replace(/^\/+/, '');
  const rows = column(call.table, 'line');
  const page = await world.blank();
  const answer = await page.evaluate(async (url) => {
    const response = await fetch(url, { cache: 'no-store' });
    return { status: response.status, body: await response.text() };
  }, `${world.origin}/${file}`);
  if (answer.status !== 200) throw new Error(`the website's file ${file} is answered with HTTP ${answer.status}`);
  const why = linesDifference(fileLines(answer.body), rows, (line, row) =>
    line === row ? null : `\`${line}\` is not \`${row}\``,
  );
  if (why !== null) throw new Error(`the website's file ${file}: ${why}`);
});

// 224: {target} is the HTML element {text}
defineStep(224, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const expected = text(arg(call, 'text'));
  const tag = await world.a11y.tag(target);
  if (tag !== expected) throw new Error(`${targetText(target)} is the HTML element \`${tag}\``);
});

// 225: the debug box counts {count} network/storage/memory/unavailable tile/tiles for the overlay/horizon
// The website's format of the `Tiles` group (CFG-4), which the debug box writes: a line
// `Overlay tiles: network <n>, storage <n>, memory <n>, unavailable <n>` and a line
// `Horizon tiles: network <n>, …` of the same form, in the visible text of `#debug-box`; the sources may
// stand in any order, and a source that a line does not give, or a line that is not there, counts as 0.
// `#debug-box` must be shown.
defineStep(225, async (world, call) => {
  const wanted = count(arg(call, 'count'));
  const [source, , purpose] = alternatives(call) as [string, string, string];
  const shown = await world.text.of(id('debug-box'));
  const found = debugTileCount(shown, purpose as 'overlay' | 'horizon', source as 'network');
  if (!countHolds(wanted, found)) {
    throw new Error(`the debug box counts ${found} ${source} tile(s) for the ${purpose}: \`${shown}\``);
  }
});
