// LOOK-6: every element that the shared tests touch or read carries its test id. This test holds the
// sources of `src/ui/` to the vocabulary: every web test id of `openspec/STEPS.md` 10.2 is written there,
// and no id that only the apps have. It reads the sources as text; whether an element is on the screen at
// the right time is the scenarios' to say.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { label, SETTING_OPTIONS } from '../data/settings-format.ts';
import { choiceOptionTestId } from './look/context.ts';

const UI = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY = path.resolve(UI, '..', '..', '..');

interface ListedId {
  /** As listed: it may hold `<n>` or `<option>`. */
  readonly id: string;
  readonly pattern: RegExp;
  readonly web: boolean;
}

function listedIds(): ListedId[] {
  const json = execFileSync(process.execPath, [path.join(REPOSITORY, 'tools', 'spec', 'vocabulary.mjs'), '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const vocabulary = JSON.parse(json) as { testIds: { id: string; pattern: string; on: string[] }[] };
  return vocabulary.testIds.map((t) => ({ id: t.id, pattern: new RegExp(t.pattern), web: t.on.includes('web') }));
}

/** The sources of `src/ui/` that are no tests: [path from src/ui, text]. */
function uiSources(): [file: string, text: string][] {
  const out: [string, string][] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(path.join(UI, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
        out.push([rel, readFileSync(path.join(UI, rel), 'utf8')]);
      }
    }
  };
  walk('.');
  return out.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

interface Literal {
  /** The text between the quotes; of a template, with its `${...}` parts as written. */
  readonly text: string;
  readonly template: boolean;
  /** The source just before the literal, without white space at its end: what the literal is given to. */
  readonly before: string;
}

/** The string and template literals of a source, comments left out. */
function literalsOf(source: string): Literal[] {
  const out: Literal[] = [];
  let code = '';
  let i = 0;
  while (i < source.length) {
    const c = source[i] as string;
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
    } else if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
    } else if (c === "'" || c === '"' || c === '`') {
      let k = i + 1;
      let text = '';
      while (k < source.length && source[k] !== c) {
        if (source[k] === '\\') {
          text += source[k + 1] ?? '';
          k += 2;
        } else if (c === '`' && source[k] === '$' && source[k + 1] === '{') {
          // The code of a `${...}` part, to its closing brace.
          let depth = 0;
          do {
            if (source[k] === '{') depth++;
            if (source[k] === '}') depth--;
            text += source[k++];
          } while (k < source.length && depth > 0);
        } else text += source[k++];
      }
      out.push({ text, template: c === '`', before: code.trimEnd().slice(-40) });
      code += ' ';
      i = k + 1;
    } else {
      code += c;
      i++;
    }
  }
  return out;
}

/** What a literal may stand for as a test id: itself, or, for a template with `${...}` parts, the texts with
 *  each part replaced by a number and by a word. */
function readings(literal: Literal): string[] {
  if (!literal.template || !literal.text.includes('${')) return [literal.text];
  const part = /\$\{(?:[^{}]|\{[^{}]*\})*\}/g;
  return [literal.text.replace(part, '1'), literal.text.replace(part, 'option')];
}

/** True for a literal that is given as a test id: to `data-testid`, or to a property or an option whose
 *  name ends in `testId`. */
