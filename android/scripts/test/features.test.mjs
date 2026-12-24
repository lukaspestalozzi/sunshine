// The tests of features.mjs (design D6.2): a step without a row fails the compile, a step with two
// readings fails it, tables and captures arrive whole, and the compiled file holds what the Kotlin
// runner reads. They read the repository's own STEPS.md through the shared tools.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { addDevice, addShards, CompileError, compileAll, compileFeatures, compileStep, jvmSuite, lastFailed, MAX_SHARDS, parseFeature, structure, tableCells, tagInfo } from '../features.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
let tools;
let vocabulary;
before(async () => {
  tools = await import(pathToFileURL(path.join(ROOT, 'tools/spec/lib/steps-doc.mjs')).href);
  vocabulary = tools.loadVocabulary(ROOT);
});
const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const feature = (body) => `Feature: selftest-x\n\n${body}`;
const compile = (text) => compileFeatures(tools, vocabulary, [{ file: 'x.feature', ...parseFeature(text, 'x.feature') }]);

describe('the compile of one step', () => {
  it('fails a step that matches no row of section 6', () => {
    const r = compileStep(tools, vocabulary, 'the app does something no row says');
    assert.match(r.problem, /matches no step/);
    assert.throws(
      () => compile(feature('@android\nScenario: one\nGiven the app does something no row says\n')),
      (e) => e instanceof CompileError && /x\.feature:5: "the app does something no row says" matches no step/.test(e.message),
    );
  });

  it('fails a step that two rows match', () => {
    const fake = { matchStep: () => [{ step: vocabulary.steps[0], readings: [[]] }, { step: vocabulary.steps[1], readings: [[]] }] };
    const r = compileStep(fake, vocabulary, 'any text');
    assert.match(r.problem, /matches 2 steps \(1, 2\)/);
  });

  it('fails a step that one row matches in two readings', () => {
    const step = vocabulary.steps.find((s) => s.number === 3);
    const fake = { matchStep: () => [{ step, readings: [[{ type: 'duration', text: '1 s' }, { alt: 'pass' }], [{ type: 'duration', text: '1 s' }, { alt: 'passes' }]] }] };
    const r = compileStep(fake, vocabulary, '1 s pass');
    assert.match(r.problem, /matches step 3 in 2 readings/);
  });

  it('fails a step that Android does not have', () => {
    const r = compileStep(tools, vocabulary, 'the user reloads the page');
    assert.match(r.problem, /step 53 is not available on android/);
  });

  it('gives the step its number, settle flag and every capture in order', () => {
    const r = compileStep(tools, vocabulary, 'the user taps `OpenStreetMap` in `#attribution-map`');
    assert.equal(r.number, 79);
    assert.equal(r.settle, 'conditional');
    assert.deepEqual(r.args, [
      { type: 'target', text: '`OpenStreetMap`' },
      { type: 'target', text: '`#attribution-map`' },
    ]);
    assert.deepEqual(r.opts, [true]);
    const short = compileStep(tools, vocabulary, 'the user taps `#now-button`');
    assert.deepEqual(short.args, [{ type: 'target', text: '`#now-button`' }, null]);
    assert.deepEqual(short.opts, [false]);
  });

  it('keeps the alternative written and an optional part that is left out', () => {
    const r = compileStep(tools, vocabulary, '`#offline-notice` is not shown');
    assert.equal(r.number, 100);
    assert.deepEqual(r.opts, [true]);
    const shown = compileStep(tools, vocabulary, '`#offline-notice` is shown');
    assert.deepEqual(shown.opts, [false]);
    const passes = compileStep(tools, vocabulary, '1 s passes');
    assert.deepEqual(passes.alts, ['passes']);
    assert.deepEqual(passes.args, [{ type: 'duration', text: '1 s' }]);
    assert.equal(passes.settle, 'never');
    assert.equal(passes.advances, true);
    const launch = compileStep(tools, vocabulary, 'the app is launched showing Interlaken at map zoom 12');
    assert.equal(launch.settle, 'always');
    assert.deepEqual(launch.args, [
      { type: 'position', text: 'Interlaken' },
      { type: 'zoom', text: '12' },
    ]);
    const tolerance = compileStep(tools, vocabulary, '`#selected-time` shows `12:00` with each time ±1 min');
    assert.deepEqual(tolerance.args, [
      { type: 'target', text: '`#selected-time`' },
      { type: 'text', text: '`12:00`' },
      { type: 'text-tolerance', text: 'with each time ±1 min' },
    ]);
  });

  it('lays a reading over nested optional parts and alternatives', () => {
    const step = vocabulary.steps.find((s) => s.number === 31);
    const reading = tools.matchStep(vocabulary, 'the location permission dialog is not shown')[0].readings[0];
    assert.deepEqual(structure(step.nodes, reading), { args: [null], alts: ['location'], opts: [true, false] });
  });
});

