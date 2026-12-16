// The visible text of openspec/STEPS.md 3.4 (6.10): an element's text as a user reads it, its
// lines, the rows into which it wraps on the screen, a text with placeholders (step 103) and the
// comparison with a tolerance. Package 02 wrote what steps 100 and 102 need; package 11 owns the file.
//
// The functions of `textLibrary` run in the page: the harness sends their source, so they use nothing
// from outside their own body. Everything else here runs in Node and is unit-tested (`text.test.ts`).

import type { Locator } from '@playwright/test';
import { textDifference } from './compare.ts';
import { type Target, type TextTolerance, targetText } from './params.ts';
import type { World, WorldPart } from './world.ts';

export interface TextPart extends WorldPart {
  /** The visible text of the one element of a target (3.4). Fails when the target is not on the screen or
   *  is hidden. */
  of(target: Target, within?: Target): Promise<string>;
  /** Step 102: fails, with what was found, unless the target's visible text equals the text within the
   *  tolerance. */
  expect(target: Target, expected: string, tolerance: TextTolerance | null): Promise<void>;
  /** Step 104: the element's separate lines of text, in order: its blocks (lines, cells, rows) and the
   *  breaks (`<br>`) inside them, each as 3.4 reads a text, empty ones left out. Fails as `of` does. */
  lines(target: Target): Promise<string[]>;
  /** Step 105: the rows into which the element's text breaks as it is drawn, in order, each read as 3.4 reads
   *  a text, the white space at the breaks left out. Fails as `of` does. */
  drawnRows(target: Target): Promise<string[]>;
}

export interface TextLibrary {
  /** 3.4's parts of the element, each with its white space made one space and trimmed, empty ones left out. */
  lines(element: Element): string[];
  /** The rows of the element's text on the screen: characters whose boxes lie on one line of the window. */
  drawnRows(element: Element): string[];
}

export function textLibrary(): TextLibrary {
  const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'TITLE', 'DESC', 'METADATA', 'HEAD']);
  const INLINE = /^(inline|inline-block|inline-flex|inline-grid|contents|ruby|ruby-text)$/;
  const BREAK = '\u0000';

  const styleOf = (element: Element): CSSStyleDeclaration | null => {
    const view = element.ownerDocument.defaultView;
    return view ? view.getComputedStyle(element) : null;
  };

  // The same reading as dom.ts's visible text (3.4), with the boundaries of the parts kept.
  const collect = (node: Node, out: string[]): void => {
    if (node.nodeType === 3) {
      out.push((node.nodeValue ?? '').replace(/\s+/g, ' '));
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.tagName.toUpperCase();
    if (SKIPPED.has(tag)) return;
    const style = styleOf(element);
    if (style && (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse')) {
      if (style.display === 'none') return;
      for (const child of element.childNodes) if (child.nodeType === 1) collect(child, out);
      return;
    }
    if (tag === 'BR') {
      out.push(BREAK);
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      const field = element as HTMLInputElement;
      const type = (field.getAttribute('type') ?? 'text').toLowerCase();
      if (['hidden', 'checkbox', 'radio', 'range', 'file', 'color', 'image'].includes(type)) return;
      out.push(BREAK, field.value !== '' ? field.value : (field.getAttribute('placeholder') ?? ''), BREAK);
      return;
    }
    if (tag === 'SELECT') {
      out.push(BREAK, (element as HTMLSelectElement).selectedOptions[0]?.textContent ?? '', BREAK);
      return;
    }
    const block = tag === 'TEXT' || (style ? !INLINE.test(style.display) : false);
    if (block) out.push(BREAK);
    for (const child of element.childNodes) collect(child, out);
    if (block) out.push(BREAK);
  };

  const lines = (element: Element): string[] => {
    const out: string[] = [];
    collect(element, out);
    return out
      .join('')
      .split(BREAK)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line !== '');
  };

  // The nearest ancestor that is not inline: characters of two blocks side by side are two parts of a row.
  const blockOf = (node: Node): Element | null => {
    for (let at = node.parentElement; at; at = at.parentElement) {
      const style = styleOf(at);
      if (!style || !INLINE.test(style.display)) return at;
    }
    return null;
  };

  const drawnRows = (element: Element): string[] => {
    const doc = element.ownerDocument;
    const rows: { top: number; bottom: number; text: string }[] = [];
    let row: { top: number; bottom: number; text: string } | null = null;
    let lastBlock: Element | null = null;
    const walker = doc.createTreeWalker(element, 4 /* NodeFilter.SHOW_TEXT */);
    const range = doc.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || SKIPPED.has(parent.tagName.toUpperCase())) continue;
      const style = styleOf(parent);
      if (style && style.visibility !== 'visible') continue;
      const value = node.nodeValue ?? '';
      const block = blockOf(node);
      for (let i = 0; i < value.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        // A character that is not drawn: collapsed white space, or a part that is not rendered.
        if (box.width === 0 && box.height === 0) continue;
        const middle = (box.top + box.bottom) / 2;
        if (row === null || middle < row.top || middle > row.bottom) {
          row = { top: box.top, bottom: box.bottom, text: '' };
          rows.push(row);
        } else if (block !== lastBlock) {
          row.text += ' ';
        }
        row.text += value[i];
        lastBlock = block;
      }
    }
    return rows.map((r) => r.text.replace(/\s+/g, ' ').trim()).filter((text) => text !== '');
  };

  return { lines, drawnRows };
}

