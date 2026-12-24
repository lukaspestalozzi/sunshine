// The tests of notices.mjs: what the app shows, and everything that --check must find.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { notices, OUTPUT } from './notices.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'notices.mjs');
const made = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

const font = 'font bytes';
const sha = (text) => createHash('sha256').update(text).digest('hex');
const works = () => [
  { name: 'lib', version: '1', licence: 'BSD-3-Clause', address: 'https://example.org/lib', vendor: 'lib', texts: ['Vendor/lib/COPYING', 'Vendor/lib/PATENTS'] },
  { name: 'Font', version: '2', licence: 'OFL-1.1', address: 'https://example.org/font', texts: ['licences/font.txt'], files: { 'App/Resources/Fonts/Font.ttf': sha(font) } },
];

/** A repository with two works; `change` gets { works, files } before they are written. */
function repository(change = () => {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'notices-'));
  made.push(root);
  const content = {
    works: works(),
    files: { 'Vendor/lib/COPYING': 'Copyright lib\r\nline\n', 'Vendor/lib/PATENTS': 'Patents\n', 'licences/font.txt': 'Copyright font\n', 'App/Resources/Fonts/Font.ttf': font },
  };
  change(content);
  for (const [file, text] of Object.entries({ ...content.files, 'licences/manifest.json': JSON.stringify({ works: content.works }) })) {
    if (text === null) continue;
    mkdirSync(path.dirname(path.join(root, 'ios', file)), { recursive: true });
    writeFileSync(path.join(root, 'ios', file), text);
  }
  return root;
}
const command = (root, ...args) => spawnSync('node', [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });

test('the repository\'s notices are written and current', () => {
  const { text, findings } = notices(DEFAULT_ROOT);
  assert.deepEqual(findings, []);
  assert.equal(readFileSync(path.join(DEFAULT_ROOT, 'ios', OUTPUT), 'utf8'), text);
  const lib = JSON.parse(text).works.find((w) => w.name === 'libwebp');
  assert.match(lib.text, /Redistribution and use in source and binary forms/);
  assert.match(lib.text, /Additional IP Rights Grant \(Patents\)/);
});

test('writes each work with its texts in the manifest\'s order', () => {
  const root = repository();
  assert.equal(command(root).status, 0);
  assert.deepEqual(JSON.parse(readFileSync(path.join(root, 'ios', OUTPUT), 'utf8')), {
    works: [
      { name: 'lib', version: '1', licence: 'BSD-3-Clause', address: 'https://example.org/lib', text: 'Copyright lib\nline\n\nPatents' },
      { name: 'Font', version: '2', licence: 'OFL-1.1', address: 'https://example.org/font', text: 'Copyright font' },
    ],
  });
});

test('--check writes nothing and fails while the file is missing or stale', () => {
  const root = repository();
  const missing = command(root, '--check');
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /licences\.json: not what the manifest gives/);
  assert.equal(command(root, '--check').status, 1);
  assert.equal(command(root).status, 0);
  assert.equal(command(root, '--check').status, 0);
  writeFileSync(path.join(root, 'ios/licences/font.txt'), 'Copyright another\n');
  assert.equal(command(root, '--check').status, 1);
});

const broken = [
  ['a vendored folder without a work', ({ files }) => (files['Vendor/other/a.c'] = 'x'), /^ios\/Vendor\/other: the manifest names no work/],
  ['a work whose vendored folder is gone', ({ works: w }) => (w[1].vendor = 'gone'), /^ios\/Vendor\/gone: missing/],
  ['a missing licence text', ({ files }) => (files['licences/font.txt'] = null), /^ios\/licences\/font\.txt: the licence text of Font is missing/],
  ['an empty licence text', ({ files }) => (files['licences/font.txt'] = ' \n'), /^ios\/licences\/font\.txt: the licence text of Font is missing/],
  ['a work without a text', ({ works: w }) => (w[0].texts = []), /lib: no licence text/],
  ['a work without a version', ({ works: w }) => delete w[0].version, /lib: no version/],
  ['a font that the manifest lacks', ({ files }) => (files['App/Resources/Fonts/Other.ttf'] = 'x'), /^ios\/App\/Resources\/Fonts\/Other\.ttf: the manifest does not name it/],
  ['a changed font', ({ files }) => (files['App/Resources/Fonts/Font.ttf'] = 'other'), /^ios\/App\/Resources\/Fonts\/Font\.ttf: its SHA-256 is/],
  ['a missing font', ({ files }) => (files['App/Resources/Fonts/Font.ttf'] = null), /^ios\/App\/Resources\/Fonts\/Font\.ttf: missing/],
  ['a text that no work has', ({ files }) => (files['licences/old.txt'] = 'x'), /^ios\/licences\/old\.txt: the manifest does not name it/],
  ['a package from outside', ({ files }) => (files['Apple/Package.resolved'] = '{"pins":[{"identity":"swift-nio"}],"version":3}'), /^ios\/Apple\/Package\.resolved: names the package swift-nio/],
];
for (const [name, change, finding] of broken) {
  test(`finds ${name}`, () => {
    const root = repository(change);
    const { findings } = notices(root);
    assert.equal(findings.length, 1, findings.join('\n'));
    assert.match(findings[0], finding);
    assert.equal(command(root).status, 1);
  });
}

test('a build\'s folders and an empty Package.resolved are no finding', () => {
  const root = repository(({ files }) => {
    files['.build/x/Package.resolved'] = 'no JSON';
    files['build/Package.resolved'] = 'no JSON';
    files['Package.resolved'] = '{"pins":[],"version":3}';
  });
  assert.deepEqual(notices(root).findings, []);
});

test('a manifest that cannot be read is a finding', () => {
  const root = repository();
  writeFileSync(path.join(root, 'ios/licences/manifest.json'), '{');
  assert.match(notices(root).findings.join(), /manifest\.json: cannot be read/);
  assert.equal(command(root, '--check').status, 1);
});
