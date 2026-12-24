// Reads openspec/STEPS.md into the vocabulary: every step of section 6, the types, enumerations
// and forms of section 3, the device tags of 2.7, the emulator steps of 4.8 and the test ids of
// section 10. Trust-critical (QA-8).
//
// It never skips what it cannot read: every problem is collected, and loadVocabulary throws a
// VocabularyError that lists them all.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { codeSpans, readTable, soleCodeSpan, spansWithRemarks, splitTableRow } from './markdown.mjs';
import { coarseRegExp, literalEnds, matchWhole, paramNames, parsePattern } from './pattern.mjs';
import {
  createTypes, CUSTOM_ENUMS, ENUM_NAMES, POINT_FORMS, REQUEST_FORMS, REQUEST_KIND_FORMS,
  REQUESTS_FORMS, sampleValues, SERVERS, TYPE_NAMES,
} from './types.mjs';

export class VocabularyError extends Error {
  constructor(problems) {
    super(`openspec/STEPS.md cannot be read as the step vocabulary:\n- ${problems.join('\n- ')}`);
    this.problems = problems;
  }
}

export const PLATFORMS = ['android', 'ios', 'web'];

const S_VALUES = {
  '0': { settle: 'never', advances: false },
  'σ': { settle: 'always', advances: true },
  '+d': { settle: 'never', advances: true },
  '+1 s': { settle: 'never', advances: true },
  'sets': { settle: 'never', advances: false },
};

// The columns of the data tables, by step number: what the step's row says in prose. The loader
// checks that the row still names each column; a table step that is not listed here must say
// "Column(s) `a`, `b` …" so that its columns can be read, or the load fails.
const TABLE_COLUMNS = {
  18: { required: ['osm', 'lat', 'lon'], optional: ['key', 'value', 'type', 'name', 'street', 'housenumber', 'city', 'county', 'state', 'countrycode', 'extent'] },
  21: { required: ['part', 'from', 'to', 'azimuths', 'height'], optional: [] },
  24: { required: ['azimuths', 'angle', 'upper'], optional: [] },
  33: { required: ['setting', 'value'], optional: [] },
  36: { sameAs: 18, mention: 'the table as step 18' },
  103: { required: ['placeholder', 'value'], optional: ['tolerance'] },
  104: { required: ['line'], optional: [] },
  105: { required: ['line'], optional: [] },
  110: { required: [], optional: ['title', 'line', 'distance'], atLeastOne: true },
  264: { required: [], optional: ['title', 'line', 'distance'], atLeastOne: true },
  123: { required: ['line'], optional: [] },
  184: { required: ['permission'], optional: [] },
  262: { required: ['name', 'value'], optional: [] },
};

