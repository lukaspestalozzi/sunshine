// The generator (2.7), the scenario check, the list of manual checks and the listing.

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { HERE, VALID, makeRoot, replaceOnce, runTool } from './helpers.mjs';
import { listing } from '../lib/generate-core.mjs';

const expected = (platform) => readFileSync(path.join(HERE, 'fixtures', 'expected', platform, 'fixture.feature'), 'utf8');
const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'spectools-out-'));
const SECOND = `# second Specification\n\n## Purpose\n\nA second capability of the tests, with one scenario for the website and nothing else.\n\n## Requirements\n\n### Requirement: SITE-1 Browsers and hosting\nThe website MUST work.\n\n#### Scenario: The website starts\n@web\n- GIVEN the app is launched\n- THEN the map is north-up and flat\n`;

test('generate.mjs writes one feature file per capability, as the committed copies', () => {
  const root = makeRoot({ specs: { fixture: VALID, second: SECOND } });
  for (const platform of ['android', 'ios', 'web']) {
    const out = tmp();
    const r = runTool('generate.mjs', ['--root', root, '--platform', platform, '--out', out]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(readdirSync(out).sort(), platform === 'web' ? ['fixture.feature', 'second.feature'] : ['fixture.feature']);
    assert.equal(readFileSync(path.join(out, 'fixture.feature'), 'utf8'), expected(platform));
  }
});

test('the copy: tags as 2.7 says, names and step texts as written, tables without indentation', () => {
  const android = expected('android');
  assert.match(android, /^Feature: fixture$/m);
  // @<ID>
  assert.match(android, /^@android @ios @web @VIEW-6\nScenario: A double tap zooms in by one level about the tapped point\nGiven the app is launched showing 46\.6863° N, 7\.8632° E at map zoom 12\nWhen the user double-taps the map at 100 pt right of the crosshair\nThen the map zoom is 13 \(±0\.01\)\nAnd the map centre is 46\.6863° N, 7\.871783° E \(±0\.0002°\)$/m);
  // a data table
  assert.match(android, /^Given the stored settings are:\n\| setting \| value    \|\n\| Details \| expanded \|\nAnd the app is launched$/m);
  // device tags: the Android version, the window before the first launch, the emulator
  assert.match(android, /^@android @VIEW-6 @android-10 @window-360x640 @emulator\nScenario: A narrow window on the Android emulator shows the compact layout$/m);
  // @case and @timing
  assert.match(android, /^@android @ios @web @SKY-1 @case\nScenario: The sun position at Interlaken at noon on 21 December$/m);
  assert.match(android, /^@android @ios @web @BUDGET-4 @timing\nScenario: The altitude is ready/m);
  // no manual check, no scenario of another platform
  assert.doesNotMatch(android, /Manual check/);
  assert.doesNotMatch(android, /The website's settings/);
  assert.doesNotMatch(expected('ios'), /Android emulator/);
  assert.match(expected('web'), /^@web @SITE-2 @browser-webkit\nScenario: The website's settings hold no Offline maps entry$/m);
  assert.doesNotMatch(expected('web'), /Offline maps entry opens/);
});

test('more device tags: no Play services, a window after the launch gives no tag', () => {
  const text = replaceOnce(VALID, '- GIVEN the device runs Android 10\n- AND the window is 360 × 640 pt\n- AND the app is launched', '- GIVEN the device has no Google Play services\n- AND the app is launched\n- AND the window is 360 × 640 pt');
  const root = makeRoot({ specs: { fixture: text } });
  const out = tmp();
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'android', '--out', out]).status, 0);
  assert.match(readFileSync(path.join(out, 'fixture.feature'), 'utf8'), /^@android @VIEW-6 @no-play-services @emulator\nScenario: A narrow window/m);
});

test('generate.mjs is deterministic and removes stale feature files', () => {
  const root = makeRoot({ specs: { fixture: VALID, second: SECOND } });
  const out = tmp();
  writeFileSync(path.join(out, 'stale.feature'), 'Feature: stale\n');
  writeFileSync(path.join(out, 'README.txt'), 'kept\n');
  let r = runTool('generate.mjs', ['--root', root, '--platform', 'web', '--out', out]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /2 feature files for web .* 1 stale removed/);
  assert.deepEqual(readdirSync(out).sort(), ['README.txt', 'fixture.feature', 'second.feature']);
  const first = readFileSync(path.join(out, 'fixture.feature'), 'utf8');
  r = runTool('generate.mjs', ['--root', root, '--platform', 'web', '--out', out]);
  assert.equal(readFileSync(path.join(out, 'fixture.feature'), 'utf8'), first);
});

