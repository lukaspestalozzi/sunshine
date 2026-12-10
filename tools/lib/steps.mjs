// The step vocabulary of `openspec/STEPS.md` and the matching of a step text against it
// (STEPS.md 2.3 and 3.1–3.6). Trust-critical (PROJ-3).
//
// The patterns are read from the tables of STEPS.md section 6. The parameter types of STEPS.md 3.2
// and the enumerations of 3.3 are written out below by hand, as regular expressions; the places of
// DOM-4 and the servers of NET-3 are read from `spec/SPEC.md`. Ported from the prototype that the
// author of STEPS.md wrote (match_steps.py), so that the writers' check and this one agree.
//
// Guards against drift: reading stops with an error when a pattern uses a type that is not below,
// when the types that STEPS.md 3.2 and 3.3 list differ from those below, or when the step numbers
// of section 6 are not 1, 2, 3, ... each once (a row that was not read); since version 1.1 a step
// stands in the table of its subject, so the numbers need not be in order. A changed value of an
// enumeration (STEPS.md 3.3) must be changed here as well; STEPS.md section 9 records each such change.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The section of STEPS.md whose steps make a scenario a timing scenario (STEPS.md 2.7). */
export const TIMING_SECTION = '6.16';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isWordChar = (c) => /[\p{L}\p{N}]/u.test(c);

/** The regular expression of each type of STEPS.md 3.2 and enumeration of 3.3. */
function buildTypes(places, servers) {
  const N = '[-−]?\\d+(?:\\.\\d+)?';
  const BT = '`[^`]*`'; // a text in backticks, possibly empty
  const BT1 = '`[^`]+`'; // a non-empty text in backticks
  const TIME = '\\d{2}:\\d{2}(?::\\d{2})?(?: UTC(?:[+-]\\d{1,2}(?::\\d{2})?)?)?';
  const DATE = '\\d{4}-\\d{2}-\\d{2}';
  const DATETIME = `${DATE} ${TIME}`;
  const POSITION = `(?:\\d+(?:\\.\\d+)?° [NS], \\d+(?:\\.\\d+)?° [EW]|${places.map(escapeRe).join('|')})`;
  const DURATION = `${N} (?:ms|s|min|h|day|days)`;
  const DIST = `${N} (?:m|km)`;
  const SERVER = `\`(?:${servers.map(escapeRe).join('|')})\``;
  const KEY = '`\\d+/\\d+/\\d+`';
  const ZOOMS = '\\d+(?: (?:and|to) \\d+)?';
  const REQUEST =
    `the (?:first|last) request (?:to ${SERVER}|for the (?:map|elevation) tile ${KEY}` + `|for the search ${BT})`;
  return {
    // STEPS.md 3.2
    text: BT,
    target: BT1,
    label: BT1,
    zone: BT1,
    server: SERVER,
    key: KEY,
    sets: `${BT1}(?: and ${BT1})*`,
    position: POSITION,
    n: N,
    zoom: N,
    distance: DIST,
    height: DIST,
    angle: `${N}°`,
    duration: DURATION,
    date: DATE,
    time: TIME,
    clock: '\\d{2}:\\d{2}',
    datetime: DATETIME,
    instant: `(?:${N} s|${DATETIME}|${DURATION} after ${REQUEST})`,
    zooms: ZOOMS,
    colour: '#[0-9A-F]{6}',
    tolerance: '\\(±[^)]*\\)',
    'text-list': `${BT}(?:(?:, |,? and )${BT})*`,
    'target-list': `${BT1}(?:(?:, |,? and )${BT1})*`,
    point:
      `(?:the crosshair|${N} pt (?:right of|left of|above|below) the crosshair` +
      `|\\(${N}, ${N}\\) pt from the crosshair|the map position ${POSITION}` +
      `|the time tape at ${TIME}|${N} pt (?:left|right) of the time tape's needle|the centre of ${BT1})`,
    requests:
      `(?:every request to ${SERVER}|the next request to ${SERVER}|the next ${N} requests to ${SERVER}` +
      `|every map tile(?: of zoom ${ZOOMS})?|the map tile ${KEY}` +
      `|every elevation tile(?: of zoom ${ZOOMS})?|the elevation tile ${KEY}` +
      `|every search|the search for ${BT})`,
    'request-kind':
      `(?:requests? to ${SERVER}|(?:map|elevation) tile requests?(?: of zoom ${ZOOMS})?|search requests?` +
      `|requests? for the (?:map|elevation) tile ${KEY}|requests? for the search ${BT}` +
      `|different (?:map|elevation) tiles(?: of zoom ${ZOOMS})?)`,
    request: REQUEST,
    // STEPS.md 3.3
    count: '(?:no|exactly \\d+|at most \\d+|at least \\d+)',
    dir: '(?:left|right|up|down)',
    side: '(?:above|below|left of|right of)',
    state: '(?:sun|shade|night|unknown|not computed)',
    access: '(?:not decided|precise|approximate|precise for this session only|refused|refused for good)',
    answer:
      '(?:allows precise access|allows approximate access|allows access once|refuses|refuses for good' +
      '|closes the prompt without deciding)',
    accuracy: `(?:with an accuracy of ${DIST}|without an accuracy)`,
    setting: '(?:reduce-motion setting|screen reader|dark mode|12-hour clock)',
    insets: `[TBLR] ${N} pt(?: and [TBLR] ${N} pt)*`,
    defect: `(?:an unreadable body|an undecodable file|an image of \\d+ × \\d+ px|a pixel of ${DIST})`,
    stored: '(?:the saved places|some browsed tiles)',
    'settings-page': "(?:the app's page|the location settings)",
    'text-tolerance': `(?:with each time ±${N} min|with each number ±${N}|with each number ±${N} % of its value)`,
    identity: '(?:application id|bundle identifier|name)',
    bound: '(?:at most|less than)',
    role:
      '(?:a button|a switch|a slider|an adjustable control|a link|a heading|a text field' +
      '|a group of single choices)',
    work:
      "(?:the sun position, events and day length at the timed view's centre" +
      "|the altitude at the timed view's centre|the horizon at the timed view's centre" +
      "|the sun periods at the timed view's centre|the overlay of the timed view|a fresh day of the timed view" +
      '|the day of the timed view after a pan by half its width to the east' +
      '|a fresh day of the timed view after a pan by half its width to the east)',
    computation: '(?:Sun & shade computations?|horizon computations?)',
  };
}