const calls = new Map<string, (element: Element) => unknown>();

function textCall<K extends keyof TextLibrary>(method: K): (element: Element) => ReturnType<TextLibrary[K]> {
  let call = calls.get(method);
  if (call === undefined) {
    call = new Function('element', `return (${textLibrary.toString()})().${method}(element);`) as (
      element: Element,
    ) => unknown;
    calls.set(method, call);
  }
  return call as (element: Element) => ReturnType<TextLibrary[K]>;
}

export function createText(world: World): TextPart {
  const shownOne = async (target: Target, within?: Target): Promise<Locator> => {
    const locator = await world.one(target, within);
    if (!(await world.dom(locator, 'shown'))) throw new Error(`${targetText(target)} is hidden`);
    return locator;
  };
  const of = async (target: Target, within?: Target): Promise<string> =>
    world.dom(await shownOne(target, within), 'visibleText');
  return {
    of,
    async expect(target, expected, tolerance) {
      const actual = await of(target);
      const difference = textDifference(actual, expected, tolerance);
      if (difference !== null) throw new Error(difference);
    },
    async lines(target) {
      return (await shownOne(target)).evaluate(textCall('lines'));
    },
    async drawnRows(target) {
      return (await shownOne(target)).evaluate(textCall('drawnRows'));
    },
  };
}

// --- step 103: a text with placeholders ------------------------------------------------------------------

/** What a placeholder of step 103 stands for, as its row in the table gives it. */
export type PlaceholderValue =
  | { readonly kind: 'any'; readonly what: 'time' | 'number' | 'whole number' | 'duration' | 'text' }
  | { readonly kind: 'bound'; readonly bound: 'at least' | 'at most'; readonly n: number }
  | { readonly kind: 'time'; readonly minutes: number; readonly written: string; readonly tolerance: number }
  | {
      readonly kind: 'number';
      readonly n: number;
      readonly written: string;
      readonly tolerance: number;
      readonly percent: boolean;
    }
  | { readonly kind: 'text'; readonly text: string };

const N = String.raw`[-−]?\d+(?:\.\d+)?`;
const SOURCES = {
  time: String.raw`(?:[01]?\d|2[0-3]):[0-5]\d`,
  number: N,
  'whole number': String.raw`[-−]?\d+`,
  duration: String.raw`\d+(?:\.\d+)? (?:ms|s|min|h|days?)(?: \d+(?:\.\d+)? (?:ms|s|min|h|days?))*`,
  text: String.raw`[\s\S]*`,
} as const;

const toNumber = (written: string): number => Number(written.replace('−', '-'));
const toMinutes = (written: string): number => {
  const [h, m] = written.split(':');
  return Number(h) * 60 + Number(m);
};

/**
 * Reads a row of step 103's table: `value` is the expected value (`at least {n}`, `at most {n}`, `any time`,
 * `any number`, `any whole number`, `any duration`, `any text`, a time `HH:MM`, a number, or a text), and
 * `tolerance` is empty, `±{n} min` (a time), `±{n}` (a number in its own unit) or `±{n} %` (of the expected
 * value). A number or a time without a tolerance must be equal as a number or a time; any other value is a
 * text that must be there exactly.
 */
