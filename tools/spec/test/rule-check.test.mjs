// The rule check of QA-1 on a small spec: it passes when every rule is covered, and each failure
// class fails with its own code.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseRules } from '../lib/spec-rules.mjs';
import { ruleCheck } from '../rule-check.mjs';
import { REPO, makeRoot, replaceOnce, runTool } from './helpers.mjs';

const SPEC = `# A small spec

## 0 About this spec

**GEN-1 Sources of truth.** Not for requirements.

## 1 Product

**PRIN-1 Clear sky, bare ground.** Sun means direct light.

## 2 The calculations

**SKY-1 Sun position.** The sun's azimuth and elevation.

## 3 Behaviour

### 3.8 Offline regions (apps)

**REG-1 Kept tiles.** The apps keep every tile.

## 4 Performance guardrails

### 4.1 The app

**BUDGET-1 Reference setup.** The budgets hold on this setup.

### 4.2 Developer experience

**DX-1 One command each.** Not for requirements.

## 6 Platforms

### 6.3 Web

**SITE-1 Browsers and hosting.** The website works in browsers.

## 7 Development process

**QA-1 Scenarios.** Not for requirements.
`;

const head = (capability) => `# ${capability} Specification\n\n## Purpose\n\nA small capability for the tests of the rule check of tools/spec, with a few rules.\n\n## Requirements\n\n`;
const launch = (name, tags) => `#### Scenario: ${name}\n${tags}\n- GIVEN the app is launched\n- THEN the map is north-up and flat\n`;
const caseScenario = (name, ref) => `#### Scenario: ${name}\n@android @ios @web\n- GIVEN the case \`${ref}\`\n- WHEN the case runs\n- THEN the result of the case is as expected\n`;

const PRODUCT = `${head('product')}### Requirement: PRIN-1 Clear sky, bare ground
Sun MUST mean the sun's direct light.

${launch('The map shows', '@android @ios @web')}
${caseScenario('The second case proves the principle', 'ref-b')}
### Requirement: BUDGET-1 Reference setup
The budgets MUST hold on this setup.

#### Scenario: Manual check: the budgets hold on the reference phone
@android @ios @web
- GIVEN the reference phone of BUDGET-1
- WHEN the user pans the map
- THEN no two frames are more than 100 ms apart

### Requirement: SITE-1 Browsers and hosting
The website MUST work in browsers.

${launch('The website shows the map', '@web')}`;

const CALC = `${head('calculations')}### Requirement: SKY-1 Sun position
The sun's azimuth MUST be within ±0.2°.

${caseScenario('The first case', 'ref-a')}
### Requirement: SKY-1 Sun position – the elevation
The sun's elevation MUST be within ±0.1°.

${caseScenario('The second case', 'ref-b')}
### Requirement: REG-1 Kept tiles
The apps MUST keep every tile.

${launch('The apps keep tiles', '@android @ios')}`;

const CASES = { 'ref-a': ['SKY-1'], 'ref-b': ['SKY-1', 'PRIN-1'] };
const check = (specs, cases = CASES, spec = SPEC) => ruleCheck(makeRoot({ specs, spec, cases }));
const codes = (r) => [...new Set(r.findings.map((f) => f.code))].sort();

test('the rules of the real spec: 132 need a requirement; section 0, 4.2 and 7 need none', () => {
  const rules = parseRules(readFileSync(path.join(REPO, 'spec', 'SPEC.md'), 'utf8'));
  assert.equal(rules.length, 166);
  assert.equal(rules.filter((r) => r.needsRequirement).length, 132);
  const prefixes = (list) => [...new Set(list.map((r) => r.id.split('-')[0]))].sort();
  assert.deepEqual(prefixes(rules.filter((r) => !r.needsRequirement)), ['DX', 'GEN', 'QA']);
  assert.deepEqual(prefixes(rules.filter((r) => r.needsRequirement)), ['ANDROID', 'APPLE', 'BUDGET', 'CFG', 'CLOCK', 'EARTH', 'FIND', 'INFO', 'KEEP', 'LIGHT', 'LOOK', 'NETW', 'OVL', 'POS', 'PRIN', 'PRIVACY', 'REG', 'SITE', 'SKY', 'SRC', 'STATE', 'TERR', 'VIEW']);
  const rule = (id) => rules.find((r) => r.id === id);
  assert.equal(rule('TERR-5').title, 'Incomplete horizon');
  assert.equal(rule('STATE-1').title, 'Loading, unknown, empty, error');
  assert.equal(rule('DX-1').subsection, '4.2');
  assert.equal(rule('BUDGET-7').needsRequirement, true);
  assert.equal(rule('GEN-1').section, '0');
});