/**
 * The regular expression of a pattern (STEPS.md 3.1): `{type}` a parameter, `( … )` an optional
 * part, `a/b` alternative words; everything else literal.
 */
export function patternToRegex(pattern, types) {
  let out = '';
  let i = 0;
  while (i < pattern.length) {
    const c = pattern[i];
    if (c === '{') {
      const j = pattern.indexOf('}', i);
      const name = pattern.slice(i + 1, j);
      if (j < 0 || !(name in types)) throw new Error(`STEPS.md: unknown type {${name}} in the pattern "${pattern}"`);
      out += `(?:${types[name]})`;
      i = j + 1;
    } else if (c === '(') {
      out += '(?:';
      i += 1;
    } else if (c === ')') {
      out += ')?';
      i += 1;
    } else {
      // Alternative words, such as is/are, start at a word's start.
      const alt = /^[^\s{}()/]+(?:\/[^\s{}()/]+)+/.exec(pattern.slice(i));
      if (alt && (i === 0 || !isWordChar(pattern[i - 1]))) {
        out += `(?:${alt[0].split('/').map(escapeRe).join('|')})`;
        i += alt[0].length;
      } else {
        out += escapeRe(c);
        i += 1;
      }
    }
  }
  return new RegExp(`^${out}$`);
}

/** The lines of the Markdown table that starts at or after line `from`, as arrays of cells. */
function tableRows(lines, from) {
  let i = from;
  while (i < lines.length && !lines[i].startsWith('|')) i += 1;
  const rows = [];
  for (; i < lines.length && lines[i].startsWith('|'); i += 1) {
    rows.push(
      lines[i]
        .slice(1, lines[i].lastIndexOf('|'))
        .split('|')
        .map((c) => c.trim()),
    );
  }
  return rows.slice(2); // without the header and the separator row
}

