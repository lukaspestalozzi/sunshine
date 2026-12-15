#!/usr/bin/env node
// The boundary check (D3, D5): which module may import which, which globals only the platform may
// use, and that no test is skipped, pending, expected to fail or run alone (QA-3). Trust-critical
// (QA-8). It reads the sources as text; it has no dependency.
//
//   node scripts/check-boundaries.mjs [--root <the web folder>]
//
// It checks every source file under src/ and tests/. One line per finding:
//   <file>:<line>: [<rule>] <reason>
// Exit codes: 0 no finding; 1 findings; 2 the check could not run.
//
// The rules, by the layer that a file's path gives it:
//
// | Layer            | May import (relative addresses)                                                        |
// | ---------------- | -------------------------------------------------------------------------------------- |
// | src/core/        | core/                                                                                  |
// | src/platform/    | platform/, core/types.ts; as types testhook/contract.ts                                |
// | src/testhook/    | testhook/, core/, platform/; as types engine/, state/, app/context.ts                  |
// | src/data/        | data/, core/, platform/types.ts; as types platform/, app/context.ts                    |
// | src/engine/      | engine/, core/, data/, platform/types.ts; as types platform/, app/context.ts           |
// | src/state/       | state/, core/, data/, engine/, platform/types.ts; as types platform/, app/context.ts   |
// | src/ui/          | ui/, core/, data/, engine/, state/, generated/, platform/types.ts; as types platform/, |
// |                  | testhook/contract.ts, app/context.ts                                                   |
// | src/app/         | app/, core/, data/, engine/, state/, testhook/, platform/types.ts; as types platform/  |
// | src/main.ts      | everything under src/                                                                  |
// | src/worker.ts    | core/, engine/compute-worker.ts                                                        |
// | tests/           | tests/, src/core/types.ts, src/data/*-format.ts, src/testhook/contract.ts,             |
// |                  | tools/spec/lib/ of the repository                                                      |
// | tests/cases/,    | also src/core/                                                                         |
// | tests/proof/     |                                                                                        |
// | tests/stub/      | also src/platform/, src/testhook/                                                      |
//
// - A unit test (`*.test.ts`) may import what its layer may, and also platform/testing.ts and
//   tools/spec/lib/; a test under tests/ also src/core/webp.ts and src/core/terrarium.ts. Nothing
//   else imports platform/testing.ts.
// - A relative address names its file with its extension, and is a literal.
// - Packages: a source file under src/ that is no test imports only production dependencies of
//   package.json, and no `node:` module; core/, platform/ and testhook/ import no package at all,
//   but core/webp.ts the decoder `@jsquash/webp`. Tests and tests/ import any package.
// - Globals (src/ without its tests): outside platform/ no `window`, `navigator`, `fetch`,
//   `new Worker`, timers, frames, `Date.now`, `new Date()`, `performance`, `localStorage`,
//   `indexedDB`, `Math.random`, `Intl` (but core/time.ts), nor another door to the same things
//   (`globalThis`, `self`, `XMLHttpRequest`, ...). `document` only in ui/ and main.ts; main.ts
//   starts the workers with `new Worker`; worker.ts is the worker's own door (`self`,
//   `performance` for the duration of its work).
// - Tests: no `.skip`, `.fixme`, `.only`, `.todo`, no `test.fail`, no option `skip` or `todo`.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// --- reading a source as tokens ------------------------------------------------------------------

const REGEX_AFTER_WORD = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'case',
  'do',
  'else',
  'yield',
  'await',
]);

/**
 * The tokens of a source: { kind: 'word' | 'string' | 'template' | 'regex' | 'number' | 'punct', text, line }.
 * Comments are left out. A string's text is its content. The code inside `${ }` of a template is
 * read as tokens too. This is no parser: it is exact enough to tell code from text.
 */