test('generate.mjs writes nothing when the specs have lint findings', () => {
  const root = makeRoot({ specs: { fixture: replaceOnce(VALID, '- THEN the compact layout is shown', '- THEN the layout is compact') } });
  const out = path.join(tmp(), 'features');
  const r = runTool('generate.mjs', ['--root', root, '--platform', 'android', '--out', out]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /\[step-unknown\]/);
  assert.throws(() => readdirSync(out));
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'linux', '--out', out]).status, 2);
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'web']).status, 2);
});

test('scenario-check.mjs passes on the generator\'s copies and fails on a missing, extra or different one', () => {
  const root = makeRoot({ specs: { fixture: VALID, second: SECOND } });
  const dir = tmp();
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'web', '--out', dir]).status, 0);
  let r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', dir]);
  assert.equal(r.status, 0, r.stdout + r.stderr);

  // different: one character of a step
  const file = path.join(dir, 'fixture.feature');
  const original = readFileSync(file, 'utf8');
  writeFileSync(file, original.replace('Then the map zoom is 13 (±0.01)', 'Then the map zoom is 13 (±0.02)'));
  r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', dir]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /fixture\.feature:8: different from what the generator writes now/);
  // different: a scenario deleted from the copy, a tag removed, a trailing line added
  for (const changed of [original.replace(/\n@web @SITE-2[\s\S]*$/, '\n'), original.replace(' @case', ''), `${original}\n`]) {
    writeFileSync(file, changed);
    assert.equal(runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', dir]).status, 1);
  }
  writeFileSync(file, original);

  // missing
  rmSync(path.join(dir, 'second.feature'));
  r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', dir]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /second\.feature: missing/);
  writeFileSync(path.join(dir, 'second.feature'), readFileSync(file, 'utf8'));
  assert.equal(runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', dir]).status, 1);
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'web', '--out', dir]).status, 0);

  // extra
  writeFileSync(path.join(dir, 'third.feature'), 'Feature: third\n');
  r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', dir]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /third\.feature: extra/);
  rmSync(path.join(dir, 'third.feature'));

  // the copies of another platform are different copies
  assert.equal(runTool('scenario-check.mjs', ['--root', root, '--platform', 'android', '--dir', dir]).status, 1);
  // a directory that does not exist
  r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'web', '--dir', path.join(dir, 'nowhere')]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /the directory does not exist/);
  assert.equal(runTool('scenario-check.mjs', ['--root', root, '--platform', 'web']).status, 2);
});

test('scenario-check.mjs fails when a spec changed after its copy was made', () => {
  const root = makeRoot({ specs: { fixture: VALID } });
  const dir = tmp();
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'ios', '--out', dir]).status, 0);
  writeFileSync(path.join(root, 'openspec', 'specs', 'fixture', 'spec.md'), replaceOnce(VALID, 'THEN `#offline-page` is shown', 'THEN `#offline-title` is shown'));
  const r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'ios', '--dir', dir]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /copy:      "Then `#offline-page` is shown"\n    generator: "Then `#offline-title` is shown"/);
});

test('scenario-check.mjs fails on the lint\'s findings, also with matching copies', () => {
  const root = makeRoot({ specs: { fixture: VALID } });
  const dir = tmp();
  assert.equal(runTool('generate.mjs', ['--root', root, '--platform', 'ios', '--out', dir]).status, 0);
  // a duplicate scenario name, a step that matches no pattern, a tag line not as 2.3 says (2.7)
  for (const [from, to] of [
    ['#### Scenario: The Offline maps entry opens its page', '#### Scenario: The sun position at Interlaken at noon on 21 December'],
    ['- THEN `#offline-page` is shown', '- THEN the offline page is there'],
    ['#### Scenario: The Offline maps entry opens its page\n@android @ios', '#### Scenario: The Offline maps entry opens its page\n@ios @android'],
  ]) {
    writeFileSync(path.join(root, 'openspec', 'specs', 'fixture', 'spec.md'), replaceOnce(VALID, from, to));
    const r = runTool('scenario-check.mjs', ['--root', root, '--platform', 'ios', '--dir', dir]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /[1-9]\d* lint finding/);
  }
});