describe('a feature file', () => {
  it('arrives with its tables whole, cells unescaped, and its captures', () => {
    const compiled = compile(
      feature(
        [
          '@android @ios @web @STATE-4',
          'Scenario: Tables arrive whole',
          'Given the stored settings are:',
          '| setting | value |',
          '| Start at | Last view |',
          '| Last view | 46.6863° N, 7.8632° E at map zoom 12 |',
          'And the app is launched',
          'Then `#coordinates-text` shows `a \\| b`',
          '',
        ].join('\n'),
      ),
    );
    assert.equal(compiled.length, 1);
    const [sc] = compiled;
    assert.equal(sc.id, 'selftest-x: Tables arrive whole');
    assert.equal(sc.capability, 'selftest-x');
    assert.equal(sc.rule, 'STATE-4');
    assert.deepEqual(sc.steps[0].table, [
      ['setting', 'value'],
      ['Start at', 'Last view'],
      ['Last view', '46.6863° N, 7.8632° E at map zoom 12'],
    ]);
    assert.equal(sc.steps[0].number, 33);
    assert.deepEqual(sc.steps.map((s) => [s.index, s.keyword, s.number]), [
      [1, 'Given', 33],
      [2, 'And', 51],
      [3, 'Then', 102],
    ]);
    assert.equal(sc.steps[2].text, '`#coordinates-text` shows `a \\| b`');
    assert.deepEqual(sc.steps[2].args[1], { type: 'text', text: '`a \\| b`' });
  });

  it('fails a table step without its table, and a step with a table it does not take', () => {
    assert.throws(() => compile(feature('@android\nScenario: one\nGiven the stored settings are:\n')), /step 33 takes a data table and has none/);
    assert.throws(() => compile(feature('@android\nScenario: one\nGiven the app is launched\n| a |\n')), /step 51 takes no data table and has one/);
  });

  it('reads the self-test\'s expected sentence and its tags', () => {
    const [sc] = compile(feature('  # fails with: expected `x`\n  @android @fails-at-2 @stage-empty\n  Scenario: one\n    Given the app is launched\n    Then `#map` is shown\n'));
    assert.equal(sc.failsWith, 'expected `x`');
    assert.deepEqual(sc.tags, ['@android', '@fails-at-2', '@stage-empty']);
  });

  it('refuses what it cannot read', () => {
    assert.throws(() => parseFeature('Feature: f\n@a\nScenario: s\nGiven x\nnonsense here\n', 'f.feature'), /f\.feature:5: cannot read "nonsense here"/);
    assert.throws(() => parseFeature('Feature: f\nScenario: s\nGiven x\n', 'f.feature'), /has no tag line/);
    assert.throws(() => parseFeature('Feature: f\n@a\nScenario: s\nGiven x\n@a\nScenario: s\nGiven x\n', 'f.feature'), /used twice/);
    assert.throws(() => parseFeature('@a\nScenario: s\nGiven x\n', 'f.feature'), /no Feature line/);
  });

  it('splits table lines as the shared Markdown reader does', () => {
    assert.deepEqual(tableCells('| a | b \\| c |'), ['a', 'b | c']);
    assert.equal(tableCells('| a | b'), null);
  });
});

describe('the tags and the suites', () => {
  it('reads the rule and the kinds from the tags', () => {
    assert.deepEqual(tagInfo(['@android', '@ios', '@VIEW-5', '@timing']), { rule: 'VIEW-5', isCase: false, timing: true, emulator: false });
    assert.equal(jvmSuite({ emulator: true, isCase: false, timing: false }), null);
    assert.equal(jvmSuite({ emulator: false, isCase: true, timing: false }), 'cases');
    assert.equal(jvmSuite({ emulator: false, isCase: false, timing: true }), 'timing');
    assert.equal(jvmSuite({ emulator: false, isCase: false, timing: false }), 'scenarios');
  });

  it('gives every scenario of the JVM suite one shard for each count of shards', () => {
    const scenarios = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, emulator: false, isCase: false, timing: false }));
    scenarios.push({ id: 'emu', emulator: true, isCase: false, timing: false });
    addShards(scenarios, { a: 10 });
    for (const s of scenarios.slice(0, 5)) {
      assert.equal(s.jvmShards.length, MAX_SHARDS);
      s.jvmShards.forEach((shard, i) => assert.ok(shard >= 1 && shard <= i + 1));
    }
    assert.equal(scenarios[5].jvmShards, null);
  });
});