test('a line that starts in bold and is no rule fails the reading of the spec', () => {
  assert.throws(() => parseRules('## 1 Product\n\n**PRIN-1 Clear sky** Sun.\n'), /not a rule/);
  assert.throws(() => parseRules('## 1 Product\n\n**PRIN-1 A.** x\n\n**PRIN-1 B.** y\n'), /used twice/);
  assert.throws(() => parseRules('## 1 Product\n\nNo rule here.\n'), /no rule found/);
});

test('passes when every rule has its requirement, scenarios, platforms and case scenarios', () => {
  const r = check({ product: PRODUCT, calculations: CALC });
  assert.deepEqual(r.findings, []);
  assert.deepEqual(r.lintFindings, []);
  assert.deepEqual(r.counts, { rules: 5, requirements: 6, scenarios: 7, cases: 2 });
});

test('fails: a rule without a requirement', () => {
  const r = check({ product: PRODUCT, calculations: CALC.slice(0, CALC.indexOf('### Requirement: REG-1')).trimEnd().concat('\n') });
  assert.deepEqual(codes(r), ['rule-without-requirement']);
  assert.match(r.findings[0].message, /REG-1 Kept tiles has no requirement/);
});

test('fails: no specs at all: every rule lacks its requirement, every case its scenario', () => {
  const r = check({});
  assert.equal(r.findings.filter((f) => f.code === 'rule-without-requirement').length, 5);
  assert.equal(r.findings.filter((f) => f.code === 'case-without-scenario').length, 2);
});

test('fails: a requirement whose id the spec does not have', () => {
  const r = check({ product: PRODUCT, calculations: CALC.concat(`\n### Requirement: SKY-9 Moon position\nThe moon MUST shine.\n\n${launch('The moon', '@web')}`) });
  assert.deepEqual(codes(r), ['requirement-id']);
  assert.match(r.findings[0].message, /SKY-9, an id that spec\/SPEC\.md does not have/);
});

for (const [id, title, where] of [['GEN-1', 'Sources of truth', 'section 0'], ['DX-1', 'One command each', '4.2'], ['QA-1', 'Scenarios', 'section 7']]) {
  test(`fails: a requirement for a rule of ${where}`, () => {
    const r = check({ product: PRODUCT, calculations: CALC.concat(`\n### Requirement: ${id} ${title}\nIt MUST hold.\n\n${launch('It holds', '@web')}`) });
    assert.deepEqual(codes(r), ['requirement-id']);
    assert.match(r.findings[0].message, new RegExp(`${id} is a rule of ${where.replace('.', '\\.')}, which gets no requirement`));
  });
}

test('fails: a requirement title that is not the rule\'s', () => {
  const r = check({ product: replaceOnce(PRODUCT, 'PRIN-1 Clear sky, bare ground', 'PRIN-1 Clear sky'), calculations: CALC });
  assert.deepEqual(codes(r), ['requirement-title']);
  assert.equal(r.findings.length, 2); // the requirement's title, and the rule has no requirement of its own name
});

test('fails: an aspect after a hyphen instead of an en dash', () => {
  const r = check({ product: PRODUCT, calculations: replaceOnce(CALC, 'SKY-1 Sun position – the elevation', 'SKY-1 Sun position - the elevation') });
  assert.deepEqual(codes(r), ['requirement-title']);
});

