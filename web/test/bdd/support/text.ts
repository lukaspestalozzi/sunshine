/**
 * Comparisons of visible text (STEPS.md 3.4) with what a step expects: exact (step 102), with a
 * text tolerance (steps 102, 105), as a pattern with placeholders (step 103), and as lines with
 * placeholders (step 104). Pure functions; unit-tested. The visible text itself is read in the page
 * (dom.ts); here it is a string.
 */
import type { TextTolerance } from './params';

/** 3.4's normalisation of a visible text read in the page: parts trimmed, joined by one space,
 *  every run of white space made one space. `parts` are the element's blocks in reading order. */
export function joinParts(parts: string[]): string {
  return parts
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p !== '')
    .join(' ');
}

const TIME_RE = /\d{2}:\d{2}/g;
/** A number as the app writes it (DOM-32): digits with a dot; a minus sign only where it cannot be
 *  a dash or a hyphen inside a word (at the start, or after a space or an opening bracket). */
const NUMBER_RE = /(?:(?<=^|[\s(])[-−])?\d+(?:\.\d+)?/g;

interface Split {
  literals: string[];
  values: string[];
}

function split(text: string, re: RegExp): Split {
  const literals: string[] = [];
  const values: string[] = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    literals.push(text.slice(at, m.index));
    values.push(m[0]);
    at = m.index! + m[0].length;
  }
  literals.push(text.slice(at));
  return { literals, values };
}

const minutesOf = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const num = (s: string): number => Number(s.replace('−', '-'));

/**
 * Step 102 with a text tolerance: each `HH:mm` time (time tolerance) or each number (number
 * tolerances) may differ by that much, and all else is equal. Times differ around the clock: 23:59
 * and 00:01 are 2 min apart. Under a number tolerance a time's hours and minutes are numbers.
 * Returns null when the texts agree, else why not.
 */
export function compareWithTolerance(actual: string, expected: string, tol: TextTolerance): string | null {
  const re = tol.kind === 'time' ? TIME_RE : NUMBER_RE;
  const a = split(actual, re);
  const e = split(expected, re);
  if (a.values.length !== e.values.length || a.literals.some((l, i) => l !== e.literals[i])) {
    return `"${actual}" differs from "${expected}" in more than its ${tol.kind === 'time' ? 'times' : 'numbers'}`;
  }
  for (let i = 0; i < e.values.length; i += 1) {
    const [av, ev] = [a.values[i]!, e.values[i]!];
    if (tol.kind === 'time') {
      const d = Math.abs(minutesOf(av) - minutesOf(ev));
      if (Math.min(d, 1440 - d) > tol.min) return `${av} is more than ${tol.min} min from ${ev}`;
    } else {
      const limit = tol.kind === 'number' ? tol.abs : (Math.abs(num(ev)) * tol.pct) / 100;
      // A tiny allowance for the binary representation of decimals, far below any written digit.
      if (Math.abs(num(av) - num(ev)) > limit + 1e-9) return `${av} is more than ${limit} from ${ev}`;
    }
  }
  return null;
}

// --- step 103 ---------------------------------------------------------------------------------------

/** A row of step 103's table. */
export interface PlaceholderRow {
  placeholder: string;
  value: string;
  tolerance?: string;
}

/** What one placeholder may match, as a regular expression source, and the check of a match. */
interface Rule {
  source: string;
  check: (s: string) => string | null;
}