// What a step's own row adds to its parameters, beyond their types. Each entry names the pattern
// it was written for; the load fails when the row's pattern is another one.
export const STEP_CONSTRAINTS = {
  17: { pattern: '{requests} is/are answered with files of {n} KiB', whole: { param: 0, of: 'n', min: 1 }, mention: 'whole number of KiB' },
  44: { pattern: 'the window is {n} × {n} pt( with the insets {insets})', positive: 'n', insetsOnly: ['web'], mention: 'Insets only on the web' },
  86: { pattern: 'the user presses {text}( on {target})', oneOf: { param: 0, of: 'text', values: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'] } },
  211: { pattern: 'the device runs Android {n}', whole: { param: 0, of: 'n', min: 10 }, beforeLaunch: true, mention: 'whole, from `10`' },
  212: { pattern: 'the device has no Google Play services', beforeLaunch: true },
  216: { pattern: 'the browser is {text}', oneOf: { param: 0, of: 'text', values: ['Chromium', 'Firefox', 'WebKit'] }, beforeLaunch: true },
};

// The forms of {tolerance} that a step's value allows (3.2: "in the unit of the value"). A step
// with a {tolerance} that is not listed here fails the load.
export const TOLERANCE_KINDS = {
  126: ['pt', '%'], 134: ['pt', '%'], 149: ['pt', '%'], 226: ['pt', '%'], 240: ['pt', '%'],
  135: ['per channel'], 230: ['per channel'],
  141: ['°'], 157: ['°'], 148: ['°'],
  142: ['', '%'],
  158: ['m', '%'],
  167: ['ms', 's', 'min'],
  178: ['%'], // 3.2 lists no MiB among the units of a tolerance
};

// The steps that launch the app (a device step of 2.7 stands before the first of them).
const LAUNCH_STEPS = { 51: 'the app is launched', 52: 'the app is launched showing {position} at map zoom {zoom}' };
const CASE_STEPS = { 199: 'the case {text}', 200: 'the case runs', 201: 'the result of the case is as expected' };

const DEVICE_TAG_ROWS = [
  { step: 211, cell: '211, `the device runs Android {n}`', tag: '`@android-<n>`, e.g. `@android-10`' },
  { step: 212, cell: '212, `the device has no Google Play services`', tag: '`@no-play-services`' },
  { step: 216, cell: '216, `the browser is {text}`', tag: '`@browser-<engine>` in lower case, e.g. `@browser-webkit`' },
  { step: 44, cell: '44, `the window is {n} × {n} pt`, where it stands before the first launch', tag: '`@window-<w>x<h>`, e.g. `@window-820x1180`' },
  { step: null, cell: 'A step that needs the Android emulator (4.8)', tag: '`@emulator`' },
];

// Remarks of 3.3 that name a platform without limiting the value to it.
const UNLIMITING_REMARKS = new Set([
  'apps: where the platform can tell',
  'INFO-5 makes the time tape one; on the web the ARIA role `slider`',
]);

function parseOn(cell) {
  if (cell === 'all') return [...PLATFORMS];
  if (cell === 'apps') return ['android', 'ios'];
  const parts = cell.split(', ');
  if (parts.length === 0 || parts.some((p) => !PLATFORMS.includes(p)) || new Set(parts).size !== parts.length) return null;
  return PLATFORMS.filter((p) => parts.includes(p));
}

function remarkPlatforms(remark) {
  if (remark === null) return null;
  if (remark === 'iOS') return ['ios'];
  if (remark === 'web') return ['web'];
  if (remark === 'apps') return ['android', 'ios'];
  if (/(?:^|; )not on iOS$/.test(remark)) return ['android', 'web'];
  return null;
}

function testIdRegExp(id) {
  const parts = id.split(/(<[^>]*>)/);
  let src = '';
  for (const part of parts) {
    if (part === '<n>') src += '[1-9][0-9]*';
    else if (part === '<option>') src += '[a-z0-9]+(?:-[a-z0-9]+)*';
    else if (part.startsWith('<')) return null;
    else if (/^[a-z0-9]*(?:-[a-z0-9]*)*$/.test(part)) src += part;
    else return null;
  }
  return new RegExp(`^${src}$`);
}

/** Parses the text of STEPS.md. options.tileSets: the set names of spec/testdata/SETS.md. */
export function parseStepsDoc(text, { tileSets, where = 'openspec/STEPS.md' } = {}) {
  const problems = [];
  const fail = (line, msg) => problems.push(`${where}${line ? `:${line}` : ''}: ${msg}`);
  const lines = text.split('\n');

  // --- sections ---------------------------------------------------------------------------
  const headings = [];
  let fenced = false;
  lines.forEach((l, i) => {
    if (l.startsWith('```')) fenced = !fenced;
    if (fenced) return;
    const m = /^(#{2,3}) (\d+(?:\.\d+)?) (.+)$/.exec(l);
    if (m) headings.push({ index: i, level: m[1].length, number: m[2], title: m[3] });
  });
  const section = (number) => {
    const k = headings.findIndex((h) => h.number === number);
    if (k < 0) {
      fail(0, `section ${number} not found`);
      return null;
    }
    const h = headings[k];
    const next = headings.slice(k + 1).find((x) => x.level <= h.level);
    return { start: h.index + 1, end: next ? next.index : lines.length, title: h.title };
  };
  const tablesIn = (sec, isHeader) => {
    const out = [];
    if (!sec) return out;
    for (let i = sec.start; i < sec.end; i++) {
      if (!lines[i].startsWith('|')) continue;
      const header = splitTableRow(lines[i]);
      let table;
      try {
        table = readTable(lines, i, where);
      } catch (e) {
        problems.push(e.message);
        while (i < sec.end && lines[i].startsWith('|')) i++;
        continue;
      }
      out.push({ ...table, headerLine: i + 1, known: isHeader(header) });
      i = table.end - 1;
    }
    return out;
  };
  const sameHeader = (...names) => (h) => h && h.length === names.length && h.every((c, i) => (Array.isArray(names[i]) ? names[i].includes(c) : names[i] === c));

  const versionMatch = /^Version (\S+), for draft (\S+) of `spec\/SPEC\.md`\.$/m.exec(text);
  if (!versionMatch) fail(0, 'the line "Version <v>, for draft <d> of `spec/SPEC.md`." not found');

  // --- section 6: the steps ---------------------------------------------------------------
  const steps = [];
  const byNumber = new Map();
  const sec6 = section('6');
  const subsections = headings.filter((h) => h.level === 3 && h.number.startsWith('6.'));
  if (sec6 && subsections.length === 0) fail(0, 'section 6 has no subsections');
  for (const h of subsections) {
    const sec = section(h.number);
    const tables = tablesIn(sec, sameHeader('#', 'Pattern', ['Meaning', 'Passes when'], 'S', 'On'));
    if (tables.length !== 1) fail(h.index + 1, `section ${h.number} must hold exactly one table of steps, found ${tables.length}`);
    for (const table of tables) {
      if (!table.known) {
        fail(table.headerLine, `a table of section 6 must have the header "| # | Pattern | Meaning or Passes when | S | On |"`);
        continue;
      }
      for (const row of table.rows) {
        const [num, patternCell, meaning, sCell, onCell] = row.cells;
        const bad = (msg) => fail(row.line, `step row "${num}": ${msg}`);
        if (!/^[1-9]\d*$/.test(num)) {
          bad('the first cell is not a step number');
          continue;
        }
        const number = +num;
        const pattern = soleCodeSpan(patternCell);
        if (pattern === null) {
          bad('the pattern cell is not exactly one text in backticks');
          continue;
        }
        let nodes;
        try {
          nodes = parsePattern(pattern);
        } catch (e) {
          bad(e.message);
          continue;
        }
        let s = S_VALUES[sCell];
        if (!s) {
          const m = /^0; σ (?:for|on) .+$/.exec(sCell);
          if (m) s = { settle: 'conditional', advances: true };
        }
        if (!s) {
          bad(`the S cell "${sCell}" is none of ${Object.keys(S_VALUES).join(', ')} or "0; σ for/on …"`);
          continue;
        }
        const on = parseOn(onCell);
        if (!on) {
          bad(`the On cell "${onCell}" is not all, apps or a list of android, ios, web`);
          continue;
        }
        if (byNumber.has(number)) {
          bad(`the number is used twice (also line ${byNumber.get(number).line})`);
          continue;
        }
        const step = {
          number,
          pattern,
          section: h.number,
          sectionTitle: h.title,
          table: table.header[2] === 'Passes when' ? 'check' : 'meaning',
          description: meaning,
          s: { raw: sCell, settle: s.settle, advances: s.advances },
          on,
          parameters: paramNames(nodes),
          dataTable: null,
          timing: h.number === '6.16',
          needsEmulator: false,
          deviceOn: [],
          deviceTag: null,
          line: row.line,
          nodes,
        };
        steps.push(step);
        byNumber.set(number, step);
      }
    }
    // a table row outside a parsed table cannot occur: tablesIn takes every "|" line
  }
  const patternsSeen = new Map();
  for (const st of steps) {
    if (patternsSeen.has(st.pattern)) fail(st.line, `steps ${patternsSeen.get(st.pattern)} and ${st.number} have the same pattern`);
    patternsSeen.set(st.pattern, st.number);
  }

  // retired numbers (section 9)
  const retired = [];
  const retiredMatch = /^Retired numbers: ([\d, and\n]+?)\. The next free/m.exec(text);
  if (!retiredMatch) fail(0, 'section 9: the sentence "Retired numbers: … ." not found');
  else {
    for (const m of retiredMatch[1].matchAll(/\d+/g)) retired.push(+m[0]);
    for (const n of retired) if (byNumber.has(n)) fail(byNumber.get(n).line, `step ${n} uses a retired number`);
  }

  // --- data tables --------------------------------------------------------------------------
  for (const st of steps) {
    if (!st.pattern.endsWith(':')) continue;
    const spec = TABLE_COLUMNS[st.number];
    const spans = codeSpans(st.description);
    if (spec && spec.sameAs) {
      if (!st.description.includes(spec.mention)) fail(st.line, `step ${st.number}: its row no longer says "${spec.mention}"`);
      const base = TABLE_COLUMNS[spec.sameAs];
      st.dataTable = { required: base.required, optional: base.optional, atLeastOne: false, sameAsStep: spec.sameAs };
    } else if (spec) {
      for (const c of [...spec.required, ...spec.optional]) {
        if (!spans.includes(c)) fail(st.line, `step ${st.number}: its row no longer names the column \`${c}\``);
      }
      st.dataTable = { required: spec.required, optional: spec.optional, atLeastOne: !!spec.atLeastOne };
    } else {
      const m = /\bColumns? ((?:`[^`]+`(?:, | and )?)+)/.exec(st.description);
      if (!m) fail(st.line, `step ${st.number} takes a data table, but its row does not say "Column(s) \`a\`, \`b\` …", and tools/spec/lib/steps-doc.mjs does not list its columns`);
      else st.dataTable = { required: codeSpans(m[1]), optional: [], atLeastOne: false };
    }
  }
  for (const n of Object.keys(TABLE_COLUMNS)) {
    const st = byNumber.get(+n);
    if (!st) fail(0, `step ${n}, whose data table tools/spec knows, is not in section 6`);
    else if (!st.pattern.endsWith(':')) fail(st.line, `step ${n} no longer takes a data table`);
  }

  // --- section 3: types, enumerations, forms ------------------------------------------------
  const typeRows = [];
  for (const table of tablesIn(section('3.2'), sameHeader('Type', 'Written as', 'Examples'))) {
    if (!table.known) {
      fail(table.headerLine, 'unknown table in 3.2');
      continue;
    }
    for (const row of table.rows) {
      const names = codeSpans(row.cells[0]);
      if (names.length === 0 || names.some((n) => !/^\{[a-z-]+\}$/.test(n)) || names.map((n) => `\`${n}\``).join(', ') !== row.cells[0]) {
        fail(row.line, `3.2: the type cell "${row.cells[0]}" is not a list of {types}`);
        continue;
      }
      for (const n of names) typeRows.push({ name: n.slice(1, -1), writtenAs: row.cells[1], examples: row.cells[2], line: row.line });
    }
  }
  const docTypes = typeRows.map((t) => t.name);
  for (const n of docTypes) if (!TYPE_NAMES.includes(n)) fail(0, `3.2 defines the type {${n}}, which tools/spec/lib/types.mjs does not implement`);
  for (const n of TYPE_NAMES) if (!docTypes.includes(n)) fail(0, `tools/spec/lib/types.mjs implements {${n}}, which 3.2 no longer defines`);
  if (new Set(docTypes).size !== docTypes.length) fail(0, '3.2 defines a type twice');

  const enums = [];
  for (const table of tablesIn(section('3.3'), sameHeader('Enumeration', 'Values'))) {
    if (!table.known) {
      fail(table.headerLine, 'unknown table in 3.3');
      continue;
    }
    for (const row of table.rows) {
      const span = soleCodeSpan(row.cells[0]);
      if (!span || !/^\{[a-z-]+\}$/.test(span)) {
        fail(row.line, `3.3: the enumeration cell "${row.cells[0]}" is not one {name}`);
        continue;
      }
      const name = span.slice(1, -1);
      const found = spansWithRemarks(row.cells[1]);
      const values = [];
      for (const { value, remark } of found) {
        const only = remarkPlatforms(remark);
        if (!only && remark !== null && /\b(iOS|Android|web|apps)\b/.test(remark) && !UNLIMITING_REMARKS.has(remark)) {
          fail(row.line, `3.3 {${name}}: the remark "(${remark})" after \`${value}\` names a platform in a form that tools/spec does not know`);
        }
        values.push({ value, only });
      }
      if (name in CUSTOM_ENUMS) {
        const expected = CUSTOM_ENUMS[name];
        const got = values.map((v) => v.value);
        if (JSON.stringify(got) !== JSON.stringify(expected)) {
          fail(row.line, `3.3 {${name}}: the values changed; tools/spec/lib/types.mjs reads this enumeration by hand and expects ${JSON.stringify(expected)}, found ${JSON.stringify(got)}`);
        }
      } else if (values.length === 0) {
        fail(row.line, `3.3 {${name}}: no value in backticks`);
      }
      enums.push({ name, values, raw: row.cells[1], line: row.line });
    }
  }
  const docEnums = enums.map((e) => e.name);
  for (const n of docEnums) if (!ENUM_NAMES.includes(n)) fail(0, `3.3 defines the enumeration {${n}}, which tools/spec/lib/types.mjs does not list`);
  for (const n of ENUM_NAMES) if (!docEnums.includes(n)) fail(0, `tools/spec/lib/types.mjs lists {${n}}, which 3.3 no longer defines`);
  if (new Set(docEnums).size !== docEnums.length) fail(0, '3.3 defines an enumeration twice');
  for (const n of docEnums) if (docTypes.includes(n)) fail(0, `{${n}} is both a type of 3.2 and an enumeration of 3.3`);

  // 3.5 points
  const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sec35 = section('3.5');
  const pointTables = tablesIn(sec35, sameHeader('`{point}`', 'The point'));
  if (pointTables.length !== 1 || !pointTables[0].known) fail(0, '3.5: the table "| `{point}` | The point |" not found');
  else {
    const forms = pointTables[0].rows.flatMap((r) => codeSpans(r.cells[0]));
    if (!sameList(forms, POINT_FORMS)) fail(pointTables[0].headerLine, `3.5: the forms of {point} changed; tools/spec/lib/types.mjs expects ${JSON.stringify(POINT_FORMS)}, found ${JSON.stringify(forms)}`);
  }
  // 3.6 requests
  const sec36 = section('3.6');
  if (sec36) {
    const reqTables = tablesIn(sec36, sameHeader('Form', 'Requests'));
    if (reqTables.length !== 1 || !reqTables[0].known) fail(0, '3.6: the table "| Form | Requests |" not found');
    else {
      const forms = reqTables[0].rows.flatMap((r) => codeSpans(r.cells[0]));
      if (!sameList(forms, REQUESTS_FORMS)) fail(reqTables[0].headerLine, `3.6: the forms of {requests} changed; expected ${JSON.stringify(REQUESTS_FORMS)}, found ${JSON.stringify(forms)}`);
    }
    const prose = lines.slice(sec36.start, sec36.end).join('\n').split(/\n\n+/);
    const para = (start) => prose.find((p) => p.startsWith(start));
    const kind = para('`{request-kind}`, what a count');
    const one = para('`{request}`, one request');
    if (!kind) fail(0, '3.6: the paragraph of {request-kind} not found');
    else if (!sameList(codeSpans(kind).slice(1), REQUEST_KIND_FORMS)) fail(0, `3.6: the forms of {request-kind} changed; expected ${JSON.stringify(REQUEST_KIND_FORMS)}, found ${JSON.stringify(codeSpans(kind).slice(1))}`);
    if (!one) fail(0, '3.6: the paragraph of {request} not found');
    else if (!sameList(codeSpans(one).slice(1), REQUEST_FORMS)) fail(0, `3.6: the forms of {request} changed; expected ${JSON.stringify(REQUEST_FORMS)}, found ${JSON.stringify(codeSpans(one).slice(1))}`);
  }
  // {server}: the three servers of 3.2
  const serverRow = typeRows.find((t) => t.name === 'server');
  if (serverRow && !sameList(codeSpans(serverRow.writtenAs), SERVERS)) fail(serverRow.line, `3.2 {server}: the servers changed; expected ${JSON.stringify(SERVERS)}`);

  // 3.7 named positions
  const namedPositions = [];
  const posTables = tablesIn(section('3.7'), sameHeader('Name', 'Latitude', 'Longitude', 'What it is'));
  if (posTables.length !== 1 || !posTables[0].known) fail(0, '3.7: the table "| Name | Latitude | Longitude | What it is |" not found');
  else {
    for (const row of posTables[0].rows) {
      const [name, lat, lon] = row.cells;
      const la = /^(\d+(?:\.\d+)?)° ([NS])$/.exec(lat);
      const lo = /^(\d+(?:\.\d+)?)° ([EW])$/.exec(lon);
      if (!name || /[`{}()|]/.test(name) || !la || !lo) {
        fail(row.line, `3.7: cannot read the named position "${name}"`);
        continue;
      }
      namedPositions.push({ name, latitude: lat, longitude: lon });
    }
  }

  // the works of 6.16
  let works = [];
  const sec616 = section('6.16');
  if (sec616) {
    const paras = lines.slice(sec616.start, sec616.end).join('\n').split(/\n\n+/);
    const p = paras.find((x) => x.startsWith('The works (`{work}`), each a row of BUDGET-4:'));
    if (!p) fail(0, '6.16: the paragraph "The works (`{work}`), each a row of BUDGET-4:" not found');
    else {
      works = codeSpans(p.replace(/\n/g, ' ')).filter((s) => s !== '{work}' && s !== 'Sun & shade');
      if (works.length === 0 || works.some((w) => !/^(the|a) /.test(w))) fail(0, `6.16: cannot read the works: ${JSON.stringify(works)}`);
    }
  }

  // --- 2.7: device tags; 4.8: emulator steps --------------------------------------------------
  const tagTables = tablesIn(section('2.7'), sameHeader('Step', 'Device tag'));
  if (tagTables.length !== 1 || !tagTables[0].known) fail(0, '2.7: the table "| Step | Device tag |" not found');
  else {
    const rows = tagTables[0].rows;
    if (rows.length !== DEVICE_TAG_ROWS.length) fail(tagTables[0].headerLine, `2.7: the device tag table has ${rows.length} rows; tools/spec implements ${DEVICE_TAG_ROWS.length}`);
    rows.forEach((row, i) => {
      const exp = DEVICE_TAG_ROWS[i];
      if (!exp) return;
      if (row.cells[0] !== exp.cell || row.cells[1] !== exp.tag) fail(row.line, `2.7: the device tag row changed; tools/spec implements "${exp.cell}" -> "${exp.tag}"`);
      if (exp.step !== null) {
        const st = byNumber.get(exp.step);
        const quoted = codeSpans(row.cells[0])[0];
        if (!st || !quoted || !st.pattern.startsWith(quoted)) fail(row.line, `2.7: step ${exp.step} is not "${quoted}" in section 6`);
      }
    });
  }
  const emulatorSteps = [];
  const sec48 = section('4.8');
  if (sec48) {
    const body = lines.slice(sec48.start, sec48.end).join(' ').replace(/\s+/g, ' ');
    const m = /These steps run on the emulator only: (.+?)\. The Android definitions say so/.exec(body);
    if (!m) fail(0, '4.8: the sentence "These steps run on the emulator only: … ." not found');
    else {
      for (const x of m[1].matchAll(/\d+/g)) emulatorSteps.push(+x[0]);
      if (emulatorSteps.length === 0) fail(0, '4.8: no emulator step found');
      for (const n of emulatorSteps) {
        const st = byNumber.get(n);
        if (!st) fail(0, `4.8 names step ${n} as an emulator step, which section 6 does not have`);
        else if (!st.on.includes('android')) fail(st.line, `4.8 names step ${n} as an emulator step, but it is not available on Android`);
        else st.needsEmulator = true;
      }
    }
  }
  // The device steps of 4.8: the steps whose result on the JVM rests on a model or on a platform
  // that is not there. Written as groups of numbers, ranges (`25 to 29`), whole sections (`every
  // step of 6.11`: those available on Android) and `the steps that need the emulator`.
  const deviceSteps = { android: [] };
  if (sec48) {
    const body = lines.slice(sec48.start, sec48.end).join(' ').replace(/\s+/g, ' ');
    const m = /The device steps are: (.+?)\. A scenario is a device scenario/.exec(body);
    if (!m) fail(0, '4.8: the sentence "The device steps are: … . A scenario is a device scenario" not found');
    else {
      const found = new Set();
      const take = (n, what) => {
        const st = byNumber.get(n);
        if (!st) fail(0, `4.8 names step ${n} as a device step, which section 6 does not have`);
        else if (!st.on.includes('android')) fail(st.line, `4.8 names step ${n} as a device step${what}, but it is not available on Android`);
        else found.add(n);
      };
      let text = m[1];
      if (!text.includes('the steps that need the emulator')) fail(0, '4.8: the device steps do not name "the steps that need the emulator"');
      for (const n of emulatorSteps) if (byNumber.get(n)?.needsEmulator) found.add(n);
      text = text.replace(/every step of (\d+\.\d+)/g, (_, number) => {
        const ofSection = steps.filter((st) => st.section === number && st.on.includes('android'));
        if (ofSection.length === 0) fail(0, `4.8 names every step of ${number} as device steps, and section 6 has no step of ${number} on Android`);
        for (const st of ofSection) found.add(st.number);
        return '';
      });
      text = text.replace(/(\d+) to (\d+)/g, (_, from, to) => {
        if (!byNumber.has(+from) || !byNumber.has(+to) || +from >= +to) fail(0, `4.8: the device steps ${from} to ${to} are no range of steps of section 6`);
        else for (let n = +from; n <= +to; n++) if (byNumber.has(n)) take(n, ` (${from} to ${to})`);
        return '';
      });
      for (const x of text.matchAll(/\d+(?:\.\d+)?/g)) {
        if (x[0].includes('.')) fail(0, `4.8: the device steps name ${x[0]}, which is no step number`);
        else take(+x[0], '');
      }
      deviceSteps.android = [...found].sort((a, b) => a - b);
      for (const n of deviceSteps.android) byNumber.get(n).deviceOn = ['android'];
    }
  }
  const setTag = (n, tag) => {
    const st = byNumber.get(n);
    if (st) st.deviceTag = tag;
  };
  setTag(211, { tag: '@android-<n>', when: 'always' });
  setTag(212, { tag: '@no-play-services', when: 'always' });
  setTag(216, { tag: '@browser-<engine>', when: 'always' });
  setTag(44, { tag: '@window-<w>x<h>', when: 'before the first launch' });

  // --- the steps this tool knows by number ----------------------------------------------------
  const expectPattern = (n, pattern, why) => {
    const st = byNumber.get(n);
    if (!st) fail(0, `step ${n} (${why}) is not in section 6`);
    else if (st.pattern !== pattern) fail(st.line, `step ${n} (${why}) has the pattern "${st.pattern}"; tools/spec was written for "${pattern}"`);
  };
  for (const [n, c] of Object.entries(STEP_CONSTRAINTS)) {
    expectPattern(+n, c.pattern, 'a step with a constraint of its own');
    const st = byNumber.get(+n);
    if (st && c.mention && !st.description.includes(c.mention)) fail(st.line, `step ${n}: its row no longer says "${c.mention}"`);
    if (st && c.oneOf) {
      const spans = codeSpans(st.description);
      for (const v of c.oneOf.values) if (!spans.includes(v)) fail(st.line, `step ${n}: its row no longer names the value \`${v}\``);
    }
  }
  for (const [n, p] of Object.entries(LAUNCH_STEPS)) expectPattern(+n, p, 'a launch');
  for (const [n, p] of Object.entries(CASE_STEPS)) expectPattern(+n, p, 'a step of a case scenario');
  for (const st of steps) {
    if (st.parameters.includes('tolerance') && !TOLERANCE_KINDS[st.number]) fail(st.line, `step ${st.number} takes a {tolerance}, and tools/spec/lib/steps-doc.mjs does not say which forms its value allows`);
  }
  for (const n of Object.keys(TOLERANCE_KINDS)) {
    const st = byNumber.get(+n);
    if (!st || !st.parameters.includes('tolerance')) fail(0, `step ${n}, for which tools/spec lists tolerance forms, takes no {tolerance}`);
  }

  // --- section 10: test ids and readable states -------------------------------------------------
  const testIds = [];
  const sec102 = section('10.2');
  const idTables = tablesIn(sec102, sameHeader('Test id', 'Element', 'Rule', 'On'));
  if (idTables.length === 0) fail(0, '10.2: no table of test ids found');
  for (const table of idTables) {
    if (!table.known) {
      fail(table.headerLine, 'unknown table in 10.2');
      continue;
    }
    let caption = '';
    for (let i = table.headerLine - 2; i >= sec102.start; i--) {
      if (lines[i].trim() !== '') {
        caption = lines[i].trim().replace(/:$/, '');
        break;
      }
    }
    for (const row of table.rows) {
      const id = soleCodeSpan(row.cells[0]);
      const on = row.cells[3] === 'web' ? ['web'] : row.cells[3] === 'all' || row.cells[3] === 'apps' ? parseOn(row.cells[3]) : null;
      const regex = id === null ? null : testIdRegExp(id);
      if (id === null || !regex) {
        fail(row.line, `10.2: cannot read the test id "${row.cells[0]}" (kebab case, with <n> or <option>)`);
        continue;
      }
      if (!on) {
        fail(row.line, `10.2: test id ${id}: the On cell "${row.cells[3]}" is not all, apps or web`);
        continue;
      }
      if (testIds.some((t) => t.id === id)) {
        fail(row.line, `10.2: the test id ${id} is listed twice`);
        continue;
      }
      testIds.push({ id, screen: caption, element: row.cells[1], rule: row.cells[2], on, regex, line: row.line });
    }
  }
  const readableStates = [];
  for (const table of tablesIn(section('10.3'), sameHeader('Element', 'State', 'Values', 'Rule'))) {
    if (!table.known) continue; // 10.3 also holds the table of platforms' forms
    for (const row of table.rows) {
      readableStates.push({ element: row.cells[0], states: codeSpans(row.cells[1]), values: row.cells[2], rule: row.cells[3] });
    }
  }
  if (readableStates.length === 0) fail(0, '10.3: the table of readable states not found');
  // a concrete id must belong to one listed id only
  const idSamples = testIds.map((t) => t.id.replace(/<n>/g, '2').replace(/<option>/g, 'a-1'));
  idSamples.forEach((sample, i) => {
    const hits = testIds.filter((t) => t.regex.test(sample));
    if (hits.length !== 1) fail(testIds[i].line, `10.2: the id ${sample} fits ${hits.length} listed ids (${hits.map((h) => h.id).join(', ')})`);
  });

  // --- parameters of the patterns; the readers --------------------------------------------------
  const known = new Set([...TYPE_NAMES, ...ENUM_NAMES]);
  for (const st of steps) {
    for (const p of st.parameters) {
      if (!known.has(p)) fail(st.line, `step ${st.number} uses {${p}}, which section 3 does not define; a run that adds a step with a type of its own (7.5) must teach tools/spec/lib/types.mjs to read it`);
    }
  }
  if (!tileSets || tileSets.length === 0) fail(0, 'no tile set names given (spec/testdata/SETS.md)');

  if (problems.length) throw new VocabularyError(problems);

  const env = {
    testIds,
    namedPositions: namedPositions.map((p) => p.name),
    tileSets,
    enums: Object.fromEntries(enums.map((e) => [e.name, e.values.map((v) => v.value)])),
    works,
  };
  let made;
  try {
    made = createTypes(env);
  } catch (e) {
    throw new VocabularyError([`${where}: section 3: ${e.message}`]);
  }
  for (const st of steps) {
    st.coarse = coarseRegExp(st.nodes);
    Object.assign(st, literalEnds(st.nodes));
  }

  const vocabulary = {
    source: where,
    version: versionMatch[1],
    specDraft: versionMatch[2],
    steps,
    byNumber,
    types: typeRows,
    enums,
    pointForms: POINT_FORMS,
    requestsForms: REQUESTS_FORMS,
    requestKindForms: REQUEST_KIND_FORMS,
    requestForms: REQUEST_FORMS,
    namedPositions,
    tileSets,
    works,
    retired,
    emulatorSteps,
    deviceSteps,
    testIds,
    readableStates,
    readers: made.types,
    readerState: made.state,
    env,
  };

  const overlaps = selfTest(vocabulary);
  if (overlaps.length) throw new VocabularyError(overlaps.map((o) => `${where}: ${o}`));
  return vocabulary;
}

/** The steps whose pattern the text could match: a cheap filter before the strict reading. */
export function candidates(vocabulary, text) {
  const out = [];
  for (const st of vocabulary.steps) {
    if (!text.startsWith(st.prefix) || !text.endsWith(st.suffix)) continue;
    if (!st.coarse.test(text)) continue;
    out.push(st);
  }
  return out;
}

/** Every step whose pattern the whole text matches, with the readings of its parameters. */
export function matchStep(vocabulary, text) {
  const out = [];
  for (const st of candidates(vocabulary, text)) {
    const readings = matchWhole(st.nodes, vocabulary.readers, text);
    if (readings.length) out.push({ step: st, readings });
  }
  return out;
}

function expand(nodes, samples, limit) {
  // the choices of every node, then: every combination when there are few, else each choice of
  // each node with the first choice of the others
  const choices = nodes.map((n) => {
    if (n.t === 'lit') return [n.s];
    if (n.t === 'alt') return n.words;
    if (n.t === 'opt') return ['', ...expand(n.nodes, samples, 12)];
    return samples[n.name];
  });
  const total = choices.reduce((a, c) => a * c.length, 1);
  const out = new Set();
  if (total <= limit) {
    const walk = (i, acc) => {
      if (i === choices.length) return void out.add(acc);
      for (const c of choices[i]) walk(i + 1, acc + c);
    };
    walk(0, '');
  } else {
    for (let i = 0; i < choices.length; i++) {
      for (const c of choices[i]) out.add(choices.map((list, j) => (j === i ? c : list[0])).join(''));
    }
    out.add(choices.map((list) => list[list.length - 1]).join(''));
  }
  return [...out];
}

/**
 * 3.1: "No step text matches two patterns." Writes sample texts of every pattern, with every
 * alternative, every optional part and several values of each parameter, and reports each text
 * that its own pattern does not match, that another pattern matches too, or that can be read in
 * two ways. This finds overlaps between the patterns; it is not a proof that none exists.
 */
export function selfTest(vocabulary) {
  const problems = [];
  const samples = sampleValues(vocabulary.env);
  for (const [name, list] of Object.entries(samples)) {
    const reader = vocabulary.readers[name];
    for (const v of list) {
      if (!reader || !reader(v, 0).includes(v.length)) problems.push(`self-test: the sample "${v}" is not read as {${name}}`);
    }
  }
  if (problems.length) return problems;
  for (const st of vocabulary.steps) {
    for (const text of expand(st.nodes, samples, 96)) {
      const hits = matchStep(vocabulary, text);
      const own = hits.find((h) => h.step === st);
      if (!own) problems.push(`self-test: step ${st.number} does not match its own sample "${text}"`);
      else if (own.readings.length > 1) problems.push(`step ${st.number} reads the text "${text}" in ${own.readings.length} ways (3.1: which alternative is written belongs to the step's meaning)`);
      if (hits.length > 1) problems.push(`ambiguous patterns (3.1: no step text matches two patterns): "${text}" matches steps ${hits.map((h) => h.step.number).join(' and ')}`);
    }
  }
  return [...new Set(problems)];
}

/** Reads the names of the tile sets from spec/testdata/SETS.md: first cells `T-…` of its tables. */
export function parseTileSets(text) {
  const names = [];
  for (const line of text.split('\n')) {
    const cells = splitTableRow(line);
    if (cells && /^T-[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(cells[0]) && !names.includes(cells[0])) names.push(cells[0]);
  }
  return names;
}

/** Loads the vocabulary of a repository. Throws VocabularyError. */
export function loadVocabulary(root) {
  const stepsPath = path.join(root, 'openspec', 'STEPS.md');
  const setsPath = path.join(root, 'spec', 'testdata', 'SETS.md');
  let text;
  let setsText;
  try {
    text = readFileSync(stepsPath, 'utf8');
  } catch (e) {
    throw new VocabularyError([`cannot read ${stepsPath}: ${e.message}`]);
  }
  try {
    setsText = readFileSync(setsPath, 'utf8');
  } catch (e) {
    throw new VocabularyError([`cannot read ${setsPath}: ${e.message}`]);
  }
  return parseStepsDoc(text, { tileSets: parseTileSets(setsText) });
}

/** The vocabulary as plain data, for `vocabulary.mjs --json` and the platforms' completeness checks. */
export function vocabularyJson(v) {
  return {
    source: v.source,
    version: v.version,
    specDraft: v.specDraft,
    counts: {
      steps: v.steps.length,
      types: v.types.length,
      enumerations: v.enums.length,
      testIds: v.testIds.length,
      namedPositions: v.namedPositions.length,
    },
    steps: v.steps.map((s) => ({
      number: s.number,
      pattern: s.pattern,
      section: s.section,
      sectionTitle: s.sectionTitle,
      table: s.table,
      on: s.on,
      s: s.s.raw,
      settle: s.s.settle,
      advancesClock: s.s.advances,
      parameters: s.parameters,
      dataTable: s.dataTable,
      timing: s.timing,
      needsEmulator: s.needsEmulator,
      deviceOn: s.deviceOn,
      deviceTag: s.deviceTag,
      toleranceForms: TOLERANCE_KINDS[s.number] ?? null,
      description: s.description,
    })),
    types: v.types.map((t) => ({ name: t.name, writtenAs: t.writtenAs, examples: t.examples })),
    enumerations: v.enums.map((e) => ({
      name: e.name,
      // {work}: the works of 6.16; {computation}: without the `Sun & shade` that its text also quotes
      values: e.name === 'work'
        ? v.works.map((value) => ({ value, only: null }))
        : e.values.filter((x) => !(e.name === 'computation' && x.value === 'Sun & shade')),
      text: e.raw,
    })),
    points: v.pointForms,
    requests: v.requestsForms,
    requestKinds: [...new Set(v.requestKindForms)],
    request: v.requestForms,
    namedPositions: v.namedPositions,
    tileSets: v.tileSets,
    works: v.works,
    retiredNumbers: v.retired,
    emulatorSteps: v.emulatorSteps,
    deviceSteps: v.deviceSteps,
    testIds: v.testIds.map((t) => ({ id: t.id, pattern: t.regex.source, screen: t.screen, element: t.element, rule: t.rule, on: t.on })),
    readableStates: v.readableStates,
  };
}