/** The places of DOM-4's table (by the name before its parenthesis) and the servers of NET-3. */
export function readPlacesAndServers(specText) {
  const lines = specText.split('\n');
  const at = (id) => lines.findIndex((l) => l.startsWith(`**${id} `));
  const dom4 = at('DOM-4');
  const net3 = at('NET-3');
  if (dom4 < 0 || net3 < 0)
    throw new Error('spec/SPEC.md: DOM-4 or NET-3 not found (places and servers of STEPS.md 3.2)');
  const places = ['the Alps overview', ...tableRows(lines, dom4).map((r) => r[0].replace(/\s*\(.*\)$/, ''))];
  const servers = tableRows(lines, net3).map((r) => /^`([^`]+)`$/.exec(r[1])?.[1]);
  if (places.length < 2 || servers.length === 0 || servers.includes(undefined)) {
    throw new Error('spec/SPEC.md: the place table of DOM-4 or the server table of NET-3 could not be read');
  }
  return { places, servers };
}

/**
 * Reads the vocabulary: { steps: [{ num, pattern, section, table, regex }] }, where `table` says
 * that the pattern ends with `:` and takes a data table, and `section` is e.g. "6.16".
 */
export function readVocabulary(root) {
  const stepsText = readFileSync(join(root, 'openspec/STEPS.md'), 'utf8');
  const { places, servers } = readPlacesAndServers(readFileSync(join(root, 'spec/SPEC.md'), 'utf8'));
  return parseVocabulary(stepsText, places, servers);
}

export function parseVocabulary(stepsText, places, servers) {
  const types = buildTypes(places, servers);
  const lines = stepsText.split('\n');

  // The types that STEPS.md 3.2 and 3.3 list must be exactly those above.
  const listed = new Set();
  let inTypes = false;
  for (const line of lines) {
    if (line.startsWith('### ')) inTypes = /^### 3\.[23] /.test(line);
    else if (inTypes && line.startsWith('| `{')) {
      const firstCell = line.split('|')[1];
      for (const m of firstCell.matchAll(/\{([a-z-]+)\}/g)) listed.add(m[1]);
    }
  }
  const known = Object.keys(types);
  const unknown = [...listed].filter((t) => !known.includes(t));
  const unlisted = known.filter((t) => !listed.has(t));
  if (unknown.length > 0 || unlisted.length > 0) {
    throw new Error(
      `STEPS.md 3.2/3.3 and tools/lib/steps.mjs differ: types not known here: ${unknown.join(', ') || 'none'}; ` +
        `types not listed in STEPS.md: ${unlisted.join(', ') || 'none'}`,
    );
  }

  // The patterns of section 6, with their subsection.
  const steps = [];
  let section = '';
  for (const line of lines) {
    if (line.startsWith('## ')) section = '';
    const heading = /^### (6\.\d+) /.exec(line);
    if (heading) section = heading[1];
    const row = section ? /^\| (\d+) \| `([^`]*)` \|/.exec(line) : null;
    if (row) {
      const pattern = row[2];
      steps.push({
        num: Number(row[1]),
        pattern,
        section,
        table: pattern.endsWith(':'),
        regex: patternToRegex(pattern, types),
      });
    }
  }
  // Each number from 1 to the count once, in any order (STEPS.md section 6).
  const numbers = steps.map((s) => s.num).sort((a, b) => a - b);
  if (steps.length === 0 || numbers.some((n, i) => n !== i + 1)) {
    throw new Error('STEPS.md section 6: the steps are not numbered 1, 2, 3, ..., each once; a row was not read');
  }
  if (!steps.some((s) => s.section === TIMING_SECTION)) throw new Error(`STEPS.md: no steps in ${TIMING_SECTION}`);
  return { steps };
}

/** The patterns that a step text matches as a whole (STEPS.md 2.3: exactly one is required). */
export function matchStep(vocabulary, text) {
  return vocabulary.steps.filter((s) => s.regex.test(text));
}

/** Whether a scenario uses a step of 6.16 and so is a timing scenario (STEPS.md 2.7). */
export function usesTimingStep(vocabulary, scenario) {
  return scenario.steps.some((step) => matchStep(vocabulary, step.text).some((s) => s.section === TIMING_SECTION));
}
