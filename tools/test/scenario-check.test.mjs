// Self-tests of the scenario check (tools/scenario-check.mjs, TEST-1): it passes on the copies
// that the generator writes, and fails on a copy that is missing, extra or different, and on each
// format error of STEPS.md 2.3 and 2.7.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatProblems } from '../scenario-check.mjs';
import { parseCapability } from '../lib/specs.mjs';
import { patternToRegex } from '../lib/steps.mjs';
import { edit, fixture, read, run, write } from './helpers.mjs';

/** A fixture with its copies generated; `change` then alters the specs or the copies. */
function check(change = () => {}, extraArgs = []) {
  const dir = fixture();
  assert.equal(run('generate-features.mjs', ['--root', dir]).status, 0);
  change(dir);
  return run('scenario-check.mjs', ['--root', dir, ...extraArgs]);
}
const BASICS = 'openspec/specs/basics/spec.md';
const COPY = 'build/features/basics.feature';

test('the copies that the generator writes pass', () => {
  const r = check();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /2 capability file\(s\), 10 scenario\(s\), 8 runnable/);
});

test('a missing runnable copy fails', () => {
  const r = check((d) =>
    edit(
      d,
      COPY,
      '\n@android @ios @web @NET-3\nScenario: No search is sent at launch\nGiven the app is launched\nWhen 2 s pass\nThen no request to `photon.komoot.io` has been sent\n',
      '\n',
    ),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /missing: basics\/No search is sent at launch: no runnable copy/);
});

test('a scenario added to the specs after the copies were made is missing', () => {
  const r = check((d) =>
    edit(
      d,
      BASICS,
      '- THEN `#map` is shown\n',
      '- THEN `#map` is shown\n\n#### Scenario: The map is still shown\n@web\n- GIVEN the app is launched\n- THEN `#map` is shown\n',
    ),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /missing: basics\/The map is still shown/);
});

test('an extra runnable copy fails, also a second copy and a copy of a manual check', () => {
  const extra = '\n@web @PROD-1\nScenario: Something nobody wrote\nGiven the app is launched\nThen `#map` is shown\n';
  const manual =
    '\n@android @ios @PROD-1\nScenario: Manual check: the sun is seen on a device\nGiven a phone outdoors at noon\n';
  const r = check((d) => {
    write(d, COPY, `${read(d, COPY)}${extra}${manual}`);
    write(d, 'build/features/again.feature', read(d, COPY));
  });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /extra: basics\/Something nobody wrote/);
  assert.match(r.out, /extra: basics\/Manual check: the sun is seen on a device/);
  assert.match(r.out, /extra: basics\/The map is shown at launch: a second copy/);
});

test('a changed runnable copy fails: step text, keyword, tags and table', () => {
  let r = check((d) => edit(d, COPY, 'Then `#map` is shown', 'Then `#map` is not shown'));
  assert.equal(r.status, 1, r.out);
  assert.match(
    r.out,
    /different: basics\/The map is shown at launch: .*step 2 is "Then `#map` is not shown", expected "Then `#map` is shown"/,
  );
  r = check((d) => edit(d, COPY, 'When 2 s pass', 'Given 2 s pass'));
  assert.match(r.out, /different: basics\/No search is sent at launch: .*step 2 is "Given 2 s pass"/);
  r = check((d) =>
    edit(d, COPY, '@android @ios @web @PROD-1\nScenario: The map', '@android @ios @PROD-1\nScenario: The map'),
  );
  assert.match(r.out, /different: basics\/The map is shown at launch: .*its tags are "@android @ios @PROD-1"/);
  r = check((d) => edit(d, COPY, '| Details | expanded |', '| Details | collapsed |'));
  assert.match(r.out, /different: basics\/Stored settings are read at launch: .*the table of step 1/);
  r = check((d) => edit(d, COPY, 'And the app is launched showing Interlaken at map zoom 12\n', ''));
  assert.match(r.out, /step 2 .* expected "And the app is launched showing Interlaken at map zoom 12"/);
});

test('tags that a feature or a rule adds to every scenario make the copies different', () => {
  const r = check((d) => edit(d, COPY, 'Feature: basics', '@skip\nFeature: basics'));
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /different: basics\/The map is shown at launch: .*its tags are "@skip @android/);
});

test('Gherkin that the copies never hold fails: a Background, an outline, a doc string', () => {
  let r = check((d) =>
    edit(d, COPY, 'Feature: basics\n', 'Feature: basics\n\nBackground:\nGiven the device is offline\n'),
  );
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /feature file: basics\.feature:5: "Background:" is not used/);
  r = check((d) => edit(d, COPY, 'Scenario: No search', 'Scenario Outline: No search'));
  assert.match(r.out, /"Scenario Outline:" is not used/);
  r = check((d) => edit(d, COPY, 'Then `#map` is shown\n', 'Then `#map` is shown\n"""\ntext\n"""\n'));
  assert.match(r.out, /a doc string/);
});

test('a step that matches no pattern of STEPS.md fails', () => {
  const r = check((d) => edit(d, BASICS, '- THEN `#map` is shown\n', '- THEN the map looks nice\n'));
  assert.equal(r.status, 1, r.out);
  assert.match(
    r.out,
    /format: openspec\/specs\/basics\/spec\.md:\d+: the step "the map looks nice" matches no pattern/,
  );
});

