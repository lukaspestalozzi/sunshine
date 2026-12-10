// Self-tests of the list of manual checks (TEST-8): the check tools/manual-checks-check.mjs and
// the writer tools/write-manual-checks.mjs.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { cellText } from '../lib/manual-list.mjs';
import { edit, fixture, read, run } from './helpers.mjs';

const DOC = 'docs/manual-checks.md';
const BASICS = 'openspec/specs/basics/spec.md';
const check = (dir) => run('manual-checks-check.mjs', ['--root', dir]);

test("the fixture's list matches its specs", () => {
  const r = check(fixture());
  assert.equal(r.status, 0, r.out);
});

test('a manual check missing from the list fails', () => {
  const dir = fixture();
  edit(dir, DOC, /^\| platforms \| AND-1 .*\n/m.exec(read(dir, DOC))[0], '');
  const r = check(dir);
  assert.equal(r.status, 1, r.out);
  assert.match(
    r.out,
    /missing: platforms \/ Manual check: the app runs on Android 10 \(requirement AND-1 Android version\)/,
  );
});

test('a manual check added to the specs and not to the list fails', () => {
  const dir = fixture();
  edit(
    dir,
    BASICS,
    '### Requirement: DOM-4',
    '#### Scenario: Manual check: the map is sharp\n@web\n- GIVEN a laptop\n- WHEN the user opens the page\n- THEN the map is sharp\n\n### Requirement: DOM-4',
  );
  const r = check(dir);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /missing: basics \/ Manual check: the map is sharp/);
});

test('an extra manual check in the list fails', () => {
  const dir = fixture();
  edit(
    dir,
    DOC,
    '\n\n<!-- END',
    '\n| basics | PROD-1 Sun at a point | Manual check: gone | `@web` | GIVEN x |\n\n<!-- END',
  );
  const r = check(dir);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /extra: basics \/ Manual check: gone is no manual check/);
});

test('a manual check listed with the wrong requirement fails', () => {
  const dir = fixture();
  edit(dir, DOC, '| basics | PROD-1 Sun at a point |', '| basics | DOM-4 Default location |');
  const r = check(dir);
  assert.equal(r.status, 1, r.out);
  assert.match(
    r.out,
    /wrong requirement: basics \/ Manual check: the sun is seen on a device covers PROD-1 Sun at a point, the list says DOM-4/,
  );
});

test('changed steps or a changed layout fail too', () => {
  let dir = fixture();
  edit(dir, BASICS, '- THEN the headline names the sun', '- THEN the headline names the sun and its times');
  assert.match(check(dir).out, /out of date \(platforms or steps\): basics \/ Manual check: the sun is seen/);
  dir = fixture();
  edit(dir, DOC, '| Capability | Requirement |', '| Capability  | Requirement |');
  assert.match(check(dir).out, /not as tools\/write-manual-checks\.mjs writes it/);
});

test('the writer brings the list up to date and keeps the text around it', () => {
  const dir = fixture();
  edit(
    dir,
    BASICS,
    '### Requirement: DOM-4',
    '#### Scenario: Manual check: the map is sharp\n@web\n- GIVEN a laptop with <version>\n- WHEN the user opens the page\n- THEN the map is sharp\n\n### Requirement: DOM-4',
  );
  assert.equal(check(dir).status, 1);
  const r = run('write-manual-checks.mjs', ['--root', dir, '--write']);
  assert.equal(r.status, 0, r.out);
  assert.equal(check(dir).status, 0);
  const doc = read(dir, DOC);
  assert.match(doc, /^The fixture's list of manual checks\.$/m);
  assert.match(
    doc,
    /\| basics \| PROD-1 Sun at a point \| Manual check: the map is sharp \| `@web` \| GIVEN a laptop with &lt;version&gt;<br>/,
  );
});

test('a document without its markers, or without the document, fails', () => {
  let dir = fixture();
  edit(dir, DOC, '<!-- END manual checks -->\n', '');
  assert.match(check(dir).out, /needs the marker lines/);
  assert.equal(run('write-manual-checks.mjs', ['--root', dir, '--write']).status, 2);
  dir = fixture();
  rmSync(join(dir, DOC));
  assert.match(check(dir).out, /docs\/manual-checks\.md does not exist/);
  assert.equal(check(dir).status, 1);
});

test('cell text: pipes escaped, angle brackets visible outside code', () => {
  assert.equal(cellText('a | b `<x>` <y>'), 'a \\| b `<x>` &lt;y&gt;');
});