describe('the whole compile', () => {
  it('writes the scenarios and the self-test of a folder, with the Android steps', async () => {
    const android = mkdtempSync(path.join(tmpdir(), 'features-'));
    temps.push(android);
    mkdirSync(path.join(android, 'harness/src/main/assets/selftest'), { recursive: true });
    writeFileSync(
      path.join(android, 'harness/src/main/assets/selftest/one.feature'),
      'Feature: selftest-one\n\n@android\nScenario: The app launches\nGiven the app is launched\nThen `#map` is shown\n',
    );
    const lines = [];
    const counts = await compileAll({ root: ROOT, android, log: (l) => lines.push(l) });
    assert.equal(counts.selftest, 1);
    assert.ok(counts.scenarios > 1000);
    const compiled = JSON.parse(readFileSync(path.join(android, 'build/scenarios.json'), 'utf8'));
    assert.equal(compiled.format, 1);
    assert.equal(compiled.platform, 'android');
    assert.match(compiled.commit, /^[0-9a-f]{40}$/);
    assert.match(compiled.runId, /^[0-9a-f-]{36}$/);
    assert.equal(compiled.vocabulary.steps.length, vocabulary.steps.filter((s) => s.on.includes('android')).length);
    assert.ok(compiled.vocabulary.steps.some((s) => s.number === 30 && s.needsEmulator));
    const ids = new Set(compiled.scenarios.map((s) => s.id));
    assert.equal(ids.size, compiled.scenarios.length);
    for (const s of compiled.scenarios) {
      assert.ok(s.tags.includes('@android'), s.id);
      for (const st of s.steps) assert.ok(Number.isInteger(st.number), `${s.id}: ${st.text}`);
      if (jvmSuite(s) === 'scenarios') assert.equal(s.jvmShards.length, MAX_SHARDS);
    }
    // the device scenarios of STEPS.md 4.8, as the shared listing computes them (change test-tiers)
    const device = compiled.scenarios.filter((s) => s.device);
    assert.equal(device.length, 433);
    for (const s of compiled.scenarios) assert.equal(typeof s.device, 'boolean', s.id);
    assert.ok(device.every((s) => !s.isCase && !s.timing));
    assert.ok(compiled.scenarios.filter((s) => s.emulator && !s.timing && !s.isCase).every((s) => s.device));
    const selftest = JSON.parse(readFileSync(path.join(android, 'build/selftest.json'), 'utf8'));
    assert.ok(selftest.scenarios.every((s) => !('device' in s)));
    assert.equal(selftest.runId, compiled.runId);
    assert.deepEqual(
      selftest.scenarios[0].steps.map((s) => s.number),
      [51, 100],
    );
    const again = await compileAll({ root: ROOT, android, log: () => {} });
    assert.equal(again.scenarios, counts.scenarios);
    assert.notEqual(JSON.parse(readFileSync(path.join(android, 'build/scenarios.json'), 'utf8')).runId, compiled.runId);
  });
});

describe('the device scenarios (STEPS.md 4.8)', () => {
  const compiled = () => [
    { id: 'map-view: A', capability: 'map-view', name: 'A' },
    { id: 'map-view: B', capability: 'map-view', name: 'B' },
  ];
  it('copies from the shared listing whether Android\'s device run must hold the scenario', () => {
    const scenarios = compiled();
    addDevice(scenarios, [
      { capability: 'map-view', name: 'A', device: ['android'] },
      { capability: 'map-view', name: 'B', device: ['ios'] },
      { capability: 'other', name: 'A', device: [] },
    ]);
    assert.deepEqual(
      scenarios.map((s) => s.device),
      [true, false],
    );
  });
  it('fails for a compiled scenario that the listing does not hold, and for a listing without the property', () => {
    assert.throws(() => addDevice(compiled(), [{ capability: 'map-view', name: 'A', device: [] }]), (e) => e instanceof CompileError && /map-view: B: the listing of tools\/spec does not hold the scenario/.test(e.message));
    assert.throws(
      () => addDevice(compiled(), [{ capability: 'map-view', name: 'A', device: [] }, { capability: 'map-view', name: 'B' }]),
      (e) => e instanceof CompileError && /map-view: B: the listing of tools\/spec does not say whether it is a device scenario/.test(e.message),
    );
  });
});

describe('the failed scenarios of the last parts (--failed)', () => {
  it('reads the failed entries of each JVM part and of the self-test, by part', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'last-failed-'));
    temps.push(dir);
    const part = (scenarios) => JSON.stringify({ format: 1, platform: 'android', commit: 'a'.repeat(40), parts: ['x'], scenarios, cases: [] });
    writeFileSync(
      path.join(dir, 'jvm-shard-2.json'),
      part([
        { capability: 'map-screen', name: 'A', result: 'failed', durationMs: 1, failedStep: { index: 1, text: 't', message: 'm' } },
        { capability: 'map-screen', name: 'B', result: 'passed', durationMs: 1 },
      ]),
    );
    writeFileSync(path.join(dir, 'selftest.json'), part([]));
    writeFileSync(path.join(dir, 'jvm.json'), '{ not json');
    writeFileSync(path.join(dir, 'cases.json'), part([{ capability: 'c', name: 'n', result: 'failed', durationMs: 1, failedStep: { index: 3, text: 't', message: 'm' } }]));
    assert.deepEqual(lastFailed(dir), { jvm: [], 'jvm-shard-2': ['map-screen: A'], selftest: [] });
  });

  it('holds nothing without a reports folder', () => {
    assert.deepEqual(lastFailed(path.join(tmpdir(), 'no-such-reports-folder-x')), {});
  });
});
