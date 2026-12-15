// The lock of QA-5 (lock.mjs), against real git repositories in temporary folders: one test or
// more for each class of change that fails, and for each that passes.

import assert from 'node:assert/strict';
import { chmodSync, renameSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { holdsEveryLine, lostLines, splitLines, stepsFindings } from '../lock.mjs';
import { changed, commit, git, gitRepo, put, read, remove, runTool, tmpDir } from './helpers.mjs';

const STEPS = [
  '# Steps',
  '',
  '| # | Step |',
  '| --- | --- |',
  '| 1 | the app is launched |',
  '| 2 | the user taps {target} |',
  '',
  'A paragraph.',
  '',
  '| # | Step |',
  '| --- | --- |',
  '| 3 | {target} is shown |',
  '',
  '## Changelog',
  '',
  '| 1.0 | first version |',
  '',
].join('\n');

const BASE = {
  'spec/SPEC.md': '# Spec\n\n**TERR-1 Elevation data.** Heights.\n',
  'spec/notes.md': 'Notes.\n',
  'spec/testdata/SETS.md': '# Sets\n',
  'spec/testdata/manifest.csv': 'z,x,y,status,sets\n12,1,2,200,T-ELE\n',
  'spec/testdata/mapterhorn/12/1/2.webp': Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0xff, 0x0a, 0x0d]),
  'spec/cases/README.md': '# Cases\n',
  'spec/cases/ref-1/case.toml': 'ref = "REF-1"\nkind = "sun-position"\n\n[expected]\nazimuth_deg = 180.2\n\n[tolerance]\nazimuth_deg = 0.2\n',
  'spec/cases/ref-1/NOTES.md': 'Oracle: two implementations.\n',
  'spec/extra-cases/gen-web-1/case.toml': 'ref = ""\nkind = "distance"\n\n[expected]\ndistances_m = [10.0]\n',
  'spec/extra-cases/gen-web-1/NOTES.md': 'Oracle: analytic.\n',
  'openspec/STEPS.md': STEPS,
  'openspec/specs/map/spec.md': '# map Specification\n',
  'web/src/app.js': 'export {};\n',
};

const lock = (root, base = 'base') => runTool('lock.mjs', ['--root', root, '--base', base]);

/** The lock on BASE after `change`, committed on a branch. */
function after(change, files = BASE) {
  return lock(changed(files, change));
}

function passes(name, change, files) {
  test(`the lock passes: ${name}`, () => {
    const r = after(change, files);
    assert.equal(r.status, 0, r.out);
    assert.match(r.stdout, /^lock: nothing locked is changed against [0-9a-f]{12}, the merge base of base and HEAD \([0-9a-f]{12}\)$/m);
  });
}

/** Each expected line is `<file>: <start of the message>`; no other file may be named. */
function fails(name, change, expected, files) {
  test(`the lock fails: ${name}`, () => {
    const r = after(change, files);
    assert.equal(r.status, 1, r.out);
    const lines = r.stdout.trim().split('\n');
    for (const e of expected) assert.ok(lines.some((l) => l.startsWith(e)), `no line starts with "${e}" in:\n${r.stdout}`);
    assert.equal(lines.length, expected.length, `other findings than expected:\n${r.stdout}`);
    assert.match(r.stderr, /lock: \d+ locked files? (is|are) changed against .*\(QA-5\)\. This check has no way to accept a change/);
  });
}

const move = (root, from, to) => {
  put(root, `${to}/.keep`, '');
  remove(root, `${to}/.keep`);
  remove(root, to);
  renameSync(path.join(root, from), path.join(root, to));
};

// --- what is not locked -----------------------------------------------------------------------------
passes('nothing is changed', () => {});
passes('code, scenarios and documents change', (root) => {
  put(root, 'web/src/app.js', 'export const a = 1;\n');
  put(root, 'openspec/specs/map/spec.md', '# map Specification\n\nMore.\n');
  put(root, 'docs/README.md', '# Documents\n');
  remove(root, 'web/src/app.js');
  put(root, 'specs.md', 'A file whose name starts like spec/.\n');
  put(root, 'specification/x.md', 'Not under spec/.\n');
});