const RE_TIME = '\\d{2}:\\d{2}(?: UTC(?:[+-]\\d{1,2}(?::\\d{2})?)?)?';
const RE_NUMBER = '-?\\d+(?:\\.\\d+)?';
const RE_WHOLE = '-?\\d+';
const RE_DURATION = '\\d+(?:\\.\\d+)? (?:ms|s|min|h)(?: \\d+(?:\\.\\d+)? (?:ms|s|min|h))*';
const reEscape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The rule of a table row (STEPS.md step 103). */
export function ruleOf(row: PlaceholderRow): Rule {
  const v = row.value;
  const tol = row.tolerance?.trim() ?? '';
  if (v === 'any time') return { source: RE_TIME, check: () => null };
  if (v === 'any number') return { source: RE_NUMBER, check: () => null };
  if (v === 'any whole number') return { source: RE_WHOLE, check: () => null };
  if (v === 'any duration') return { source: RE_DURATION, check: () => null };
  if (v === 'any text') return { source: '[\\s\\S]*', check: () => null };
  let m = /^(at least|at most) ([-−]?\d+(?:\.\d+)?)$/.exec(v);
  if (m) {
    const bound = num(m[2]!);
    const least = m[1] === 'at least';
    return {
      source: RE_NUMBER,
      check: (s) => ((least ? num(s) >= bound : num(s) <= bound) ? null : `${s} is not ${m![1]} ${m![2]}`),
    };
  }
  if (tol === '') return { source: reEscape(v), check: () => null };
  m = /^±([-−]?\d+(?:\.\d+)?) min$/.exec(tol);
  if (m) {
    const limit = num(m[1]!);
    if (!/^\d{2}:\d{2}$/.test(v)) throw new Error(`a time tolerance needs a time HH:MM as value: ${v}`);
    return {
      source: '\\d{2}:\\d{2}',
      check: (s) => {
        const d = Math.abs(minutesOf(s) - minutesOf(v));
        return Math.min(d, 1440 - d) <= limit ? null : `${s} is more than ${limit} min from ${v}`;
      },
    };
  }
  m = /^±([-−]?\d+(?:\.\d+)?)( %)?$/.exec(tol);
  if (m) {
    if (!new RegExp(`^${RE_NUMBER}$`).test(v.replace('−', '-')))
      throw new Error(`a number tolerance needs a number: ${v}`);
    const limit = m[2] ? (Math.abs(num(v)) * num(m[1]!)) / 100 : num(m[1]!);
    return {
      source: RE_NUMBER,
      check: (s) => (Math.abs(num(s) - num(v)) <= limit + 1e-9 ? null : `${s} is more than ${limit} from ${v}`),
    };
  }
  throw new Error(`not a tolerance of step 103: ${tol}`);
}

/**
 * Step 103: the text is a pattern whose `<name>` placeholders stand for values; the visible text
 * matches it when some assignment of the placeholders matches the whole text and passes every
 * row's check. A placeholder without a row matches any text. Placeholders of {text} itself
 * (`<version>`, `<origin>`, …) are replaced before (`fixed`).
 */
export function matchPattern(
  actual: string,
  pattern: string,
  rows: PlaceholderRow[],
  fixed: Record<string, string> = {},
): string | null {
  const byName = new Map(rows.map((r) => [r.placeholder, r]));
  for (const r of rows) {
    if (!pattern.includes(`<${r.placeholder}>`))
      throw new Error(`the table names <${r.placeholder}>, which the text has not`);
  }
  // Tokens: literal text and placeholders.
  type Tok = { lit: string } | { name: string; rule: Rule };
  const toks: Tok[] = [];
  let at = 0;
  for (const m of pattern.matchAll(/<([^<>]+)>/g)) {
    let lit = pattern.slice(at, m.index);
    const name = m[1]!;
    at = m.index! + m[0].length;
    if (Object.hasOwn(fixed, name) && !byName.has(name)) {
      lit += fixed[name]!;
      pushLit(lit);
      continue;
    }
    pushLit(lit);
    const row = byName.get(name);
    toks.push({ name, rule: row ? ruleOf(row) : { source: '[\\s\\S]*', check: () => null } });
  }
  pushLit(pattern.slice(at));
  function pushLit(s: string): void {
    if (s === '') return;
    const last = toks[toks.length - 1];
    if (last && 'lit' in last) last.lit += s;
    else toks.push({ lit: s });
  }

  // Backtracking over every way to split the text, so that no assignment that would pass is missed.
  let why: string | null = null;
  const memo = new Set<string>();
  const go = (ti: number, pos: number): boolean => {
    if (ti === toks.length) return pos === actual.length;
    const k = `${ti}:${pos}`;
    if (memo.has(k)) return false;
    const t = toks[ti]!;
    let ok = false;
    if ('lit' in t) ok = actual.startsWith(t.lit, pos) && go(ti + 1, pos + t.lit.length);
    else {
      const whole = new RegExp(`^(?:${t.rule.source})$`);
      for (let end = pos; end <= actual.length && !ok; end += 1) {
        const s = actual.slice(pos, end);
        if (!whole.test(s)) continue;
        const problem = t.rule.check(s);
        if (problem) {
          why = `<${t.name}> = "${s}": ${problem}`;
          continue;
        }
        ok = go(ti + 1, end);
      }
    }
    if (!ok) memo.add(k);
    return ok;
  };
  if (go(0, 0)) return null;
  return `"${actual}" does not match "${pattern}"${why ? ` (${why})` : ''}`;
}

/** Step 104: the lines equal the rows, in order and no others; `<name>` in a row matches any text. */
export function compareLines(actual: string[], expected: string[], fixed: Record<string, string> = {}): string | null {
  if (actual.length !== expected.length) {
    return `${actual.length} lines ${JSON.stringify(actual)}, expected ${expected.length} ${JSON.stringify(expected)}`;
  }
  for (let i = 0; i < expected.length; i += 1) {
    const problem = matchPattern(actual[i]!, expected[i]!, [], fixed);
    if (problem) return `line ${i + 1}: ${problem}`;
  }
  return null;
}