export function tokenize(source) {
  const tokens = [];
  let i = 0;
  let line = 1;
  const n = source.length;
  const push = (kind, text, at) => tokens.push({ kind, text, line: at });
  const regexMayStart = () => {
    const prev = tokens[tokens.length - 1];
    if (!prev) return true;
    if (prev.kind === 'word') return REGEX_AFTER_WORD.has(prev.text);
    if (prev.kind !== 'punct') return false;
    return ![')', ']', '}', '<'].includes(prev.text);
  };
  /** Reads a template from the character after its opening backtick; returns nothing. */
  const template = () => {
    const at = line;
    let text = '';
    while (i < n && source[i] !== '`') {
      if (source[i] === '\\') {
        text += source.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (source[i] === '$' && source[i + 1] === '{') {
        i += 2;
        push('template', text, at);
        text = '';
        code('}');
        continue;
      }
      if (source[i] === '\n') line++;
      text += source[i++];
    }
    i++;
    push('template', text, at);
  };
  /** Reads code up to the closing character of the block it was called for (or to the end). */
  const code = (until) => {
    let depth = 0;
    while (i < n) {
      const c = source[i];
      if (c === '\n') {
        line++;
        i++;
      } else if (c === ' ' || c === '\t' || c === '\r') {
        i++;
      } else if (c === '/' && source[i + 1] === '/') {
        while (i < n && source[i] !== '\n') i++;
      } else if (c === '/' && source[i + 1] === '*') {
        const end = source.indexOf('*/', i + 2);
        const stop = end < 0 ? n : end + 2;
        for (let k = i; k < stop; k++) if (source[k] === '\n') line++;
        i = stop;
      } else if (c === "'" || c === '"') {
        let k = i + 1;
        let text = '';
        while (k < n && source[k] !== c && source[k] !== '\n') {
          if (source[k] === '\\') {
            text += source[k + 1] ?? '';
            k += 2;
          } else text += source[k++];
        }
        push('string', text, line);
        i = source[k] === c ? k + 1 : k;
      } else if (c === '`') {
        i++;
        template();
      } else if (c === '/' && regexMayStart() && regexEnd(source, i) > 0) {
        const end = regexEnd(source, i);
        push('regex', source.slice(i, end), line);
        i = end;
      } else if (/[A-Za-z_$À-￿]/.test(c)) {
        let k = i + 1;
        while (k < n && /[\w$À-￿]/.test(source[k])) k++;
        push('word', source.slice(i, k), line);
        i = k;
      } else if (/[0-9]/.test(c)) {
        let k = i + 1;
        while (k < n && /[\w.]/.test(source[k])) k++;
        push('number', source.slice(i, k), line);
        i = k;
      } else {
        if (until && c === until && depth === 0) {
          i++;
          return;
        }
        if (c === '{') depth++;
        if (c === '}') depth--;
        if (c === '?' && source[i + 1] === '.' && !/[0-9]/.test(source[i + 2] ?? '')) {
          push('punct', '?.', line);
          i += 2;
        } else {
          push('punct', c, line);
          i++;
        }
      }
    }
  };
  code(null);
  return tokens;
}

/** The index after a regular expression that starts at `from`, or -1 when the line holds none. */
function regexEnd(source, from) {
  let inClass = false;
  for (let k = from + 1; k < source.length; k++) {
    const c = source[k];
    if (c === '\n') return -1;
    if (c === '\\') k++;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) {
      k++;
      while (k < source.length && /[a-z]/.test(source[k])) k++;
      return k;
    }
  }
  return -1;
}

// --- imports -------------------------------------------------------------------------------------

/**
 * The addresses that a source imports: [{ address, typeOnly, line, how }], `how` being 'import',
 * 'export', 'dynamic' or 'url' (`new URL('./x', import.meta.url)`, the address of a worker or an
 * asset). A dynamic import whose address is no literal has the address null.
 */