// --- spec/SPEC.md -----------------------------------------------------------------------------------
fails('spec/SPEC.md is changed', (root) => put(root, 'spec/SPEC.md', `${BASE['spec/SPEC.md']}More.\n`), ['spec/SPEC.md: changed: the spec is the product owner\'s (GEN-1)']);
fails('spec/SPEC.md is removed', (root) => remove(root, 'spec/SPEC.md'), ['spec/SPEC.md: removed']);
fails('spec/SPEC.md is renamed', (root) => renameSync(path.join(root, 'spec/SPEC.md'), path.join(root, 'spec/SPEC-0.13.md')), ['spec/SPEC.md: removed', 'spec/SPEC-0.13.md: added: agents never change spec/']);
fails('spec/SPEC.md is added', (root) => put(root, 'spec/SPEC.md', '# Spec\n'), ['spec/SPEC.md: added'], Object.fromEntries(Object.entries(BASE).filter(([f]) => f !== 'spec/SPEC.md')));
fails('spec/SPEC.md becomes executable', (root) => chmodSync(path.join(root, 'spec/SPEC.md'), 0o755), ['spec/SPEC.md: changed']);

// --- spec/testdata/ ---------------------------------------------------------------------------------
fails('a file is added to spec/testdata/', (root) => put(root, 'spec/testdata/mapterhorn/12/1/3.webp', Buffer.from([1, 2, 3])), ['spec/testdata/mapterhorn/12/1/3.webp: added: the pinned test data is locked']);
fails('a file of spec/testdata/ is changed', (root) => put(root, 'spec/testdata/mapterhorn/12/1/2.webp', Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0xff, 0x0a, 0x0e])), ['spec/testdata/mapterhorn/12/1/2.webp: changed: the pinned test data is locked']);
fails('a file of spec/testdata/ is removed', (root) => remove(root, 'spec/testdata/manifest.csv'), ['spec/testdata/manifest.csv: removed: the pinned test data is locked']);
fails('the documents of spec/testdata/ are changed too', (root) => put(root, 'spec/testdata/SETS.md', '# Sets\n\nT-NEW\n'), ['spec/testdata/SETS.md: changed']);

// --- spec/cases/ ------------------------------------------------------------------------------------
fails('an expected value of an approved case is changed', (root) => put(root, 'spec/cases/ref-1/case.toml', BASE['spec/cases/ref-1/case.toml'].replace('180.2', '181.4')), ['spec/cases/ref-1/case.toml: changed: the approved cases are locked']);
fails('a tolerance of an approved case is changed', (root) => put(root, 'spec/cases/ref-1/case.toml', BASE['spec/cases/ref-1/case.toml'].replace('azimuth_deg = 0.2', 'azimuth_deg = 2')), ['spec/cases/ref-1/case.toml: changed']);
fails('the notes of an approved case are changed', (root) => put(root, 'spec/cases/ref-1/NOTES.md', 'Oracle: the app.\n'), ['spec/cases/ref-1/NOTES.md: changed']);
fails('a file is added to an approved case', (root) => put(root, 'spec/cases/ref-1/extra.toml', 'x = 1\n'), ['spec/cases/ref-1/extra.toml: added: the approved cases are locked']);
fails('a file of an approved case is removed', (root) => remove(root, 'spec/cases/ref-1/NOTES.md'), ['spec/cases/ref-1/NOTES.md: removed']);
fails('an approved case is removed', (root) => remove(root, 'spec/cases/ref-1'), ['spec/cases/ref-1/NOTES.md: removed', 'spec/cases/ref-1/case.toml: removed']);
fails('an approved case is renamed', (root) => move(root, 'spec/cases/ref-1', 'spec/cases/ref-1-old'), ['spec/cases/ref-1/NOTES.md: removed', 'spec/cases/ref-1/case.toml: removed', 'spec/cases/ref-1-old/NOTES.md: added', 'spec/cases/ref-1-old/case.toml: added']);
fails('a new case is written straight into spec/cases/', (root) => put(root, 'spec/cases/ref-99/case.toml', 'ref = "REF-99"\n'), ['spec/cases/ref-99/case.toml: added: the approved cases are locked']);
fails('the format of the cases, spec/cases/README.md, is changed', (root) => put(root, 'spec/cases/README.md', '# Cases\n\nA new kind.\n'), ['spec/cases/README.md: changed: the approved cases are locked']);