test('fails: an empty aspect', () => {
  const r = check({ product: PRODUCT, calculations: replaceOnce(CALC, 'SKY-1 Sun position – the elevation', 'SKY-1 Sun position –') });
  assert.deepEqual(codes(r), ['requirement-title']);
});

test('fails: a rule whose requirements all carry an aspect', () => {
  const r = check({ product: PRODUCT, calculations: replaceOnce(CALC, '### Requirement: SKY-1 Sun position\n', '### Requirement: SKY-1 Sun position – the azimuth\n') });
  assert.deepEqual(codes(r), ['requirement-title']);
  assert.match(r.findings[0].message, /none is named "SKY-1 Sun position"/);
});

test('fails: the same requirement name in two capability files', () => {
  const r = check({ product: PRODUCT, calculations: CALC.concat(`\n### Requirement: SITE-1 Browsers and hosting\nIt MUST work.\n\n${launch('It works', '@web')}`) });
  assert.deepEqual(codes(r), ['requirement-title']);
  assert.match(r.findings[0].message, /a second requirement of this name/);
});

test('fails: a requirement without a scenario', () => {
  const r = check({ product: PRODUCT, calculations: CALC.slice(0, CALC.indexOf('#### Scenario: The apps keep tiles')).trimEnd().concat('\n') });
  assert.deepEqual(codes(r), ['no-scenario']);
  assert.match(r.findings[0].message, /requirement "REG-1 Kept tiles": no scenario/);
});

test('fails: a scenario that names no platform', () => {
  const r = check({ product: PRODUCT, calculations: replaceOnce(CALC, '#### Scenario: The apps keep tiles\n@android @ios\n', '#### Scenario: The apps keep tiles\n') });
  assert.ok(codes(r).includes('no-platform'));
  assert.ok(r.lintFindings.some((f) => f.code === 'tag-line'));
});

test('fails: a requirement whose scope lacks a platform (REG without @ios)', () => {
  const r = check({ product: PRODUCT, calculations: replaceOnce(CALC, '#### Scenario: The apps keep tiles\n@android @ios', '#### Scenario: The apps keep tiles\n@android') });
  assert.deepEqual(codes(r), ['scope-coverage']);
  assert.match(r.findings[0].message, /no scenario or manual check tagged `@ios`/);
});

test('a manual check covers a platform of the scope', () => {
  const manual = '\n#### Scenario: Manual check: the iPhone keeps tiles\n@ios\n- GIVEN an iPhone\n- WHEN the user pans the map offline\n- THEN the tiles seen before are shown\n';
  const r = check({ product: PRODUCT, calculations: replaceOnce(CALC, '#### Scenario: The apps keep tiles\n@android @ios', '#### Scenario: The apps keep tiles\n@android').concat(manual) });
  assert.deepEqual(r.findings, []);
});

test('fails: a requirement whose text starts with `Apps:` without an iOS scenario', () => {
  const product = PRODUCT.replace('Sun MUST mean', 'Apps: sun MUST mean').replace('#### Scenario: The map shows\n@android @ios @web', '#### Scenario: The map shows\n@android').replace('#### Scenario: The second case proves the principle\n@android @ios @web', '#### Scenario: The second case proves the principle\n@android');
  const r = check({ product, calculations: CALC });
  assert.deepEqual(codes(r), ['scope-coverage']);
  assert.match(r.findings[0].message, /requirement "PRIN-1 Clear sky, bare ground": no scenario or manual check tagged `@ios`/);
});

test('a requirement whose text starts with `Web:` needs a web scenario only', () => {
  const product = PRODUCT.replace('Sun MUST mean', 'Web: sun MUST mean').replace('#### Scenario: The map shows\n@android @ios @web', '#### Scenario: The map shows\n@web').replace('#### Scenario: The second case proves the principle\n@android @ios @web', '#### Scenario: The second case proves the principle\n@web');
  assert.deepEqual(check({ product, calculations: CALC }).findings, []);
});

