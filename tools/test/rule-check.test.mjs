// Self-tests of the rule check (tools/rule-check.mjs, TEST-2, TEST-3): it passes on the fixture
// and fails on each defect it names.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSpecRules } from '../lib/specs.mjs';
import { edit, fixture, read, run } from './helpers.mjs';

const BASICS = 'openspec/specs/basics/spec.md';
const PLATFORMS = 'openspec/specs/platforms/spec.md';
function check(change = () => {}) {
  const dir = fixture();
  change(dir);
  return run('rule-check.mjs', ['--root', dir]);
}

test('the rules: bold ids of sections 1–8 and Appendix A, with their scope', () => {
  const { rules, knownIds } = readSpecRules(read(fixture(), 'spec/SPEC.md'));
  assert.deepEqual(
    rules.map((r) => `${r.id} ${r.scope.join(' ')}`),
    [
      'PROD-1 @android @ios @web',
      'DOM-4 @android @ios @web',
      'NET-3 @android @ios @web',
      'OFF-1 @android @ios',
      'AND-1 @android',
      'WEB-1 @web',
      'DATA-1 @android @ios @web',
    ],
  );
  for (const id of ['PROJ-1', 'GEN-1', 'REF-1', 'REF-42']) assert.ok(knownIds.has(id), id);
});

test('a rule whose whole text starts with Web:, Android: or iOS: has that scope; NET-2 is the website', () => {
  const spec = [
    '## 5 Non-functional requirements',
    '**STORE-6 Website storage.** Web: the website keeps no tiles.',
    '**XX-1 Mixed.** Every platform does this. Web: the website does that.',
    '**XX-2 Phone.** Android: the app does this.',
    '**NET-2 Website identification.** A page cannot set the User-Agent, so the website MUST let the browser identify it.',
  ].join('\n');
  const scopes = Object.fromEntries(readSpecRules(spec).rules.map((r) => [r.id, r.scope.join(' ')]));
  assert.deepEqual(scopes, {
    'STORE-6': '@web',
    'XX-1': '@android @ios @web',
    'XX-2': '@android',
    'NET-2': '@web',
  });
});

test('the fixture passes, with its summary', () => {
  const r = check();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /7 rules in sections 1–8 and Appendix A/);
  assert.match(r.out, /2 capability file\(s\), 7 requirement\(s\), 10 scenario\(s\)/);
  assert.match(r.out, /8 automated \(android 7, ios 7, web 7\), 2 manual check\(s\), 1 case scenario\(s\)/);
});

test('a rule without a requirement fails', () => {
  const r = check((d) =>
    edit(d, 'spec/SPEC.md', '## 8 Web\n', '## 8 Web\n\n**WEB-2 Hosting.** The website MUST be static.\n'),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /no requirement for 1 rule\(s\):\n {4}WEB-2/);
});

test('a requirement whose id the spec does not have fails, and one without an id', () => {
  let r = check((d) => edit(d, BASICS, '### Requirement: NET-3 Servers', '### Requirement: NET-33 Servers'));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /requirement "NET-33 Servers": NET-33 is no id of spec\/SPEC\.md/);
  r = check((d) => edit(d, BASICS, '### Requirement: NET-3 Servers', '### Requirement: Servers'));
  assert.match(r.out, /requirement "Servers": its name does not start with a rule id/);
});

test('a requirement of a paragraph that is no rule fails: sections 0 and 9, Appendix B', () => {
  for (const id of ['PROJ-1', 'GEN-1', 'REF-42']) {
    const r = check((d) => edit(d, BASICS, '### Requirement: NET-3 Servers', `### Requirement: ${id} Servers`));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, new RegExp(`${id} is no rule of sections 1–8 or Appendix A`));
  }
});

test("a requirement name that is not the rule's title fails; an aspect after an en dash passes", () => {
  let r = check((d) => edit(d, BASICS, '### Requirement: NET-3 Servers', '### Requirement: NET-3 The servers'));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /the name is "NET-3 Servers", or that followed by " – <aspect>"/);
  r = check((d) => edit(d, BASICS, '### Requirement: NET-3 Servers', '### Requirement: NET-3 Servers – the search'));
  assert.equal(r.status, 0, r.out);
});

test('a requirement without a scenario fails', () => {
  const r = check((d) =>
    edit(
      d,
      BASICS,
      '### Requirement: NET-3 Servers\n',
      '### Requirement: NET-3 Servers – none\nThe app MUST x.\n\n### Requirement: NET-3 Servers\n',
    ),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /requirement "NET-3 Servers – none": no scenario/);
});

test('a scenario without platforms, with another tag, or with its tags in another order fails', () => {
  const tagLine = '@android @ios @web\n- GIVEN the app is launched\n- WHEN 2 s pass';
  for (const [to, message] of [
    ['- GIVEN the app is launched\n- WHEN 2 s pass', /no tag line with its platforms/],
    ['@android @ios @web @slow\n- GIVEN the app is launched\n- WHEN 2 s pass', /holds only @android, @ios and @web/],
    ['@web @ios @android\n- GIVEN the app is launched\n- WHEN 2 s pass', /not in the order "@android @ios @web"/],
    ['@android  @ios @web\n- GIVEN the app is launched\n- WHEN 2 s pass', /one space apart/],
  ]) {
    const r = check((d) => edit(d, BASICS, tagLine, to));
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, message);
  }
});

test('a platform outside the scope fails, and so does a platform of the scope that no scenario carries', () => {
  let r = check((d) =>
    edit(
      d,
      PLATFORMS,
      '@android @ios\n- GIVEN the app is launched showing',
      '@android @ios @web\n- GIVEN the app is launched showing',
    ),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /scenario "A browsed map tile is kept": @web is outside its requirement's scope "@android @ios"/);
  r = check((d) =>
    edit(
      d,
      PLATFORMS,
      '@android @ios\n- GIVEN the app is launched showing',
      '@android\n- GIVEN the app is launched showing',
    ),
  );
  assert.match(r.out, /OFF-1 Kept tiles \(apps only\): no scenario carries @ios/);
});

test('a case scenario that names a case of neither spec/cases/ nor spec/extra-cases/ fails', () => {
  let r = check((d) => edit(d, BASICS, 'the case `ref-1`', 'the case `ref-2`'));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /the case ref-2 is in neither spec\/cases\/ nor spec\/extra-cases\//);
  r = check((d) => edit(d, BASICS, 'the case `ref-1`', 'the case `x-1`'));
  assert.equal(r.status, 0, r.out);
});

test('it takes the repository root as an argument and says when it cannot run', () => {
  const r = run('rule-check.mjs', ['--root', '/nonexistent-folder']);
  assert.equal(r.status, 2);
  assert.match(r.out, /cannot run/);
});