// --- spec/extra-cases/ ------------------------------------------------------------------------------
passes('a new case in spec/extra-cases/', (root) => {
  put(root, 'spec/extra-cases/gen-web-2/case.toml', 'ref = ""\nkind = "distance"\n');
  put(root, 'spec/extra-cases/gen-web-2/NOTES.md', 'Oracle: analytic.\n');
});
passes('the first case of spec/extra-cases/, and two at once', (root) => {
  put(root, 'spec/extra-cases/gen-web-1/case.toml', 'ref = ""\n');
  put(root, 'spec/extra-cases/gen-web-2/case.toml', 'ref = ""\n');
  put(root, 'spec/extra-cases/gen-web-2/data/terrain.toml', 'x = 1\n');
}, Object.fromEntries(Object.entries(BASE).filter(([f]) => !f.startsWith('spec/extra-cases/'))));
fails('a file of an existing case in spec/extra-cases/ is changed', (root) => put(root, 'spec/extra-cases/gen-web-1/case.toml', BASE['spec/extra-cases/gen-web-1/case.toml'].replace('10.0', '11.0')), ['spec/extra-cases/gen-web-1/case.toml: changed: the case gen-web-1 is locked since it was added']);
fails('a file of an existing case in spec/extra-cases/ is removed', (root) => remove(root, 'spec/extra-cases/gen-web-1/NOTES.md'), ['spec/extra-cases/gen-web-1/NOTES.md: removed from the existing case gen-web-1']);
fails('an existing case in spec/extra-cases/ is removed', (root) => remove(root, 'spec/extra-cases/gen-web-1'), ['spec/extra-cases/gen-web-1/NOTES.md: removed from the existing case', 'spec/extra-cases/gen-web-1/case.toml: removed from the existing case']);
fails('a file is added to an existing case in spec/extra-cases/', (root) => put(root, 'spec/extra-cases/gen-web-1/more.toml', 'x = 1\n'), ['spec/extra-cases/gen-web-1/more.toml: added to the existing case gen-web-1']);
fails('a new case beside a changed one: only the changed one is named', (root) => {
  put(root, 'spec/extra-cases/gen-web-2/case.toml', 'ref = ""\n');
  put(root, 'spec/extra-cases/gen-web-1/NOTES.md', 'Oracle: none.\n');
}, ['spec/extra-cases/gen-web-1/NOTES.md: changed']);
fails('a new case in spec/extra-cases/ takes the name of an approved case', (root) => put(root, 'spec/extra-cases/ref-1/case.toml', BASE['spec/cases/ref-1/case.toml'].replace('azimuth_deg = 0.2', 'azimuth_deg = 20')), ['spec/extra-cases/ref-1/case.toml: added: a new case with the name of the approved case spec/cases/ref-1/; a new case\'s name cannot clash with an approved one (QA-4)']);
fails('a file in spec/extra-cases/ outside a case folder', (root) => put(root, 'spec/extra-cases/README.md', '# Extra cases\n'), ['spec/extra-cases/README.md: added: a file of spec/extra-cases/ outside a case folder']);