const givenAsTestId = (literal: Literal): boolean => /(?:data-testid|[tT]estId)\s*[=:]\s*\{?$/.test(literal.before);

const LISTED = listedIds();
const WEB = LISTED.filter((t) => t.web);
const APPS_ONLY = LISTED.filter((t) => !t.web);
const SOURCES = uiSources();
const LITERALS = SOURCES.flatMap(([file, text]) => literalsOf(text).map((literal) => ({ file, literal })));

test('the vocabulary lists the ids of the web and those of the apps alone', () => {
  assert.ok(WEB.length >= 100, `${WEB.length} web ids`);
  assert.ok(APPS_ONLY.length >= 10, `${APPS_ONLY.length} ids of the apps alone`);
  const web = new Set(WEB.map((t) => t.id));
  for (const id of ['map-screen', 'slowed-notice', 'choice-option-<option>', 'search-result-<n>-distance']) {
    assert.ok(web.has(id), id);
  }
  const apps = new Set(APPS_ONLY.map((t) => t.id));
  for (const id of ['location-notice-action', 'settings-offline-maps', 'region-<n>', 'clear-browsed-button']) {
    assert.ok(apps.has(id), id);
  }
});

test('the reader of literals leaves comments out and reads strings, templates and attributes', () => {
  // biome-ignore-start lint/suspicious/noTemplateCurlyInString: the text of a template, as the reader gives it
  const source = [
    "// a comment with 'quoted' and `ticked` words",
    '/* and "another" */',
    "const a = 'one'; const url = 'https://example.org/x'; // 'two'",
    'const b = <p data-testid="three" title={`four-${n + 1}-five`}>text</p>;',
    "f({ testId: 'six' }, `seven-${g({ a: 1 })}`, 'it\\'s');",
  ].join('\n');
  const found = literalsOf(source);
  const four = 'four-${n + 1}-five';
  const seven = 'seven-${g({ a: 1 })}';
  const plain = 'a-${b}';
  // biome-ignore-end lint/suspicious/noTemplateCurlyInString: the text of a template, as the reader gives it
  assert.deepEqual(
    found.map((l) => l.text),
    ['one', 'https://example.org/x', 'three', four, 'six', seven, "it's"],
  );
  assert.deepEqual(
    found.map((l) => givenAsTestId(l)),
    [false, false, true, false, true, false, false],
  );
  assert.deepEqual(readings(found[3] as Literal), ['four-1-five', 'four-option-five']);
  assert.deepEqual(readings(found[5] as Literal), ['seven-1', 'seven-option']);
  assert.deepEqual(readings(found[0] as Literal), ['one']);
  assert.deepEqual(readings({ text: plain, template: false, before: '' }), [plain]);
});

test('the sources of src/ui are read', () => {
  const files = SOURCES.map(([file]) => file);
  assert.ok(files.length >= 45, `${files.length} files`);
  for (const file of ['App.tsx', 'chrome/MapScreen.tsx', 'look/controls.tsx', 'pages/SettingsPage.tsx']) {
    assert.ok(files.includes(file), file);
  }
  assert.ok(!files.some((file) => file.includes('.test.')));
});

test('every web test id of the vocabulary is written in the sources of src/ui (LOOK-6)', () => {
  const written = LITERALS.flatMap(({ literal }) => readings(literal));
  const missing = WEB.filter((t) => !written.some((text) => t.pattern.test(text))).map((t) => t.id);
  assert.deepEqual(missing, []);
});

test('no id that only the apps have is written in the sources of src/ui (SITE-2)', () => {
  const found: string[] = [];
  for (const { file, literal } of LITERALS) {
    for (const text of readings(literal)) {
      const app = APPS_ONLY.find((t) => t.pattern.test(text));
      if (app) found.push(`${file}: ${text} (${app.id})`);
    }
  }
  assert.deepEqual(found, []);
});

test("an id of the website's own follows the rules of 10.1 and is no id of the apps", () => {
  const own: string[] = [];
  for (const { file, literal } of LITERALS) {
    if (!givenAsTestId(literal)) continue;
    const texts = readings(literal);
    if (texts.some((text) => LISTED.some((t) => t.pattern.test(text)))) continue;
    for (const text of texts) {
      own.push(text);
      assert.match(text, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${file}: the id ${text} is not in kebab case`);
    }
  }
  // The dialog of the licence notices has no id in the vocabulary (D8 decision 9).
  assert.deepEqual([...new Set(own)].sort(), ['licences-dialog', 'licences-dialog-cancel']);
});

test('the test id of every option of every choice is one of the vocabulary', () => {
  const pattern = WEB.find((t) => t.id === 'choice-option-<option>')?.pattern;
  assert.ok(pattern);
  for (const key of ['coordinates', 'startAt', 'shadeResolution', 'reuseSearches'] as const) {
    const ids = SETTING_OPTIONS[key].map((option) => choiceOptionTestId(label(key, option)));
    for (const id of ids) assert.match(id, pattern, `${key}: ${id}`);
    assert.equal(new Set(ids).size, ids.length, `${key}: each option has its own id`);
  }
  assert.equal(choiceOptionTestId(label('coordinates', 'dms')), 'choice-option-degrees-minutes-seconds');
});