export function placeholderValue(value: string, tolerance: string): PlaceholderValue {
  const any = /^any (time|number|whole number|duration|text)$/.exec(value);
  const bound = new RegExp(`^(at least|at most) (${N})$`).exec(value);
  if ((any || bound) && tolerance !== '') throw new Error(`\`${value}\` takes no tolerance, found \`${tolerance}\``);
  if (any) return { kind: 'any', what: any[1] as 'time' };
  if (bound) return { kind: 'bound', bound: bound[1] as 'at least', n: toNumber(bound[2]!) };
  if (new RegExp(`^${SOURCES.time}$`).test(value)) {
    let minutes = 0;
    if (tolerance !== '') {
      const t = /^±(\d+(?:\.\d+)?) min$/.exec(tolerance);
      if (!t) throw new Error(`the tolerance of the time \`${value}\` is ±{n} min, found \`${tolerance}\``);
      minutes = Number(t[1]);
    }
    return { kind: 'time', minutes: toMinutes(value), written: value, tolerance: minutes };
  }
  if (new RegExp(`^${N}$`).test(value)) {
    let allowed = 0;
    let percent = false;
    if (tolerance !== '') {
      const t = /^±(\d+(?:\.\d+)?)( %)?$/.exec(tolerance);
      if (!t) throw new Error(`the tolerance of the number \`${value}\` is ±{n} or ±{n} %, found \`${tolerance}\``);
      allowed = Number(t[1]);
      percent = t[2] !== undefined;
    }
    return { kind: 'number', n: toNumber(value), written: value, tolerance: allowed, percent };
  }
  if (tolerance !== '') throw new Error(`the text \`${value}\` takes no tolerance, found \`${tolerance}\``);
  return { kind: 'text', text: value };
}

const EPSILON = 1e-9;

function accepts(value: PlaceholderValue, part: string): boolean {
  const whole = (source: string): boolean => new RegExp(`^(?:${source})$`).test(part);
  switch (value.kind) {
    case 'any':
      return whole(SOURCES[value.what]);
    case 'bound': {
      if (!whole(N)) return false;
      const n = toNumber(part);
      return value.bound === 'at least' ? n >= value.n - EPSILON : n <= value.n + EPSILON;
    }
    case 'time': {
      if (!whole(SOURCES.time)) return false;
      const d = Math.abs(toMinutes(part) - value.minutes);
      return Math.min(d, 1440 - d) <= value.tolerance + EPSILON;
    }
    case 'number': {
      if (!whole(N)) return false;
      const allowed = value.percent ? (Math.abs(value.n) * value.tolerance) / 100 : value.tolerance;
      return Math.abs(toNumber(part) - value.n) <= allowed + EPSILON;
    }
    case 'text':
      return part === value.text;
  }
}

/** The parts of a pattern: literal texts and placeholders `<name>`. */
export function patternParts(pattern: string): ({ readonly literal: string } | { readonly name: string })[] {
  const out: ({ literal: string } | { name: string })[] = [];
  let last = 0;
  for (const m of pattern.matchAll(/<([^<>]+)>/g)) {
    if (m.index > last) out.push({ literal: pattern.slice(last, m.index) });
    out.push({ name: m[1]! });
    last = m.index + m[0].length;
  }
  if (last < pattern.length) out.push({ literal: pattern.slice(last) });
  return out;
}

/**
 * Step 103: null when the visible text matches the pattern, else why not. Each placeholder of the table
 * matches a part of the text that its value accepts; a placeholder that is not in the table matches any text,
 * also none. Every way of splitting the text is tried, so a placeholder never takes a part that another needs.
 */