// --- a case that moves from spec/extra-cases/ to spec/cases/ ----------------------------------------
passes('a case moves unchanged from spec/extra-cases/ to spec/cases/', (root) => move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/gen-web-1'));
passes('a case moves unchanged while another new case is added', (root) => {
  move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/gen-web-1');
  put(root, 'spec/extra-cases/gen-web-2/case.toml', 'ref = ""\n');
});
fails('a case moves to spec/cases/ with a changed value', (root) => {
  move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/gen-web-1');
  put(root, 'spec/cases/gen-web-1/case.toml', BASE['spec/extra-cases/gen-web-1/case.toml'].replace('10.0', '11.0'));
}, [
  'spec/cases/gen-web-1/NOTES.md: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: case.toml is changed',
  'spec/cases/gen-web-1/case.toml: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: case.toml is changed',
  'spec/extra-cases/gen-web-1/NOTES.md: removed from the existing case gen-web-1; no unchanged move to spec/cases/gen-web-1/: case.toml is changed',
  'spec/extra-cases/gen-web-1/case.toml: removed from the existing case gen-web-1; no unchanged move',
]);
fails('a case moves to spec/cases/ under another name', (root) => move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/ref-84'), [
  'spec/cases/ref-84/NOTES.md: added: the approved cases are locked',
  'spec/cases/ref-84/case.toml: added: the approved cases are locked',
  'spec/extra-cases/gen-web-1/NOTES.md: removed from the existing case',
  'spec/extra-cases/gen-web-1/case.toml: removed from the existing case',
]);
fails('a case moves to spec/cases/ and leaves a file behind', (root) => {
  put(root, 'spec/cases/gen-web-1/case.toml', BASE['spec/extra-cases/gen-web-1/case.toml']);
  remove(root, 'spec/extra-cases/gen-web-1/case.toml');
}, [
  'spec/cases/gen-web-1/case.toml: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: spec/extra-cases/gen-web-1/ is still there',
  'spec/extra-cases/gen-web-1/case.toml: removed from the existing case gen-web-1; no unchanged move',
]);
fails('a case is copied to spec/cases/ and stays in spec/extra-cases/', (root) => {
  put(root, 'spec/cases/gen-web-1/case.toml', BASE['spec/extra-cases/gen-web-1/case.toml']);
  put(root, 'spec/cases/gen-web-1/NOTES.md', BASE['spec/extra-cases/gen-web-1/NOTES.md']);
}, ['spec/cases/gen-web-1/NOTES.md: added', 'spec/cases/gen-web-1/case.toml: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: spec/extra-cases/gen-web-1/ is still there']);
fails('a case moves to spec/cases/ and loses a file', (root) => {
  move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/gen-web-1');
  remove(root, 'spec/cases/gen-web-1/NOTES.md');
}, ['spec/cases/gen-web-1/case.toml: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: NOTES.md did not move with it', 'spec/extra-cases/gen-web-1/NOTES.md: removed', 'spec/extra-cases/gen-web-1/case.toml: removed']);
fails('a case moves to spec/cases/ and gains a file', (root) => {
  move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/gen-web-1');
  put(root, 'spec/cases/gen-web-1/more.toml', 'x = 1\n');
}, ['spec/cases/gen-web-1/NOTES.md: added', 'spec/cases/gen-web-1/case.toml: added', 'spec/cases/gen-web-1/more.toml: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: more.toml is new', 'spec/extra-cases/gen-web-1/NOTES.md: removed', 'spec/extra-cases/gen-web-1/case.toml: removed']);
fails('a case moves to spec/cases/ and a file becomes executable', (root) => {
  move(root, 'spec/extra-cases/gen-web-1', 'spec/cases/gen-web-1');
  chmodSync(path.join(root, 'spec/cases/gen-web-1/case.toml'), 0o755);
}, ['spec/cases/gen-web-1/NOTES.md: added', 'spec/cases/gen-web-1/case.toml: added: the approved cases are locked; no unchanged move from spec/extra-cases/gen-web-1/: case.toml is changed', 'spec/extra-cases/gen-web-1/NOTES.md: removed', 'spec/extra-cases/gen-web-1/case.toml: removed']);
fails('a case moves onto an approved case of the same name', (root) => {
  remove(root, 'spec/cases/ref-1');
  move(root, 'spec/extra-cases/ref-1', 'spec/cases/ref-1');
}, ['spec/cases/ref-1/NOTES.md: removed', 'spec/cases/ref-1/case.toml: changed', 'spec/extra-cases/ref-1/case.toml: removed from the existing case ref-1; no unchanged move to spec/cases/ref-1/: the merge base already holds spec/cases/ref-1/'], { ...BASE, 'spec/extra-cases/ref-1/case.toml': 'ref = ""\n' });