export function importsOf(tokens) {
  const out = [];
  const is = (t, kind, text) => t !== undefined && t.kind === kind && (text === undefined || t.text === text);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind !== 'word') continue;
    const prev = tokens[i - 1];
    if (is(prev, 'punct', '.') || is(prev, 'punct', '?.')) continue;
    if (t.text === 'import') {
      const next = tokens[i + 1];
      if (is(next, 'punct', '.')) continue; // import.meta
      if (is(next, 'punct', '(')) {
        const arg = tokens[i + 2];
        const literal = is(arg, 'string') && (is(tokens[i + 3], 'punct', ')') || is(tokens[i + 3], 'punct', ','));
        out.push({ address: literal ? arg.text : null, typeOnly: false, line: t.line, how: 'dynamic' });
        continue;
      }
      if (is(next, 'string')) {
        out.push({ address: next.text, typeOnly: false, line: t.line, how: 'import' });
        continue;
      }
      // `import type X from`, `import type { X } from`; but `import type from 'x'` imports a value named type.
      const typeOnly =
        is(next, 'word', 'type') && !is(tokens[i + 2], 'word', 'from') && !is(tokens[i + 2], 'punct', ',');
      const from = fromClause(tokens, i + 1);
      if (from) out.push({ address: from.text, typeOnly, line: t.line, how: 'import' });
    } else if (t.text === 'export') {
      const next = tokens[i + 1];
      if (
        !is(next, 'punct', '*') &&
        !is(next, 'punct', '{') &&
        !(is(next, 'word', 'type') && is(tokens[i + 2], 'punct', '{'))
      )
        continue;
      const from = fromClause(tokens, i + 1);
      if (from) out.push({ address: from.text, typeOnly: is(next, 'word', 'type'), line: t.line, how: 'export' });
    } else if (
      t.text === 'URL' &&
      is(prev, 'word', 'new') &&
      is(tokens[i + 1], 'punct', '(') &&
      is(tokens[i + 2], 'string')
    ) {
      const a = tokens[i + 3];
      if (
        is(a, 'punct', ',') &&
        is(tokens[i + 4], 'word', 'import') &&
        is(tokens[i + 5], 'punct', '.') &&
        is(tokens[i + 6], 'word', 'meta')
      ) {
        out.push({ address: tokens[i + 2].text, typeOnly: false, line: t.line, how: 'url' });
      }
    }
  }
  return out;
}

/** The string after the `from` that ends the import or export clause starting at `at`, or null. */
function fromClause(tokens, at) {
  let depth = 0;
  for (let k = at; k < tokens.length && k < at + 4000; k++) {
    const t = tokens[k];
    if (t.kind === 'punct' && t.text === '{') depth++;
    else if (t.kind === 'punct' && t.text === '}') depth--;
    else if (t.kind === 'punct' && t.text === ';' && depth === 0) return null;
    else if (depth === 0 && t.kind === 'word' && t.text === 'from' && tokens[k + 1]?.kind === 'string')
      return tokens[k + 1];
    else if (
      depth === 0 &&
      t.kind === 'word' &&
      ['const', 'let', 'var', 'function', 'class', 'import', 'export'].includes(t.text)
    )
      return null;
  }
  return null;
}

// --- layers --------------------------------------------------------------------------------------

const SRC_LAYERS = ['core', 'platform', 'testhook', 'data', 'engine', 'state', 'ui', 'app'];
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;
const CODE_FILE = /\.[cm]?[jt]sx?$/;

/** The layer of a file by its path from the web folder, or null when the check does not read it. */
export function layerOf(file) {
  if (!CODE_FILE.test(file)) return null;
  if (file === 'src/main.ts') return 'main';
  if (file === 'src/worker.ts') return 'worker';
  if (file.startsWith('src/generated/')) return null;
  for (const layer of SRC_LAYERS) if (file.startsWith(`src/${layer}/`)) return layer;
  if (file.startsWith('src/')) return file.endsWith('.d.ts') && !file.slice(4).includes('/') ? null : 'outside';
  if (file.startsWith('tests/')) return 'tests';
  return null;
}

const under = (prefix) => (target) => target.startsWith(prefix);
const exactly = (file) => (target) => target === file;
const PLATFORM_TYPES = exactly('src/platform/types.ts');
const CONTEXT = exactly('src/app/context.ts');