test('a step that matches more than one pattern fails', () => {
  // STEPS.md has no two patterns that overlap, so this test uses a vocabulary of its own.
  const steps = ['the user taps {text}', 'the user taps `Got it`'].map((pattern, i) => ({
    num: i + 1,
    pattern,
    section: '6.9',
    table: false,
    regex: patternToRegex(pattern, { text: '`[^`]*`' }),
  }));
  const spec =
    '## Requirements\n\n### Requirement: PROD-1 X\nX MUST.\n\n#### Scenario: Tap\n@web\n- WHEN the user taps `Got it`\n- THEN the user taps `x`\n';
  const problems = formatProblems([parseCapability(spec, 'x', 'x.md')], { steps });
  assert.deepEqual(
    problems.map((p) => p.message),
    ['the step "the user taps `Got it`" matches 2 patterns (steps 1, 2) of STEPS.md section 6'],
  );
});

test('format errors of the specs fail: tag line, keywords, tables, duplicate names, case scenarios', () => {
  const cases = [
    [
      '@android @ios @web\n- GIVEN the app is launched\n- THEN `#map`',
      '@web @android\n- GIVEN the app is launched\n- THEN `#map`',
      /not in the order "@android @ios @web"/,
    ],
    [
      '@android @ios @web\n- GIVEN the app is launched\n- THEN `#map`',
      '- GIVEN the app is launched\n- THEN `#map`',
      /must be its tag line/,
    ],
    ['- THEN `#map` is shown', '- Then `#map` is shown', /a step is "- ", GIVEN, WHEN, THEN or AND in capitals/],
    [
      '- GIVEN the app is launched\n- THEN `#map`',
      '- AND the app is launched\n- THEN `#map`',
      /the first step is a GIVEN or a WHEN/,
    ],
    ['  | setting | value    |\n', '  | setting | value    |\n  | --- | --- |\n', /no separator row/],
    ['  | Details | expanded |', '  | Details |', /the same number of cells/],
    [
      '- GIVEN the stored settings are:\n  | setting | value    |\n  | Details | expanded |\n',
      '- GIVEN the stored settings are:\n',
      /needs a data table/,
    ],
    [
      '- AND the app is launched showing Interlaken at map zoom 12',
      '- AND the app is launched showing Interlaken at map zoom 12\n  | a |',
      /takes no data table/,
    ],
    [
      '#### Scenario: Stored settings are read at launch',
      '#### Scenario: The map is shown at launch',
      /a second scenario named "The map is shown at launch"/,
    ],
    ['- WHEN the case runs\n', '- WHEN the case runs\n- AND 2 s pass\n', /a case scenario has exactly the three steps/],
    [
      '- THEN `#map` is shown\n',
      '- THEN `#map` is shown\nThe map is big.\n',
      /not a tag line, a step or a data table row/,
    ],
    [
      '- THEN `#map` is shown\n\n',
      '- THEN `#map` is shown\n\n- AND `#map` is shown\n\n',
      /text after the blank line that ends a scenario/,
    ],
    ['#### Scenario: No search is sent at launch\n', '', /a step needs its "#### Scenario:"/],
  ];
  for (const [from, to, message] of cases) {
    const r = check((d) => edit(d, BASICS, from, to));
    assert.equal(r.status, 1, `${to}\n${r.out}`);
    assert.match(r.out, message);
  }
});

test('the steps of a manual check are plain English and are not matched', () => {
  const r = check();
  assert.doesNotMatch(r.out, /a phone outdoors at noon/);
});

// --- Playwright's list of tests ------------------------------------------------------------------

/** A list as `npx playwright test --list --reporter=json` writes it, for the web scenarios given. */
function playwrightList(ids, project = 'chromium') {
  const byFeature = new Map();
  for (const id of ids) {
    const [feature, ...rest] = id.split('/');
    byFeature.set(feature, [...(byFeature.get(feature) ?? []), rest.join('/')]);
  }
  return {
    config: {},
    suites: [...byFeature].map(([feature, titles]) => ({
      title: `${feature}.feature.spec.js`,
      file: `${feature}.feature.spec.js`,
      specs: [],
      suites: [
        { title: feature, specs: titles.map((title) => ({ title, tags: ['web'], tests: [{ projectName: project }] })) },
      ],
    })),
    errors: [],
  };
}
const WEB = [
  'basics/The map is shown at launch',
  'basics/Stored settings are read at launch',
  'basics/Interlaken at noon on 21 December',
  'basics/No search is sent at launch',
  'platforms/The page is not indexed',
  'platforms/The altitude at a tile corner is ready in under 0.1 ms',
  'platforms/Map tiles come from OpenTopoMap',
];
const withList = (list) => (d) => write(d, 'build/list.json', JSON.stringify(list));
const LIST_ARGS = ['--platform', 'web', '--list', 'build/list.json'];

test("the runner's list of tests: all web scenarios pass", () => {
  const r = check(withList(playwrightList(WEB)), LIST_ARGS);
  assert.equal(r.status, 0, r.out);
});

test("the runner's list of tests: a scenario that the runner drops fails", () => {
  const r = check(withList(playwrightList(WEB.slice(1))), LIST_ARGS);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /missing: basics\/The map is shown at launch: not in the runner's list of tests/);
});

test("the runner's list of tests: a test that is no web scenario, or listed twice, fails", () => {
  const list = playwrightList([...WEB, 'platforms/A browsed map tile is kept', 'basics/The map is shown at launch']);
  const r = check(withList(list), LIST_ARGS);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /extra: platforms\/A browsed map tile is kept: listed by the runner, but no web scenario/);
  assert.match(r.out, /extra: basics\/The map is shown at launch: listed twice in the project "chromium"/);
});