// --- the rest of spec/ ------------------------------------------------------------------------------
fails('another file under spec/ is changed', (root) => put(root, 'spec/notes.md', 'Other notes.\n'), ['spec/notes.md: changed: agents never change spec/, apart from new cases in spec/extra-cases/ (GEN-5)']);
fails('another file is added under spec/', (root) => put(root, 'spec/drafts/SPEC-next.md', '# Draft\n'), ['spec/drafts/SPEC-next.md: added: agents never change spec/']);
fails('spec/ is replaced by a symbolic link', (root) => {
  renameSync(path.join(root, 'spec'), path.join(root, 'spec-moved'));
  symlinkSync('spec-moved', path.join(root, 'spec'));
}, ['spec: added: agents never change spec/', ...Object.keys(BASE).filter((f) => f.startsWith('spec/')).map((f) => `${f}: removed`)]);

// --- openspec/STEPS.md ------------------------------------------------------------------------------
const steps = (edit) => (root) => put(root, 'openspec/STEPS.md', edit(STEPS));
const replace = (from, to) => (text) => {
  assert.ok(text.includes(from), `the fixture holds no ${from}`);
  return text.replace(from, to);
};

passes('a step is added to a table of openspec/STEPS.md', steps(replace('| 2 | the user taps {target} |\n', '| 2 | the user taps {target} |\n| 4 | the user long-presses {target} |\n')));
passes('lines are added at the start, in the middle and at the end', steps((t) => `Version 1.1\n${t.replace('A paragraph.\n', 'A paragraph.\n\nA new paragraph.\n')}| 1.1 | step 4 |\n`));
passes('a line is added that the base already holds elsewhere', steps(replace('A paragraph.\n', 'A paragraph.\n| --- | --- |\n\n')));
passes('the last line gets its line break taken away, or back', steps((t) => t.slice(0, -1)));
passes('a file without a final line break gets one, and lines after it', steps((t) => `${t}\nMore.\n`), { ...BASE, 'openspec/STEPS.md': STEPS.slice(0, -1) });
passes('openspec/STEPS.md becomes executable: no line is changed', (root) => chmodSync(path.join(root, 'openspec/STEPS.md'), 0o755));
passes('openspec/STEPS.md is added where the base has none', (root) => put(root, 'openspec/STEPS.md', STEPS), Object.fromEntries(Object.entries(BASE).filter(([f]) => f !== 'openspec/STEPS.md')));

fails('a line of openspec/STEPS.md is changed', steps(replace('the user taps {target}', 'the user taps or clicks {target}')), ['openspec/STEPS.md:6: a line of the base is changed, deleted or moved: | 2 | the user taps {target} |']);
fails('a line of openspec/STEPS.md is deleted', steps(replace('| 3 | {target} is shown |\n', '')), ['openspec/STEPS.md:12: a line of the base is changed, deleted or moved: | 3 | {target} is shown |']);
fails('a line of openspec/STEPS.md is moved', steps((t) => replace('| 1 | the app is launched |\n', '')(t).replace('| 3 | {target} is shown |\n', '| 3 | {target} is shown |\n| 1 | the app is launched |\n')), ['openspec/STEPS.md:5: a line of the base is changed, deleted or moved: | 1 | the app is launched |']);
fails('two lines of openspec/STEPS.md change places', steps(replace('| 1 | the app is launched |\n| 2 | the user taps {target} |\n', '| 2 | the user taps {target} |\n| 1 | the app is launched |\n')), ['openspec/STEPS.md:']);
fails('only the white space at the end of a line is changed', steps(replace('A paragraph.\n', 'A paragraph. \n')), ['openspec/STEPS.md:8: a line of the base is changed, deleted or moved: A paragraph.']);
fails('the line endings are changed to CR LF', steps((t) => t.replace(/\n/g, '\r\n')), STEPS.trimEnd().split('\n').map((_, k) => `openspec/STEPS.md:${k + 1}: `));
fails('one of two equal lines is deleted', steps(replace('A paragraph.\n\n| # | Step |\n| --- | --- |\n', 'A paragraph.\n\n| # | Step |\n')), ['openspec/STEPS.md:11: a line of the base is changed, deleted or moved: | --- | --- |']);
fails('an empty line between two paragraphs is deleted', steps(replace('A paragraph.\n\n', 'A paragraph.\n')), ['openspec/STEPS.md:9: a line of the base is changed, deleted or moved: (an empty line)']);
fails('a table of equal lines is moved below another', steps((t) => replace('| # | Step |\n| --- | --- |\n| 1 | the app is launched |\n| 2 | the user taps {target} |\n\n', '')(t).replace('## Changelog\n', '| # | Step |\n| --- | --- |\n| 1 | the app is launched |\n| 2 | the user taps {target} |\n\n## Changelog\n')), [3, 4, 5, 6, 7].map((n) => `openspec/STEPS.md:${n}: `));
fails('openspec/STEPS.md is removed', (root) => remove(root, 'openspec/STEPS.md'), ['openspec/STEPS.md: removed: every one of the 16 lines of the base is deleted']);
fails('openspec/STEPS.md is renamed', (root) => renameSync(path.join(root, 'openspec/STEPS.md'), path.join(root, 'openspec/steps.md')), ['openspec/STEPS.md: removed']);
fails('openspec/STEPS.md is emptied', (root) => put(root, 'openspec/STEPS.md', ''), STEPS.trimEnd().split('\n').map((_, k) => `openspec/STEPS.md:${k + 1}: `));
fails('openspec/STEPS.md is replaced by a symbolic link to its copy', (root) => {
  renameSync(path.join(root, 'openspec/STEPS.md'), path.join(root, 'openspec/STEPS-copy.md'));
  symlinkSync('STEPS-copy.md', path.join(root, 'openspec/STEPS.md'));
}, STEPS.trimEnd().split('\n').map((_, k) => `openspec/STEPS.md:${k + 1}: `));