/** Per layer: what may be imported as a value, and what only as a type. */
const MAY = {
  core: { value: [under('src/core/')], type: [] },
  platform: {
    value: [under('src/platform/'), exactly('src/core/types.ts')],
    type: [exactly('src/testhook/contract.ts')],
  },
  testhook: {
    value: [under('src/testhook/'), under('src/core/'), under('src/platform/')],
    type: [under('src/engine/'), under('src/state/'), CONTEXT],
  },
  data: { value: [under('src/data/'), under('src/core/'), PLATFORM_TYPES], type: [under('src/platform/'), CONTEXT] },
  engine: {
    value: [under('src/engine/'), under('src/core/'), under('src/data/'), PLATFORM_TYPES],
    type: [under('src/platform/'), CONTEXT],
  },
  state: {
    value: [under('src/state/'), under('src/core/'), under('src/data/'), under('src/engine/'), PLATFORM_TYPES],
    type: [under('src/platform/'), CONTEXT],
  },
  ui: {
    value: [
      under('src/ui/'),
      under('src/core/'),
      under('src/data/'),
      under('src/engine/'),
      under('src/state/'),
      under('src/generated/'),
      PLATFORM_TYPES,
    ],
    type: [under('src/platform/'), exactly('src/testhook/contract.ts'), CONTEXT],
  },
  app: {
    value: [
      under('src/app/'),
      under('src/core/'),
      under('src/data/'),
      under('src/engine/'),
      under('src/state/'),
      under('src/testhook/'),
      PLATFORM_TYPES,
    ],
    type: [under('src/platform/')],
  },
  main: { value: [under('src/')], type: [] },
  worker: { value: [under('src/core/'), exactly('src/engine/compute-worker.ts')], type: [] },
  tests: {
    value: [
      under('tests/'),
      exactly('src/core/types.ts'),
      (target) => /^src\/data\/[^/]+-format\.ts$/.test(target),
      exactly('src/testhook/contract.ts'),
      under('../tools/spec/lib/'),
    ],
    type: [],
  },
};
const TESTING = 'src/platform/testing.ts';
const SPEC_LIB = under('../tools/spec/lib/');

function mayImport(file, layer, target, typeOnly) {
  const test = TEST_FILE.test(file);
  if (target === TESTING) return test || layer === 'platform';
  const rules = MAY[layer];
  if (!rules) return false;
  if (rules.value.some((ok) => ok(target))) return true;
  if (typeOnly && rules.type.some((ok) => ok(target))) return true;
  if (test && SPEC_LIB(target)) return true;
  if (layer === 'tests') {
    if ((file.startsWith('tests/cases/') || file.startsWith('tests/proof/')) && target.startsWith('src/core/'))
      return true;
    if (file.startsWith('tests/stub/') && (target.startsWith('src/platform/') || target.startsWith('src/testhook/')))
      return true;
    if (test && (target === 'src/core/webp.ts' || target === 'src/core/terrarium.ts')) return true;
  }
  return false;
}

const packageName = (address) =>
  address.startsWith('@') ? address.split('/').slice(0, 2).join('/') : address.split('/')[0];

function checkImports(file, layer, tokens, production, findings) {
  const test = TEST_FILE.test(file);
  for (const imp of importsOf(tokens)) {
    const at = `${file}:${imp.line}`;
    if (imp.address === null) {
      findings.push(`${at}: [import] a dynamic import names its module as a literal`);
      continue;
    }
    const address = imp.address.replace(/[?#].*$/, '');
    // `new URL(...)` is held to the layers where it names code (a worker's entry); a folder or an asset is free.
    if (imp.how === 'url' && !CODE_FILE.test(address)) continue;
    if (address.startsWith('.')) {
      if (path.posix.extname(address) === '') {
        findings.push(`${at}: [extension] "${imp.address}": a relative address names its file with its extension`);
        continue;
      }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), address));
      if (!mayImport(file, layer, target, imp.typeOnly)) {
        const asType =
          !imp.typeOnly && layer in MAY && MAY[layer].type.some((ok) => ok(target))
            ? ' other than as a type (`import type`)'
            : '';
        findings.push(`${at}: [layer] ${describe(file, layer)} must not import ${target}${asType} (D3)`);
      }
      continue;
    }
    if (address.startsWith('/') || /^[a-z]+:\/\//i.test(address)) {
      findings.push(`${at}: [import] "${imp.address}": an import is relative or names a package`);
      continue;
    }
    if (layer === 'tests' || test) continue;
    if (address.startsWith('node:')) {
      findings.push(`${at}: [package] ${describe(file, layer)} must not import ${address}: the page has no Node`);
      continue;
    }
    const name = packageName(address);
    if (layer === 'core' || layer === 'platform' || layer === 'testhook') {
      if (!(file === 'src/core/webp.ts' && name === '@jsquash/webp'))
        findings.push(`${at}: [package] ${describe(file, layer)} must not import the package ${name} (D3)`);
    } else if (!production.has(name)) {
      findings.push(`${at}: [package] ${name} is no production dependency of package.json; only a test may import it`);
    }
  }
}

function describe(file, layer) {
  if (layer === 'outside') return `${file}, which lies outside the layers of D3,`;
  if (layer === 'main' || layer === 'worker') return file;
  return layer === 'tests' ? `${file} (tests/)` : `${file} (${layer}/)`;
}

// --- globals -------------------------------------------------------------------------------------