test('manual-checks.mjs writes docs/manual-checks.md and --check fails when it differs', () => {
  const root = makeRoot({ specs: { fixture: VALID } });
  const file = path.join(root, 'docs', 'manual-checks.md');
  let r = runTool('manual-checks.mjs', ['--root', root, '--check']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /missing/);
  r = runTool('manual-checks.mjs', ['--root', root]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const text = readFileSync(file, 'utf8');
  assert.equal(text, readFileSync(path.join(HERE, 'fixtures', 'expected', 'manual-checks.md'), 'utf8'));
  assert.match(text, /^\| fixture \| REG-2 Offline maps page \| the Offline maps page opens within 100 ms \| Android \|$/m);
  assert.match(text, /^GIVEN the reference phone of BUDGET-1\nWHEN the user opens `Offline maps` from `Settings`\nTHEN the page is shown within 100 ms$/m);
  assert.equal(runTool('manual-checks.mjs', ['--root', root, '--check']).status, 0);

  // the file changed by hand
  writeFileSync(file, text.replace('| Android |', '| Android, iOS |'));
  assert.equal(runTool('manual-checks.mjs', ['--root', root, '--check']).status, 1);
  writeFileSync(file, text);
  // the specs changed: a step of the check, its platforms, a new check, a check removed
  const spec = path.join(root, 'openspec', 'specs', 'fixture', 'spec.md');
  const changes = [
    replaceOnce(VALID, '- THEN the page is shown within 100 ms', '- THEN the page is shown within 200 ms'),
    replaceOnce(VALID, 'opens within 100 ms\n@android', 'opens within 100 ms\n@android @ios'),
    VALID.concat('\n#### Scenario: Manual check: the website has no such page\n@web\n- GIVEN a browser\n- WHEN the user opens the settings\n- THEN no entry `Offline maps` is shown\n'),
    VALID.replace(/#### Scenario: Manual check:[\s\S]*?\n\n/, ''),
  ];
  for (const changed of changes) {
    writeFileSync(spec, changed);
    r = runTool('manual-checks.mjs', ['--root', root, '--check']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /differs from the manual checks/);
  }
  // specs without a manual check
  r = runTool('manual-checks.mjs', ['--root', root]);
  assert.equal(r.status, 0);
  assert.match(readFileSync(file, 'utf8'), /The specs hold no manual check\./);
  // lint findings: nothing is written
  writeFileSync(spec, replaceOnce(VALID, '@android @ios\n', '@ios @android\n'));
  assert.equal(runTool('manual-checks.mjs', ['--root', root]).status, 1);
  assert.match(readFileSync(file, 'utf8'), /The specs hold no manual check\./);
});

test('a device scenario uses a device step, or is the first scenario of a rule without one (STEPS.md 4.8)', () => {
  const step = (number, deviceOn = []) => ({ keyword: 'GIVEN', text: `step ${number}`, table: [], match: { number, deviceOn } });
  const scenario = (name, id, steps, more = {}) => ({
    name, requirement: { id, name: `${id} Rule` }, kind: 'behaviour', platforms: ['android', 'web'], generatedTags: [`@${id}`], caseName: null, line: 1, steps, ...more,
  });
  const specs = [
    {
      capability: 'a', file: 'a.md',
      scenarios: [
        scenario('plain, first of its rule', 'ONE-1', [step(51)]),
        scenario('plain, second of its rule', 'ONE-1', [step(51)]),
        scenario('plain, beside a device scenario', 'TWO-1', [step(51)]),
        scenario('with a device step', 'TWO-1', [step(51), step(44, ['android'])]),
        scenario('timing, with a device step', 'SIX-1', [step(44, ['android'])], { generatedTags: ['@SIX-1', '@timing'] }),
        scenario('plain, after a timing scenario', 'SIX-1', [step(51)]),
        scenario('a case', 'THREE-1', [step(199)], { kind: 'case', caseName: 'ref-1', generatedTags: ['@THREE-1', '@case'] }),
        scenario('a manual check', 'FOUR-1', [{ keyword: 'GIVEN', text: 'x', table: [], match: null }], { kind: 'manual', generatedTags: [] }),
        scenario('another platform, first of its rule', 'FIVE-1', [step(51)], { platforms: ['web'] }),
        scenario('this platform, second of its rule', 'FIVE-1', [step(51)]),
        scenario('a device step of this platform on another platform', 'SEVEN-1', [step(44, ['android'])], { platforms: ['web'] }),
      ],
    },
  ];
  const device = Object.fromEntries(listing(specs).map((s) => [s.name, s.device]));
  assert.deepEqual(device, {
    'plain, first of its rule': ['android'],
    'plain, second of its rule': [],
    'plain, beside a device scenario': [],
    'with a device step': ['android'],
    'timing, with a device step': [],
    'plain, after a timing scenario': ['android'],
    'a case': [],
    'a manual check': [],
    'another platform, first of its rule': [],
    'this platform, second of its rule': ['android'],
    'a device step of this platform on another platform': [],
  });
});

test('list.mjs lists every scenario, and filters by platform, rule id, kind, capability and name', () => {
  const root = makeRoot({ specs: { fixture: VALID } });
  const list = (...args) => {
    const r = runTool('list.mjs', ['--root', root, ...args]);
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const all = list();
  assert.equal(all.length, 8);
  assert.deepEqual(all[2], {
    capability: 'fixture',
    name: 'A narrow window on the Android emulator shows the compact layout',
    requirement: 'VIEW-6 Map',
    ruleId: 'VIEW-6',
    kind: 'behaviour',
    platforms: ['android'],
    tags: ['@android'],
    generatedTags: ['@android', '@VIEW-6', '@android-10', '@window-360x640', '@emulator'],
    featureFile: 'fixture.feature',
    case: null,
    stepNumbers: [211, 44, 51, 128],
    steps: [
      { keyword: 'GIVEN', text: 'the device runs Android 10', step: 211, table: [] },
      { keyword: 'AND', text: 'the window is 360 × 640 pt', step: 44, table: [] },
      { keyword: 'AND', text: 'the app is launched', step: 51, table: [] },
      { keyword: 'THEN', text: 'the compact layout is shown', step: 128, table: [] },
    ],
    device: ['android'],
    file: 'openspec/specs/fixture/spec.md',
    line: 28,
  });
  // a device step (211, 44, 128); REG-2 has no scenario with one, so its first scenario is one (STEPS.md 4.8)
  assert.deepEqual(all.map((s) => s.device), [[], [], ['android'], [], [], ['android'], [], []]);
  assert.deepEqual(all.map((s) => s.kind), ['behaviour', 'behaviour', 'behaviour', 'case', 'behaviour', 'behaviour', 'manual', 'behaviour']);
  assert.equal(all[3].case, 'ref-1');
  assert.deepEqual(all[6].generatedTags, []);
  assert.equal(all[6].featureFile, null);
  assert.deepEqual(all[6].stepNumbers, [null, null, null]);
  assert.deepEqual(all[1].steps[0].table, [['setting', 'value'], ['Details', 'expanded']]);
  assert.equal(list('--platform', 'web').length, 5);
  assert.equal(list('--platform', 'ios').length, 5);
  assert.equal(list('--platform', 'android').length, 7);
  assert.deepEqual(list('--rule', 'VIEW-6').map((s) => s.line), [13, 20, 28]);
  assert.deepEqual(list('--rule', 'REG-2', '--platform', 'ios').map((s) => s.name), ['The Offline maps entry opens its page']);
  assert.equal(list('--kind', 'manual').length, 1);
  assert.equal(list('--kind', 'case')[0].ruleId, 'SKY-1');
  assert.equal(list('--capability', 'other').length, 0);
  assert.equal(list('--name', 'The Offline maps entry opens its page').length, 1);
  assert.equal(runTool('list.mjs', ['--root', root, '--platform', 'linux']).status, 2);
  assert.equal(runTool('list.mjs', ['--root', root, '--rule', 'view6']).status, 2);
});

test('list.mjs lists nothing when the specs have lint findings', () => {
  const root = makeRoot({ specs: { fixture: replaceOnce(VALID, '@android @ios\n', '@ios @android\n') } });
  const r = runTool('list.mjs', ['--root', root]);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /\[tag-line\]/);
});