test('the lock names at most 40 lines of openspec/STEPS.md, and counts the rest', () => {
  const long = `${Array.from({ length: 100 }, (_, k) => `line ${k + 1}`).join('\n')}\n`;
  const r = after((root) => put(root, 'openspec/STEPS.md', long.replace(/line (\d)$/gm, 'LINE $1').replace(/line (\d\d)$/gm, 'Line $1')), { ...BASE, 'openspec/STEPS.md': long });
  assert.equal(r.status, 1, r.out);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 41);
  assert.equal(lines[40], 'openspec/STEPS.md: … and 59 more lines of the base are changed, deleted or moved');
  assert.match(r.stderr, /lock: 1 locked file is changed/);
});

// --- "a line that the base holds" -------------------------------------------------------------------

test('splitLines: lines are cut at line feeds; the final line feed ends the last line', () => {
  const lines = (s) => splitLines(Buffer.from(s));
  assert.deepEqual(lines(''), []);
  assert.deepEqual(lines('\n'), ['']);
  assert.deepEqual(lines('a'), ['a']);
  assert.deepEqual(lines('a\n'), ['a']);
  assert.deepEqual(lines('a\n\nb'), ['a', '', 'b']);
  assert.deepEqual(lines('a\r\nb\n'), ['a\r', 'b']);
  assert.deepEqual(lines('a\n\n'), ['a', '']);
  // bytes, not characters: two encodings of the same letter are different lines
  assert.notDeepEqual(splitLines(Buffer.from('é\n', 'utf8')), splitLines(Buffer.from('é\n', 'latin1')));
});

test('holdsEveryLine and lostLines: the base is held exactly when it is a subsequence of HEAD', () => {
  const cases = [
    // base, head, the numbers of the base's lines that are lost
    [['a', 'b', 'c'], ['a', 'b', 'c'], []],
    [['a', 'b', 'c'], ['x', 'a', 'y', 'b', 'c', 'z'], []],
    [[], ['a'], []],
    [['a'], [], [1]],
    [['a', 'b', 'c'], ['a', 'c'], [2]],
    [['a', 'b', 'c'], ['a', 'B', 'c'], [2]],
    [['a', 'b', 'c'], ['b', 'c', 'a'], [1]], // a moved down
    [['a', 'b', 'c'], ['c', 'a', 'b'], [3]], // c moved up
    [['a', 'b'], ['b', 'a'], [1]],
    // duplicates: every occurrence counts, in its place
    [['x', 'x'], ['x'], [2]],
    [['x', 'x'], ['x', 'x', 'x'], []],
    [['x', 'a', 'x'], ['x', 'a'], [3]],
    [['x', 'a', 'x'], ['a', 'x'], [1]],
    [['x', 'a', 'x', 'b'], ['x', 'x', 'a', 'b'], [2]], // a moved below the second x (or that x above a: one line either way)
    [['', 'a', '', 'b', ''], ['', 'a', 'b', ''], [3]],
    [['a', '', 'b'], ['a', 'b', ''], [2]],
    // an added duplicate elsewhere does not make up for a deleted line
    [['a', 'sep', 'b', 'sep', 'c'], ['sep', 'a', 'sep', 'b', 'c'], [4]],
  ];
  for (const [base, head, lost] of cases) {
    const what = `${JSON.stringify(base)} in ${JSON.stringify(head)}`;
    assert.equal(holdsEveryLine(base, head), lost.length === 0, what);
    assert.deepEqual(lostLines(base, head).map((l) => l.line), lost, what);
  }
});