test('a requirement without a derivable scope may be covered on one platform only', () => {
  // SKY-1 has no mark that this check can read: the checkers judge its scope
  const calc = CALC.replace('#### Scenario: The first case\n@android @ios @web', '#### Scenario: The first case\n@web');
  assert.deepEqual(check({ product: PRODUCT, calculations: calc }).findings, []);
});

test('fails: a case whose rule has no requirement with a case scenario that names it', () => {
  // ref-b proves SKY-1 and PRIN-1; its scenario under PRIN-1 is gone
  const product = PRODUCT.replace(`${caseScenario('The second case proves the principle', 'ref-b')}\n`, '');
  const r = check({ product, calculations: CALC });
  assert.deepEqual(codes(r), ['case-rule-without-scenario']);
  assert.match(r.findings[0].message, /spec\/cases\/ref-b: it proves PRIN-1, but no requirement of PRIN-1 has a case scenario that names it/);
});

test('fails: an approved case that no case scenario names', () => {
  const r = check({ product: PRODUCT, calculations: CALC }, { ...CASES, 'ref-c': [] });
  assert.deepEqual(codes(r), ['case-without-scenario']);
  assert.match(r.findings[0].message, /spec\/cases\/ref-c: no case scenario names this case/);
});

test('fails: a case of spec/extra-cases that no case scenario names', () => {
  const r = check({ product: PRODUCT, calculations: CALC }, { ...CASES, 'extra-cases/web-1': ['SKY-1'] });
  assert.deepEqual(codes(r), ['case-rule-without-scenario', 'case-without-scenario']);
});

test('fails: a case whose rules name an id that the spec does not have', () => {
  const r = check({ product: PRODUCT, calculations: CALC }, { 'ref-a': ['SKY-1'], 'ref-b': ['SKY-1', 'PRIN-1', 'SKY-77'] });
  assert.deepEqual(codes(r), ['case-file']);
});

test('fails: a case folder without a case.toml, and a case.toml without `rules`', () => {
  const root = makeRoot({ specs: { product: PRODUCT, calculations: CALC }, spec: SPEC, cases: CASES });
  mkdirSync(path.join(root, 'spec', 'cases', 'ref-empty'));
  let r = ruleCheck(root);
  assert.deepEqual(r.findings.map((f) => f.message), ['spec/cases/ref-empty: the folder holds no case.toml']);
  writeFileSync(path.join(root, 'spec', 'cases', 'ref-empty', 'case.toml'), 'ref = ""\nkind = "sun-position"\n');
  r = ruleCheck(root);
  assert.deepEqual(codes(r), ['case-file']);
  assert.match(r.findings[0].message, /no field `rules = \[ … \]`/);
});

test('rule-check.mjs: exit code 0 without a finding, 1 with findings, also with lint findings alone', () => {
  let root = makeRoot({ specs: { product: PRODUCT, calculations: CALC }, spec: SPEC, cases: CASES });
  let r = runTool('rule-check.mjs', ['--root', root]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /rule check: no finding \(5 rules that need a requirement, 6 requirements, 7 scenarios, 2 cases\)/);

  root = makeRoot({ specs: { product: PRODUCT }, spec: SPEC, cases: CASES });
  r = runTool('rule-check.mjs', ['--root', root]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^\[rule-without-requirement\] spec\/SPEC\.md:13: the rule SKY-1 Sun position has no requirement/m);

  root = makeRoot({ specs: { product: PRODUCT, calculations: replaceOnce(CALC, '- THEN the map is north-up and flat', '- THEN the map is nice') }, spec: SPEC, cases: CASES });
  r = runTool('rule-check.mjs', ['--root', root]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /\[lint\] the specs have 1 lint finding/);
});

test('the real repository: the rule check runs and names what is missing', () => {
  const r = runTool('rule-check.mjs', []);
  assert.ok(r.status === 0 || r.status === 1, r.stderr);
  assert.match(r.stdout + r.stderr, /132 rules that need a requirement/);
});