/** The doors that only the platform may use (D3, D5), by the name that a source uses. */
const FORBIDDEN_NAMES = new Map(
  Object.entries({
    window: 'the browser comes from Platform',
    globalThis: 'the browser comes from Platform',
    self: 'the browser comes from Platform',
    document: 'only ui/ touches the DOM',
    navigator: 'the browser comes from Platform.env',
    fetch: 'requests go through Platform.net',
    XMLHttpRequest: 'requests go through Platform.net',
    WebSocket: 'requests go through Platform.net',
    EventSource: 'requests go through Platform.net',
    importScripts: 'workers compute only',
    setTimeout: 'timers come from Platform.clock',
    clearTimeout: 'timers come from Platform.clock',
    setInterval: 'timers come from Platform.clock',
    clearInterval: 'timers come from Platform.clock',
    setImmediate: 'timers come from Platform.clock',
    requestIdleCallback: 'timers come from Platform.clock',
    requestAnimationFrame: 'frames come from Platform.frames, motions from Platform.clock.animate',
    cancelAnimationFrame: 'frames come from Platform.frames, motions from Platform.clock.animate',
    performance: 'durations come from Platform.clock.stopwatch',
    localStorage: 'storage comes from Platform.kv',
    sessionStorage: 'storage comes from Platform.kv',
    indexedDB: 'storage comes from Platform.db',
    caches: 'storage comes from Platform',
    Intl: 'only core/time.ts uses Intl',
  }),
);
/** Doors written as `A.b`. */
const FORBIDDEN_MEMBERS = new Map(
  Object.entries({
    'Date.now': 'time comes from Platform.clock',
    'Math.random': 'a calculation gives the same result every time',
    'AbortSignal.timeout': 'timers come from Platform.clock',
  }),
);
const FORBIDDEN_NEW = new Map(
  Object.entries({
    Worker: 'workers come from Platform.workers',
    SharedWorker: 'workers come from Platform.workers',
  }),
);

function allowedGlobals(file, layer) {
  if (layer === 'ui') return new Set(['document']);
  if (layer === 'main') return new Set(['document', 'new Worker']);
  if (layer === 'worker') return new Set(['self', 'performance']);
  if (file === 'src/core/time.ts') return new Set(['Intl']);
  return new Set();
}

function checkGlobals(file, layer, tokens, findings) {
  const allowed = allowedGlobals(file, layer);
  const is = (t, text) => t !== undefined && t.kind === 'punct' && t.text === text;
  const report = (t, name, why) => {
    if (!allowed.has(name)) findings.push(`${file}:${t.line}: [global] \`${name}\` outside platform/: ${why} (D3, D5)`);
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind !== 'word') continue;
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    if (is(prev, '.') || is(prev, '?.')) continue;
    if (is(next, '.') && tokens[i + 2]?.kind === 'word') {
      const member = `${t.text}.${tokens[i + 2].text}`;
      if (FORBIDDEN_MEMBERS.has(member)) report(t, member, FORBIDDEN_MEMBERS.get(member));
    }
    if (t.text === 'Date' && !is(next, '.')) {
      // `new Date()`, `new Date`, `Date()`: the current time. `new Date(x)` is a conversion.
      const called = is(next, '(');
      const withNew = prev?.kind === 'word' && prev.text === 'new';
      if ((called && is(tokens[i + 2], ')')) || (withNew && !called))
        report(t, 'new Date()', 'time comes from Platform.clock');
    }
    if (prev?.kind === 'word' && prev.text === 'new' && FORBIDDEN_NEW.has(t.text))
      report(t, `new ${t.text}`, FORBIDDEN_NEW.get(t.text));
    if (!FORBIDDEN_NAMES.has(t.text)) continue;
    // A member that is declared with the name of a global is no use of the global: `{ fetch: f }`,
    // `performance?: X;`, `setTimeout(fn, ms): TimerId;`, `setTimeout(fn, ms) { ... }`.
    const afterName = is(next, '?') ? tokens[i + 2] : next;
    if (
      is(afterName, ':') &&
      (prev === undefined ||
        is(prev, '{') ||
        is(prev, ',') ||
        is(prev, ';') ||
        (prev.kind === 'word' && prev.text === 'readonly'))
    )
      continue;
    if (is(next, '(')) {
      const after = tokens[closing(tokens, i + 1) + 1];
      if (is(after, '{') || is(after, ':')) continue;
    }
    report(t, t.text, FORBIDDEN_NAMES.get(t.text));
  }
}