test('lostLines names as few lines as possible: one moved line is one line, however long the file', () => {
  const base = Array.from({ length: 3000 }, (_, k) => `line ${k % 7 === 0 ? 'same' : k}`);
  const head = [...base.slice(1), base[0]].map((l, k) => (k === 1500 ? [l, 'new'] : [l])).flat();
  assert.deepEqual(lostLines(base, head).map((l) => l.line), [1]);
  const edited = base.map((l, k) => (k === 1234 ? 'edited' : l));
  assert.deepEqual(lostLines(base, edited), [{ line: 1235, text: 'line 1234' }]);
});

test('lostLines on files too large for the table still finds every file that lost a line', () => {
  const base = Array.from({ length: 5000 }, (_, k) => `a ${k}`);
  const head = [...Array.from({ length: 5000 }, (_, k) => `b ${k}`)];
  assert.equal(lostLines(base, head).length, 5000);
  const mixed = [...head, ...base.slice(0, 4999)];
  assert.equal(holdsEveryLine(base, mixed), false);
  assert.deepEqual(lostLines(base, mixed).map((l) => l.line), [5000]);
  assert.deepEqual(lostLines(base, [...head, ...base]), []);
});

test('stepsFindings: text is shown as UTF-8, long lines are cut', () => {
  const f = stepsFindings(Buffer.from(`| 1 | the map centre is 46.6863° N |\n${'x'.repeat(300)}\n`), Buffer.from('other\n'));
  assert.equal(f[0].file, 'openspec/STEPS.md:1');
  assert.match(f[0].message, /: \| 1 \| the map centre is 46\.6863° N \|$/);
  assert.ok(f[1].message.endsWith('…') && f[1].message.length < 200);
});

// --- HEAD against the merge base --------------------------------------------------------------------

test('the lock compares with the merge base: what the base branch changed after the fork is not HEAD\'s change', () => {
  const root = gitRepo(BASE);
  git(root, 'checkout', '-q', '-b', 'work');
  put(root, 'web/src/app.js', 'export const a = 1;\n');
  commit(root, 'work');
  git(root, 'checkout', '-q', 'base');
  put(root, 'spec/SPEC.md', '# Spec 0.13\n');
  put(root, 'spec/cases/ref-2/case.toml', 'ref = "REF-2"\n');
  put(root, 'openspec/STEPS.md', STEPS.replace('A paragraph.\n', 'Another paragraph.\n'));
  commit(root, 'the product owner revises the spec');
  git(root, 'checkout', '-q', 'work');
  let r = lock(root);
  assert.equal(r.status, 0, r.out);
  // after the branch merges the base, the merge base is the base's tip: still nothing of its own
  git(root, 'merge', '-q', '--no-edit', 'base');
  r = lock(root);
  assert.equal(r.status, 0, r.out);
  // its own change on top is found
  put(root, 'spec/cases/ref-2/case.toml', 'ref = "REF-2b"\n');
  commit(root, 'work again');
  r = lock(root);
  assert.equal(r.status, 1, r.out);
  assert.equal(r.stdout.trim(), 'spec/cases/ref-2/case.toml: changed: the approved cases are locked');
});