export function matchWhere(
  actual: string,
  pattern: string,
  values: ReadonlyMap<string, PlaceholderValue>,
): string | null {
  const parts = patternParts(pattern);
  const used = new Set(parts.flatMap((p) => ('name' in p ? [p.name] : [])));
  for (const name of values.keys()) {
    if (!used.has(name)) throw new Error(`the table names the placeholder <${name}>, which the text does not hold`);
  }
  const match = (i: number, at: number): boolean => {
    if (i === parts.length) return at === actual.length;
    const part = parts[i]!;
    if ('literal' in part) return actual.startsWith(part.literal, at) && match(i + 1, at + part.literal.length);
    const value = values.get(part.name);
    for (let end = at; end <= actual.length; end++) {
      const taken = actual.slice(at, end);
      if ((value === undefined || accepts(value, taken)) && match(i + 1, end)) return true;
    }
    return false;
  };
  return match(0, 0) ? null : `found \`${actual}\`, which does not match \`${pattern}\` with the table's values`;
}

/** Step 103's table, header row first: `placeholder`, `value` and an optional `tolerance`. */
export function readWhereTable(table: readonly (readonly string[])[] | null): Map<string, PlaceholderValue> {
  if (table === null || table.length === 0) throw new Error('the step has no table');
  const header = table[0]!;
  const column = (name: string): number => header.indexOf(name);
  const [p, v, t] = [column('placeholder'), column('value'), column('tolerance')];
  if (p < 0 || v < 0) throw new Error('the table has the columns `placeholder` and `value`');
  for (const name of header) {
    if (!['placeholder', 'value', 'tolerance'].includes(name)) throw new Error(`the table has no column \`${name}\``);
  }
  const out = new Map<string, PlaceholderValue>();
  for (const row of table.slice(1)) {
    const name = row[p]!;
    if (out.has(name)) throw new Error(`the table names <${name}> twice`);
    out.set(name, placeholderValue(row[v]!, t < 0 ? '' : row[t]!));
  }
  return out;
}

// --- lines -----------------------------------------------------------------------------------------------

/** The cells of one column of a step's table, below its header. */
export function column(table: readonly (readonly string[])[] | null, name: string): string[] {
  if (table === null || table.length === 0) throw new Error('the step has no table');
  const at = table[0]!.indexOf(name);
  if (at < 0) throw new Error(`the table has no column \`${name}\``);
  return table.slice(1).map((row) => row[at]!);
}

/** Step 104: whether a line equals a row in which each `<name>` matches any text. */
export function lineMatches(line: string, row: string): boolean {
  return matchWhere(line, row, new Map()) === null;
}

/** Steps 104, 105 and 123: null when the lines are the rows, in order and no others, else why not. `same`
 *  compares one line with its row. */
export function linesDifference(
  actual: readonly string[],
  rows: readonly string[],
  same: (line: string, row: string) => string | null,
): string | null {
  const shown = `found ${actual.length} line(s): ${actual.map((l) => `\`${l}\``).join(', ') || 'none'}`;
  if (actual.length !== rows.length) return `${shown}; expected ${rows.length}`;
  for (const [i, row] of rows.entries()) {
    const why = same(actual[i]!, row);
    if (why !== null) return `${shown}; line ${i + 1}: ${why}`;
  }
  return null;
}

/** Step 123: the lines of a file. A line ends with LF or CRLF; the end of the last line needs none. */
export function fileLines(content: string): string[] {
  const lines = content.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// --- step 225: the debug box's `Tiles` group -----------------------------------------------------------

/** Step 225: the count of a source in the `Tiles` line of a purpose; 0 where the line or the source is not
 *  there. Fails when the line is there twice. */
export function debugTileCount(
  shown: string,
  purpose: 'overlay' | 'horizon',
  source: 'network' | 'storage' | 'memory' | 'unavailable',
): number {
  const lineLabel = purpose === 'overlay' ? 'Overlay tiles:' : 'Horizon tiles:';
  const pattern = new RegExp(
    `${lineLabel}((?:\\s*(?:network|storage|memory|unavailable) \\d+(?:,(?=\\s*(?:network|storage|memory|unavailable) ))?)*)`,
    'g',
  );
  const lines = [...shown.matchAll(pattern)];
  if (lines.length > 1) throw new Error(`the debug box gives \`${lineLabel}\` ${lines.length} times`);
  const pairs = lines[0]?.[1] ?? '';
  const m = new RegExp(`(?:^|\\s)${source} (\\d+)`).exec(pairs);
  return m ? Number(m[1]) : 0;
}