/** The index of the bracket that closes the one at `open`. */
function closing(tokens, open) {
  let depth = 0;
  for (let k = open; k < tokens.length; k++) {
    if (tokens[k].kind !== 'punct') continue;
    if (tokens[k].text === '(') depth++;
    if (tokens[k].text === ')' && --depth === 0) return k;
  }
  return tokens.length;
}

// --- tests run as written (QA-3) -----------------------------------------------------------------

const NOT_RUN = new Set(['skip', 'fixme', 'only', 'todo']);
const TEST_OBJECTS = new Set(['test', 'it', 'describe', 'suite']);

function checkTests(file, tokens, findings) {
  const is = (t, text) => t !== undefined && t.kind === 'punct' && t.text === text;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind !== 'word') continue;
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    const member = is(prev, '.') || is(prev, '?.');
    if (member && NOT_RUN.has(t.text)) {
      findings.push(`${file}:${t.line}: [test] \`.${t.text}\`: every test runs as written (QA-3)`);
    } else if (member && t.text === 'fail' && tokens[i - 2]?.kind === 'word' && TEST_OBJECTS.has(tokens[i - 2].text)) {
      findings.push(`${file}:${t.line}: [test] \`${tokens[i - 2].text}.fail\`: no test is expected to fail (QA-3)`);
    } else if (
      !member &&
      (t.text === 'skip' || t.text === 'todo') &&
      (is(prev, '{') || is(prev, ',')) &&
      (is(next, ':') || is(next, '}') || is(next, ','))
    ) {
      findings.push(`${file}:${t.line}: [test] the option \`${t.text}\`: every test runs as written (QA-3)`);
    }
  }
}

// --- the check -----------------------------------------------------------------------------------

/**
 * The findings of one source. `file` is its path from the web folder with `/`; `production` the
 * names of the production dependencies.
 */
export function checkSource(file, text, production = new Set()) {
  const layer = layerOf(file);
  if (layer === null) return [];
  const findings = [];
  const tokens = tokenize(text);
  if (layer === 'outside')
    findings.push(
      `${file}:1: [layer] the file lies outside the layers of D3: src/ holds main.ts, worker.ts and one folder per layer`,
    );
  checkImports(file, layer, tokens, production, findings);
  if (file.startsWith('src/') && layer !== 'platform' && !TEST_FILE.test(file))
    checkGlobals(file, layer, tokens, findings);
  checkTests(file, tokens, findings);
  return findings;
}

const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'generated', '.features', '.cache']);

function sourceFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(path.join(root, dir)).sort()) {
      const rel = `${dir}/${name}`;
      if (statSync(path.join(root, rel)).isDirectory()) {
        if (!SKIPPED_FOLDERS.has(name)) walk(rel);
      } else if (CODE_FILE.test(name)) out.push(rel);
    }
  };
  for (const top of ['src', 'tests']) {
    try {
      if (statSync(path.join(root, top)).isDirectory()) walk(top);
    } catch {
      // The folder does not exist yet.
    }
  }
  return out;
}

/** The findings of every source file under src/ and tests/ of the web folder `root`. */
export function checkTree(root) {
  const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const production = new Set(Object.keys(manifest.dependencies ?? {}));
  const files = sourceFiles(root);
  const findings = files.flatMap((file) => checkSource(file, readFileSync(path.join(root, file), 'utf8'), production));
  return { files: files.length, findings };
}

function main(argv) {
  let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root' && argv[i + 1]) root = path.resolve(argv[++i]);
    else {
      console.error(
        `check-boundaries: unknown option ${argv[i]}\nusage: node scripts/check-boundaries.mjs [--root <the web folder>]`,
      );
      return 2;
    }
  }
  let result;
  try {
    result = checkTree(root);
  } catch (error) {
    console.error(`check-boundaries: ${error instanceof Error ? error.message : error}`);
    return 2;
  }
  for (const finding of result.findings) console.log(finding);
  if (result.findings.length > 0) {
    console.log(
      `check-boundaries: ${result.findings.length} finding${result.findings.length === 1 ? '' : 's'} in ${result.files} files`,
    );
    return 1;
  }
  console.log(`check-boundaries: ${result.files} files, no finding`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2));