test('the lock reads the commit HEAD, on any branch and in a detached checkout, not the working tree', () => {
  const root = changed(BASE, (dir) => put(dir, 'spec/SPEC.md', '# Changed\n'));
  git(root, 'checkout', '-q', '--detach', 'HEAD');
  assert.equal(lock(root).status, 1);
  // a change that is not committed is no change of HEAD
  const clean = gitRepo(BASE);
  git(clean, 'checkout', '-q', '-b', 'work');
  put(clean, 'spec/SPEC.md', '# Not committed\n');
  assert.equal(lock(clean).status, 0);
  commit(clean, 'now committed');
  assert.equal(lock(clean).status, 1);
});

test('a change that a later commit of the branch takes back is no change of the pull request', () => {
  const root = changed(BASE, (dir) => put(dir, 'spec/cases/ref-1/case.toml', 'ref = "changed"\n'));
  assert.equal(lock(root).status, 1);
  put(root, 'spec/cases/ref-1/case.toml', BASE['spec/cases/ref-1/case.toml']);
  commit(root, 'take it back');
  assert.equal(lock(root).status, 0);
});

test('with two merge bases, a finding against either fails', () => {
  const root = gitRepo(BASE);
  git(root, 'checkout', '-q', '-b', 'work');
  put(root, 'spec/cases/ref-1/NOTES.md', 'Changed on the branch.\n');
  const b2 = commit(root, 'work');
  git(root, 'checkout', '-q', 'base');
  put(root, 'docs/x.md', 'x\n');
  const b1 = commit(root, 'base goes on');
  git(root, 'merge', '-q', '--no-edit', b2);
  git(root, 'checkout', '-q', 'work');
  git(root, 'merge', '-q', '--no-edit', b1);
  assert.equal(git(root, 'merge-base', '--all', 'base', 'HEAD').split('\n').length, 2);
  const r = lock(root);
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^spec\/cases\/ref-1\/NOTES\.md: changed/m);
});

// --- cannot run, and no way to accept ---------------------------------------------------------------

test('lock.mjs: an unknown base, no base, no shared history, no repository: exit 2', () => {
  const root = changed(BASE, () => {});
  let r = lock(root, 'origin/main');
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /lock: cannot run: the base origin\/main is not known in this clone/);
  r = runTool('lock.mjs', ['--root', root]);
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /--base <ref> is needed/);
  git(root, 'checkout', '-q', '--orphan', 'island');
  commit(root, 'no parent');
  r = lock(root, 'base');
  assert.equal(r.status, 2, r.out);
  assert.match(r.stderr, /no merge base in this clone/);
  r = runTool('lock.mjs', ['--root', tmpDir(), '--base', 'base'], { env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(tmpDir()) } });
  assert.equal(r.status, 2, r.out);
});

test('the lock has no way to accept a change: no option, no file, no environment variable', () => {
  const root = changed(BASE, (dir) => {
    put(dir, 'spec/cases/ref-1/case.toml', 'ref = "changed"\n');
    put(dir, '.lock-accept', 'spec/cases/ref-1/case.toml\n');
    put(dir, 'spec/cases/.accepted', 'ref-1\n');
  });
  for (const option of ['--accept', '--update', '--force', '--allow', '--yes', '--ignore']) {
    const r = runTool('lock.mjs', ['--root', root, '--base', 'base', option]);
    assert.equal(r.status, 2, `${option}: ${r.out}`);
    assert.match(r.stderr, /unknown option/);
    const withValue = runTool('lock.mjs', ['--root', root, '--base', 'base', option, 'spec/cases/ref-1/case.toml']);
    assert.equal(withValue.status, 2, `${option} <file>: ${withValue.out}`);
  }
  const r = runTool('lock.mjs', ['--root', root, '--base', 'base'], { env: { ...process.env, LOCK_ACCEPT: '1', ACCEPT: 'spec/cases/ref-1/case.toml', CI: 'true', UPDATE_SNAPSHOTS: '1' } });
  assert.equal(r.status, 1, r.out);
  assert.match(r.stdout, /^spec\/cases\/ref-1\/case\.toml: changed/m);
  assert.match(r.stdout, /^spec\/cases\/\.accepted: added/m);
  assert.match(read(root, '.lock-accept'), /ref-1/, 'the file that asks for it is there, and changes nothing');
});
