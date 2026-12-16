// The tests of emulator-run.mjs (design D6.3, D7, DX-2): the options, the profiles and the
// selection, the plan of CI's jobs, the instrumentation's output as AndroidJUnitRunner prints it,
// the failure of a dead process, the artifacts' folder, the part; then whole runs against a fake
// `adb` on the PATH that plays recorded outputs (fixtures/fake-adb.mjs, fixtures/emulator/). No
// device and no emulator.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CONFIG,
  crashOf,
  eventsOf,
  filesToPush,
  findAdb,
  fnv1a,
  instrumentCommand,
  junitOf,
  lastFailed,
  outcomeOf,
  Part,
  parseArgs,
  parseInstrumentation,
  partName,
  partObject,
  plan,
  profileOf,
  readConfig,
  resetCommands,
  scenarioArg,
  select,
  setsOf,
  shQuote,
  slug,
  tilesOf,
  UsageError,
  windowOf,
} from '../emulator-run.mjs';

const SCRIPT = fileURLToPath(new URL('../emulator-run.mjs', import.meta.url));
const FAKE_ADB = fileURLToPath(new URL('./fixtures/fake-adb.mjs', import.meta.url));
const RECORDED = fileURLToPath(new URL('./fixtures/emulator/', import.meta.url));
const COMMIT = 'a'.repeat(40);
const temps = [];
const temp = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'emulator-run-'));
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const config = readConfig(CONFIG);

/** A compiled scenario as android/build/scenarios.json holds it. */
function scenario(capability, name, { tags = [], isCase = false, timing = false, emulator = false, steps = 3, sets = null } = {}) {
  return {
    id: `${capability}: ${name}`,
    capability,
    name,
    tags: ['@android', '@ios', ...tags],
    file: `build/features/${capability}.feature`,
    line: 3,
    rule: 'X-1',
    isCase,
    timing,
    emulator,
    failsWith: null,
    jvmShards: null,
    steps: Array.from({ length: steps }, (_, i) => ({
      index: i + 1,
      keyword: i === 0 ? 'Given' : 'Then',
      text: i === 0 && sets ? `the terrain is the pinned tile set ${sets}` : `step ${i + 1} of ${name}`,
      number: i === 0 && sets ? 22 : 100 + i,
      args: i === 0 && sets ? [{ type: 'sets', text: sets }] : [],
    })),
  };
}

const SCENARIOS = [
  scenario('map-screen', 'The map opens', { tags: ['@MAP-1'] }),
  scenario('map-screen', 'A pinch zooms', { tags: ['@MAP-2'], sets: '`T-INT` and `T-INT-O`' }),
  scenario('map-screen', 'A small window', { tags: ['@MAP-2', '@window-375x667'] }),
  scenario('timing', 'The overlay is fast', { tags: ['@BUDGET-2'], timing: true }),
  scenario('earth', 'A case', { tags: ['@EARTH-3', '@case'], isCase: true }),
  scenario('platform', 'Android 10 works', { tags: ['@PLAT-1', '@android-10'] }),
  scenario('platform', 'Without Play services', { tags: ['@PLAT-2', '@no-play-services'] }),
  scenario('notifications', 'The dialog shows', { tags: ['@NOTE-1', '@emulator'], emulator: true }),
];

describe('the options', () => {
  it('reads the shard, the profile and the flags', () => {
    const o = parseArgs(['--shard', '2/10', '--profile', 'android-10', '--dry-run']);
    assert.deepEqual(o.shard, { n: 2, m: 10 });
    assert.equal(o.profile, 'android-10');
    assert.equal(o.dryRun, true);
    assert.equal(parseArgs([]).profile, 'default');
  });

  it('refuses what does not go together', () => {
    assert.throws(() => parseArgs(['--selftest', '--cases']), UsageError);
    assert.throws(() => parseArgs(['--timing', '--selftest']), UsageError);
    assert.throws(() => parseArgs(['--complete']), /--selftest/);
    assert.throws(() => parseArgs(['--case', 'ref-1']), /--cases/);
    assert.throws(() => parseArgs(['--cases', '--rule', 'TERR-5']), UsageError);
    assert.throws(() => parseArgs(['--append']), /--part/);
    assert.throws(() => parseArgs(['--rule', 'terr5']), /rule id/);
    assert.throws(() => parseArgs(['--shard', '3/2']), UsageError);
    assert.throws(() => parseArgs(['--part', 'Shard 1']), UsageError);
    assert.throws(() => parseArgs(['--name']), /needs a value/);
    assert.throws(() => parseArgs(['--what']), /unknown/);
  });

  it('names the part of each run', () => {
    assert.equal(partName(parseArgs(['--shard', '3/10'])), 'shard-3');
    assert.equal(partName(parseArgs(['--timing'])), 'timing');
    assert.equal(partName(parseArgs(['--profile', 'no-play'])), 'device-no-play');
    assert.equal(partName(parseArgs(['--rule', 'MAP-1'])), 'targeted');
    assert.equal(partName(parseArgs(['--failed'])), 'targeted');
    assert.equal(partName(parseArgs(['--selftest'])), 'emulator-selftest');
    assert.equal(partName(parseArgs(['--cases'])), 'device-cases');
    assert.equal(partName(parseArgs(['--profile', 'android-10', '--part', 'shard-11', '--append'])), 'shard-11');
    assert.equal(partName(parseArgs([])), 'emulator');
  });
});

describe('the profiles', () => {
  it('pins the images of design D6.3 and ten shards in one place', () => {
    assert.equal(config.shards, 10);
    assert.equal(config.scenarioLimitS, 300);
    assert.equal(config.profiles.default.image, 'system-images;android-37.0;google_apis;x86_64');
    assert.deepEqual(config.profiles.default.screen, { widthPx: 800, heightPx: 1700, dpi: 320 });
    assert.equal(config.profiles.default.ramMb, 4096);
    assert.equal(config.profiles['android-10'].image, 'system-images;android-29;google_apis;x86_64');
    assert.equal(config.profiles['android-12'].image, 'system-images;android-31;google_apis;x86_64');
    assert.equal(config.profiles['android-13'].image, 'system-images;android-33;google_apis;x86_64');
    assert.equal(config.profiles['no-play'].image, 'system-images;android-37.0;default;x86_64');
    assert.equal(config.profiles['no-play'].playServices, false);
  });

  it('refuses a configuration that is not one', () => {
    const dir = temp();
    const file = path.join(dir, 'images.json');
    const bad = structuredClone(config);
    bad.shards = 0;
    bad.profiles['android-12'].deviceTags = ['@android-10'];
    bad.profiles.default.image = 'android-37';
    writeFileSync(file, JSON.stringify(bad));
    assert.throws(() => readConfig(file), /shards[\s\S]*image[\s\S]*same device tags/);
  });

  it('picks the profile by the device tags, exactly', () => {
    const by = (name) => profileOf(SCENARIOS.find((s) => s.name === name), config);
    assert.equal(by('The map opens'), 'default');
    assert.equal(by('A small window'), 'default');
    assert.equal(by('Android 10 works'), 'android-10');
    assert.equal(by('Without Play services'), 'no-play');
    assert.throws(() => profileOf(scenario('x', 'both', { tags: ['@android-10', '@no-play-services'] }), config), /no profile/);
    assert.throws(() => profileOf(scenario('x', 'eleven', { tags: ['@android-11'] }), config), /no profile/);
  });

  it('reads the window of a @window tag', () => {
    assert.deepEqual(windowOf(SCENARIOS[2]), { widthPt: 375, heightPt: 667 });
    assert.equal(windowOf(SCENARIOS[0]), null);
    assert.throws(() => windowOf(scenario('x', 'y', { tags: ['@window-wide'] })), /@window-<w>x<h>/);
  });
});

describe('the selection', () => {
  const ids = (r) => r.chosen.map((s) => s.name);

  it('runs on default every scenario without a device tag, but the cases and the timing ones', () => {
    const r = select(SCENARIOS, parseArgs([]), config);
    assert.deepEqual(ids(r), ['The map opens', 'A pinch zooms', 'A small window', 'The dialog shows']);
    assert.deepEqual(
      r.elsewhere.map((s) => s.name),
      ['Android 10 works', 'Without Play services'],
    );
  });

  it('runs the timing scenarios with --timing and a profile its own', () => {
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--timing']), config)), ['The overlay is fast']);
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--profile', 'android-10']), config)), ['Android 10 works']);
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--profile', 'android-13']), config)), []);
  });

  it('selects by rule, name, capability and the last failures, timing ones included', () => {
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--rule', 'MAP-2']), config)), ['A pinch zooms', 'A small window']);
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--name', 'The map opens']), config)), ['The map opens']);
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--name', 'timing: The overlay is fast']), config)), ['The overlay is fast']);
    assert.deepEqual(ids(select(SCENARIOS, parseArgs(['--capability', 'timing']), config)), ['The overlay is fast']);
    const failed = new Set(['map-screen: A small window', 'platform: Android 10 works']);
    const r = select(SCENARIOS, parseArgs(['--failed']), config, { failed });
    assert.deepEqual(ids(r), ['A small window']);
    assert.deepEqual(
      r.elsewhere.map((s) => s.name),
      ['Android 10 works'],
    );
    const cases = select(SCENARIOS, parseArgs(['--rule', 'EARTH-3']), config);
    assert.deepEqual(ids(cases), []);
    assert.equal(cases.cases.length, 1);
  });

  it('splits the scenarios into shards that hold each once', () => {
    const many = Array.from({ length: 53 }, (_, i) => scenario('cap', `s${i}`));
    for (const m of [1, 3, 10, 60]) {
      const all = [];
      for (let n = 1; n <= m; n++) all.push(...ids(select(many, parseArgs(['--shard', `${n}/${m}`]), config)));
      assert.deepEqual([...all].sort(), many.map((s) => s.name).sort(), `${m} shards`);
    }
  });

  it('plans the jobs of CI from the number of shards, and finds a scenario that no job runs', () => {
    const p = plan(SCENARIOS, config);
    assert.deepEqual(p.shards, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(p.devicesPart, 'shard-11');
    assert.deepEqual(p.deviceProfiles, ['android-10', 'no-play']);
    assert.deepEqual(p.jobs, { shards: 4, timing: 1, devices: 2, cases: 1 });
    assert.deepEqual(p.problems, []);
    const odd = plan([...SCENARIOS, scenario('x', 'eleven', { tags: ['@android-11'] })], { ...config, shards: 4 });
    assert.equal(odd.devicesPart, 'shard-5');
    assert.match(odd.problems.join('\n'), /x: eleven: no profile/);
  });

  it('names the tile sets that the steps use', () => {
    assert.deepEqual(setsOf(SCENARIOS), ['T-INT', 'T-INT-O']);
  });

  it('reads the failed scenarios of the emulator parts only', () => {
    const dir = temp();
    writeFileSync(path.join(dir, 'shard-1.json'), JSON.stringify(partObject('shard-1', COMMIT, [{ capability: 'a', name: 'x', result: 'failed' }, { capability: 'a', name: 'y', result: 'passed' }])));
    writeFileSync(path.join(dir, 'device-no-play.json'), JSON.stringify(partObject('device-no-play', COMMIT, [{ capability: 'b', name: 'z', result: 'failed' }])));
    writeFileSync(path.join(dir, 'jvm.json'), JSON.stringify(partObject('jvm', COMMIT, [{ capability: 'c', name: 'j', result: 'failed' }])));
    writeFileSync(path.join(dir, 'timing.json'), '{ not json');
    assert.deepEqual([...lastFailed(dir)].sort(), ['a: x', 'b: z']);
  });
});

describe('the device commands', () => {
  it('quotes for the device shell only what is not plain', () => {
    assert.equal(shQuote('sunshine.root'), 'sunshine.root');
    assert.equal(shQuote("it's here"), `'it'\\''s here'`);
  });

  it('passes the scenario as base64url, the runner and the class', () => {
    const id = "map-screen: The map's “first” frame — 5 °";
    const command = instrumentCommand({ cls: 'sunshine.emulator.ScenarioOnDevice', suite: 'scenarios', scenarioId: id });
    assert.equal(Buffer.from(scenarioArg(id), 'base64url').toString('utf8'), id);
    assert.match(scenarioArg(id), /^[A-Za-z0-9_-]+$/);
    assert.equal(
      command,
      `am instrument -w -r --no-hidden-api-checks -e class sunshine.emulator.ScenarioOnDevice -e sunshine.root /data/local/tmp/sunshine -e sunshine.suite scenarios -e sunshine.scenario64 ${scenarioArg(id)} com.sunshine.app.test/sunshine.emulator.HarnessRunner`,
    );
    assert.match(instrumentCommand({ cls: 'C', extra: { 'sunshine.case': 'ref 1' } }), /-e sunshine.case 'ref 1' com\.sunshine/);
  });

  it('resets the window to the profile, or to the @window size at its density', () => {
    const resets = resetCommands(config.profiles.default, SCENARIOS[0]);
    assert.match(resets, /wm size reset/);
    assert.match(resets, /wm density reset/);
    assert.match(resets, /cmd uimode night no/);
    assert.match(resets, /settings put system font_scale 1\.0/);
    assert.match(resets, /cmd location set-location-enabled true/);
    assert.match(resets, /logcat -c/);
    assert.match(resetCommands(config.profiles.default, SCENARIOS[2]), /wm size 750x1334/);
    assert.match(resetCommands(config.profiles['android-10'], SCENARIOS[5]), /settings put secure location_mode 3/);
    assert.match(resets, /\|\| echo 'reset failed: the dark mode'/);
  });

  it('finds adb in $ADB, then on the PATH', () => {
    const dir = temp();
    writeFileSync(path.join(dir, 'adb'), '#!/bin/sh\n');
    chmodSync(path.join(dir, 'adb'), 0o755);
    assert.equal(findAdb({ ADB: '/x/adb', PATH: dir }), '/x/adb');
    assert.equal(findAdb({ PATH: `/nowhere${path.delimiter}${dir}` }), path.join(dir, 'adb'));
    assert.throws(() => findAdb({ PATH: '/nowhere', ANDROID_HOME: '/nowhere' }), /no adb/);
  });
});

/** A recorded output with the scenario's values in its placeholders. */
function recorded(file, s) {
  const j = (text) => JSON.stringify(text).slice(1, -1);
  return readFileSync(path.join(RECORDED, file), 'utf8')
    .replaceAll('{{id}}', j(s.id))
    .replaceAll('{{slug}}', slug(s))
    .replaceAll('{{capability}}', j(s.capability))
    .replaceAll('{{name}}', j(s.name))
    .replaceAll('{{step2}}', j(s.steps[1].text));
}

describe('the instrumentation output', () => {
  const s = SCENARIOS[1];

  it('reads the statuses, JUnit\'s end and the result of a passed scenario', () => {
    const parsed = parseInstrumentation(recorded('instrument-passed.txt', s));
    assert.equal(parsed.code, -1);
    assert.deepEqual(
      eventsOf(parsed).map((e) => e.event),
      ['started', 'step', 'step', 'entry'],
    );
    assert.deepEqual(junitOf(parsed), { outcome: 'passed', stack: '' });
    assert.deepEqual(outcomeOf(s, parsed), { capability: s.capability, name: s.name, result: 'passed', durationMs: 2345 });
  });

  it('keeps the device\'s entry of a failed step, and a stack over several lines', () => {
    const parsed = parseInstrumentation(recorded('instrument-failed.txt', s).replaceAll('\n', '\r\n'));
    const junit = junitOf(parsed);
    assert.equal(junit.outcome, 'failure');
    assert.match(junit.stack, /^java\.lang\.AssertionError: step 2[\s\S]*ScenarioOnDevice\.kt:80\)$/);
    const entry = outcomeOf(s, parsed);
    assert.equal(entry.result, 'failed');
    assert.deepEqual(entry.failedStep, { index: 2, text: s.steps[1].text, message: 'expected the text "Off", found "On"' });
  });

  it('names a dead process a failure at the step that ran last, with the crash of the log', () => {
    const parsed = parseInstrumentation(recorded('instrument-died.txt', s));
    assert.equal(parsed.result.shortMsg, 'Process crashed.');
    const crash = crashOf(readFileSync(path.join(RECORDED, 'logcat-crash.txt'), 'utf8'));
    assert.equal(crash, 'FATAL EXCEPTION: DefaultDispatcher-worker-2 | java.lang.IllegalStateException: the horizon has no cell | at sunshine.app.engine.Horizon.cell(Horizon.kt:42)');
    const entry = outcomeOf(s, parsed, { crash, elapsedMs: 777 });
    assert.deepEqual(entry, {
      capability: s.capability,
      name: s.name,
      result: 'failed',
      durationMs: 777,
      failedStep: { index: 2, text: s.steps[1].text, message: `the process died: ${crash}` },
    });
    assert.equal(outcomeOf(s, parsed).failedStep.message, 'the process died: Process crashed.');
    assert.equal(outcomeOf(s, parseInstrumentation('')).failedStep.index, 1);
    assert.match(outcomeOf(s, parseInstrumentation(''), { timedOut: true, limitS: 300 }).failedStep.message, /did not end within 300 s/);
  });

  it('counts a passed entry as failed when JUnit\'s test did not pass after it', () => {
    const text = recorded('instrument-passed.txt', s).replace('INSTRUMENTATION_STATUS: stream=.', 'INSTRUMENTATION_STATUS: stack=java.lang.IllegalStateException: the rule\'s teardown failed').replace('INSTRUMENTATION_STATUS_CODE: 0', 'INSTRUMENTATION_STATUS_CODE: -2');
    const entry = outcomeOf(s, parseInstrumentation(text));
    assert.equal(entry.result, 'failed');
    assert.equal(entry.failedStep.index, s.steps.length);
    assert.match(entry.failedStep.message, /passed, then its instrumentation failed: java\.lang\.IllegalStateException/);
    const cut = recorded('instrument-passed.txt', s).split('INSTRUMENTATION_STATUS: class=')[0] + recorded('instrument-passed.txt', s).split('\n').slice(17, 20).join('\n');
    assert.match(outcomeOf(s, parseInstrumentation(cut)).failedStep.message, /passed, then its instrumentation died/);
  });

  it('refuses the entry of another scenario', () => {
    const parsed = parseInstrumentation(recorded('instrument-passed.txt', SCENARIOS[0]));
    assert.match(outcomeOf(s, parsed).failedStep.message, /entry of "map-screen: The map opens"/);
  });

  it('reads an instrumentation that cannot start', () => {
    const parsed = parseInstrumentation(readFileSync(path.join(RECORDED, 'instrument-not-found.txt'), 'utf8'));
    assert.equal(parsed.failed, 'com.sunshine.app.test/sunshine.emulator.HarnessRunner');
    assert.equal(junitOf(parsed), null);
    assert.deepEqual(eventsOf(parsed), []);
  });

  it('finds a native crash and an ANR in the log, and nothing in a clean one', () => {
    assert.equal(crashOf('12-16 10:00:00.000  1  2 F libc    : Fatal signal 11 (SIGSEGV), code 1 in tid 2 (RenderThread)'), 'Fatal signal 11 (SIGSEGV), code 1 in tid 2 (RenderThread)');
    assert.equal(crashOf('12-16 10:00:00.000  1  2 E ActivityManager: ANR in com.sunshine.app (com.sunshine.app/sunshine.app.ui.MainActivity)'), 'ANR in com.sunshine.app (com.sunshine.app/sunshine.app.ui.MainActivity)');
    assert.equal(crashOf('12-16 10:00:00.000  1  2 I sunshine: fine'), null);
  });
});

describe('the artifacts\' folder', () => {
  it('is named as the harness names it (Artifacts.slug, FNV-1a of the id)', () => {
    assert.equal(fnv1a('').toString(16), 'cbf29ce484222325');
    assert.equal(fnv1a('a').toString(16), 'af63dc4c8601ec8c');
    // Computed by a Java port of Artifacts.slug and Seed.fnv1a (Kotlin's Long arithmetic).
    const golden = {
      'common-states: The headline, the altitude, the badge, the tape and the sun line show loading': 'common-states-the-headline-the-altitude-the-badge-the-tape-and-the-sun-line-show-8db506f9',
      "common-states: The notice disappears within 5 s of the network's return": 'common-states-the-notice-disappears-within-5-s-of-the-network-s-return-9c963015',
      'earth-and-coordinates: A ridge 1000 m above the observer, 5 km away at azimuth 180°, is seen at 11.29°': 'earth-and-coordinates-a-ridge-1000-m-above-the-observer-5-km-away-at-azimuth-180-1458da2b',
      'common-states: An unreadable last view and an unreadable custom cell fall back, and the custom step stays': 'common-states-an-unreadable-last-view-and-an-unreadable-custom-cell-fall-back-an-b88f5003',
    };
    for (const [id, want] of Object.entries(golden)) {
      const i = id.indexOf(': ');
      assert.equal(slug({ id, capability: id.slice(0, i), name: id.slice(i + 2) }), want);
    }
  });
});

describe('the part', () => {
  it('is the format of docs/test-report.md, sorted by capability and name', () => {
    const dir = temp();
    const part = new Part(path.join(dir, 'shard-2.json'), 'shard-2', COMMIT);
    part.add({ capability: 'b', name: 'x', result: 'passed', durationMs: 1 });
    part.add({ capability: 'a', name: 'z', result: 'passed', durationMs: 1 });
    part.add({ capability: 'a', name: 'B', result: 'passed', durationMs: 1 });
    part.write();
    const written = JSON.parse(readFileSync(part.file, 'utf8'));
    assert.deepEqual(Object.keys(written), ['format', 'platform', 'commit', 'parts', 'scenarios', 'cases']);
    assert.equal(written.format, 1);
    assert.equal(written.platform, 'android');
    assert.deepEqual(written.parts, ['shard-2']);
    assert.deepEqual(
      written.scenarios.map((s) => `${s.capability}: ${s.name}`),
      ['a: B', 'a: z', 'b: x'],
    );
    assert.throws(() => part.add({ capability: 'b', name: 'x', result: 'failed' }), /runs once/);
  });

  it('appends only to a part of the same commit', () => {
    const dir = temp();
    const file = path.join(dir, 'shard-11.json');
    const first = new Part(file, 'shard-11', COMMIT);
    first.add({ capability: 'a', name: 'one', result: 'passed', durationMs: 1 });
    first.write();
    const second = new Part(file, 'shard-11', COMMIT, { append: true });
    second.add({ capability: 'a', name: 'two', result: 'passed', durationMs: 1 });
    second.write();
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).scenarios.length, 2);
    assert.throws(() => new Part(file, 'shard-11', 'b'.repeat(40), { append: true }), /another|holds the commit/);
    assert.equal(new Part(file, 'shard-11', 'b'.repeat(40)).scenarios.size, 0);
  });
});

/** A repository as the run needs it: the compiled files, the APKs, the test data, the self-test's files. */
function repository({ scenarios = SCENARIOS, selftest = [] } = {}) {
  const root = temp();
  const write = (file, content) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  };
  const compiled = (source, list) => JSON.stringify({ format: 1, platform: 'android', source, commit: COMMIT, runId: 'run-1', scenarios: list });
  write('android/build/scenarios.json', compiled('features', scenarios));
  write('android/build/selftest.json', compiled('selftest', selftest));
  write('android/app/build/outputs/apk/release/app-release.apk', 'apk');
  write('android/app/build/outputs/apk/androidTest/release/app-release-androidTest.apk', 'test apk');
  write('android/harness/src/main/assets/selftest/stages/base.json', '{}');
  write('android/harness/src/main/assets/selftest/base.feature', 'Feature: selftest-base\n');
  write('spec/testdata/manifest.csv', 'z,x,y,status,bytes,sha256,sets\n12,1,1,200,3,x,T-INT T-LAU\n12,1,2,404,0,,T-INT\n12,2,2,200,3,x,T-RJU\n12,3,3,200,3,x,T-INT-O\n');
  write('spec/testdata/SETS.md', '# sets\n');
  write('spec/testdata/mapterhorn/12/1/1.webp', 'one');
  write('spec/testdata/mapterhorn/12/2/2.webp', 'two');
  write('spec/testdata/mapterhorn/12/3/3.webp', 'three');
  write('spec/cases/ref-1/case.toml', 'name = "ref-1"\n');
  return root;
}

describe('the files pushed', () => {
  it('are the compiled files, the test data\'s lists and the tiles of the sets named', () => {
    const root = repository();
    assert.deepEqual(tilesOf(root, ['T-INT']), ['spec/testdata/mapterhorn/12/1/1.webp']);
    assert.deepEqual(filesToPush(root, { mode: 'scenarios', sets: ['T-INT', 'T-INT-O'] }), [
      'android/build/scenarios.json',
      'android/build/selftest.json',
      'spec/testdata/SETS.md',
      'spec/testdata/manifest.csv',
      'spec/testdata/mapterhorn/12/1/1.webp',
      'spec/testdata/mapterhorn/12/3/3.webp',
    ]);
    assert.ok(filesToPush(root, { mode: 'selftest' }).includes('android/harness/src/main/assets/selftest/stages/base.json'));
    const cases = filesToPush(root, { mode: 'cases' });
    assert.ok(cases.includes('spec/cases/ref-1/case.toml'));
    assert.ok(cases.includes('spec/testdata/mapterhorn/12/2/2.webp'));
  });
});

/** Runs the script with the fake adb on the PATH; resolves { code, out, err, calls }. */
function runWithFakeAdb(root, args, rules, { path: withPath = true } = {}) {
  const bin = temp();
  writeFileSync(path.join(bin, 'adb'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_ADB}" "$@"\n`);
  chmodSync(path.join(bin, 'adb'), 0o755);
  const plan = path.join(bin, 'plan.json');
  const log = path.join(bin, 'calls.jsonl');
  writeFileSync(plan, JSON.stringify(rules));
  const env = { ...process.env, PATH: withPath ? `${bin}${path.delimiter}${process.env.PATH}` : process.env.PATH, FAKE_ADB_PLAN: plan, FAKE_ADB_LOG: log, ANDROID_HOME: '/nowhere', ANDROID_SDK_ROOT: '' };
  delete env.ADB;
  delete env.ANDROID_SERIAL;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, '--root', root, '--compiled', ...args], { env });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.stderr.on('data', (d) => {
      err += d;
    });
    child.on('close', (code) => {
      const calls = existsSync(log)
        ? readFileSync(log, 'utf8')
            .trim()
            .split('\n')
            .map((l) => JSON.parse(l))
        : [];
      resolve({ code, out, err, calls });
    });
  });
}

/** The rules of a booted default emulator. */
function bootedRules({ sdk = '37', gms = true } = {}) {
  return [
    { match: '^wait-for-device$', code: 0 },
    { match: '^shell getprop sys.boot_completed$', stdout: '1\n' },
    { match: '^shell getprop ro.build.version.sdk$', stdout: `${sdk}\n` },
    { match: '^shell getprop ro.product.model$', stdout: 'sdk_gphone64_x86_64\n' },
    { match: '^shell pm path com.google.android.gms$', stdout: gms ? 'package:/product/priv-app/PrebuiltGmsCore/PrebuiltGmsCore.apk\n' : '' },
    { match: '^uninstall ', stdout: 'Success\n' },
    { match: '^install -r -t ', stdout: 'Performing Streamed Install\nSuccess\n' },
    { match: '^shell pm clear com.sunshine.app$', stdout: 'Success\n' },
    { match: '^shell \\{ wm size', stdout: 'reset failed: the dark mode\n' },
  ];
}

const instrumentOf = (s) => `am instrument .*sunshine.scenario64 ${scenarioArg(s.id)} `;

describe('a run against a fake adb', { concurrency: true }, () => {
  it('runs each scenario in its own instrumentation and joins the device\'s entries into the part', async () => {
    const root = repository();
    const [opens, pinch, small] = SCENARIOS;
    const dialog = SCENARIOS[7];
    const write = (name, text) => {
      const file = path.join(root, name);
      writeFileSync(file, text);
      return file;
    };
    const rules = [
      ...bootedRules(),
      { match: instrumentOf(opens), stdoutFile: write('opens.txt', recorded('instrument-passed.txt', opens)) },
      { match: instrumentOf(pinch), stdoutFile: write('pinch.txt', recorded('instrument-failed.txt', pinch)) },
      { match: instrumentOf(small), stdoutFile: write('small.txt', recorded('instrument-died.txt', small)) },
      { match: instrumentOf(dialog), stdoutFile: write('dialog.txt', recorded('instrument-passed.txt', dialog)) },
      { match: '^logcat -d', stdoutFile: path.join(RECORDED, 'logcat-crash.txt') },
      { match: '^exec-out screencap -p$', stdout: 'PNG' },
      { match: `^pull .*/artifacts/${slug(pinch)} `, pullFiles: { 'failure.txt': 'failed at step 2', 'screenshot.png': 'png', 'tree.txt': 'tree' } },
    ];
    const r = await runWithFakeAdb(root, [], rules);
    assert.equal(r.code, 1, r.out + r.err);
    const part = JSON.parse(readFileSync(path.join(root, 'android/reports/emulator.json'), 'utf8'));
    assert.equal(part.commit, COMMIT);
    assert.deepEqual(part.parts, ['emulator']);
    assert.deepEqual(
      part.scenarios.map((s) => [s.capability, s.name, s.result]),
      [
        ['map-screen', 'A pinch zooms', 'failed'],
        ['map-screen', 'A small window', 'failed'],
        ['map-screen', 'The map opens', 'passed'],
        ['notifications', 'The dialog shows', 'passed'],
      ],
    );
    const pinchEntry = part.scenarios[0];
    assert.deepEqual(pinchEntry.failedStep, { index: 2, text: pinch.steps[1].text, message: 'expected the text "Off", found "On"' });
    const dir = `artifacts/${slug(pinch)}`;
    assert.deepEqual(pinchEntry.artifacts, [`${dir}/failure.txt`, `${dir}/instrumentation.txt`, `${dir}/logcat.txt`, `${dir}/screenshot.png`, `${dir}/tree.txt`]);
    assert.ok(existsSync(path.join(root, 'android/reports', dir, 'tree.txt')));
    const died = part.scenarios[1];
    assert.equal(died.failedStep.index, 2);
    assert.match(died.failedStep.message, /^the process died: FATAL EXCEPTION: DefaultDispatcher-worker-2 \| java\.lang\.IllegalStateException: the horizon has no cell/);
    const smallDir = path.join(root, 'android/reports/artifacts', slug(small));
    assert.deepEqual(readdirSync(smallDir).sort(), ['instrumentation.txt', 'logcat.txt', 'screenshot.png']);
    assert.match(readFileSync(path.join(smallDir, 'instrumentation.txt'), 'utf8'), /shortMsg=Process crashed\./);

    // The order of the device's commands: the device checked, the APKs installed, the files pushed,
    // then for each scenario pm clear, the resets and the instrumentation.
    const calls = r.calls.map((c) => c.join(' '));
    const first = (re) => calls.findIndex((c) => re.test(c));
    assert.ok(first(/^wait-for-device/) < first(/^uninstall com\.sunshine\.app\.test/));
    assert.ok(first(/^uninstall com\.sunshine\.app$/) < first(/^install .*app-release\.apk$/));
    assert.ok(first(/^install .*app-release\.apk$/) < first(/^install .*app-release-androidTest\.apk$/));
    assert.ok(first(/^install .*androidTest/) < first(/^push /));
    const pushCall = r.calls.find((c) => c[0] === 'push');
    assert.deepEqual(
      pushCall.slice(1).map((p) => p.replace(root, '<root>')),
      ['<root>/android/build/emulator-push/android', '<root>/android/build/emulator-push/spec', '/data/local/tmp/sunshine/'],
    );
    assert.ok(existsSync(path.join(root, 'android/build/emulator-push/spec/testdata/mapterhorn/12/3/3.webp')));
    assert.ok(!existsSync(path.join(root, 'android/build/emulator-push/spec/testdata/mapterhorn/12/2/2.webp')));
    const perScenario = calls.filter((c) => /^shell (pm clear|\{ wm size|am instrument)/.test(c)).map((c) => c.split(' ').slice(0, 3).join(' '));
    assert.deepEqual(perScenario, Array(4).fill(['shell pm clear', 'shell { wm', 'shell am instrument']).flat());
    assert.ok(calls.some((c) => c.includes('wm size 750x1334')));
    assert.match(r.err, /warning: map-screen: The map opens: reset failed: the dark mode/);
    assert.match(r.out, /\[3\/4\] FAILED map-screen: A small window/);
    assert.match(r.out, /emulator: 4 scenarios, 2 passed, 2 failed/);
    assert.match(readFileSync(path.join(root, 'android/reports/emulator/emulator.log'), 'utf8'), /===== map-screen: The map opens/);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(path.join(root, 'android/reports/emulator/emulator.timings.json'), 'utf8'))).length, 4);
  });

  it('stops a scenario at the real limit and names it so', async () => {
    const root = repository();
    const rules = [...bootedRules(), { match: 'am instrument', sleepMs: 4000, stdout: 'late' }, { match: '^exec-out screencap', stdout: 'PNG' }];
    const r = await runWithFakeAdb(root, ['--name', 'The map opens', '--limit-s', '1'], rules);
    assert.equal(r.code, 1);
    const part = JSON.parse(readFileSync(path.join(root, 'android/reports/targeted.json'), 'utf8'));
    assert.match(part.scenarios[0].failedStep.message, /did not end within 1 s of real time/);
    const calls = r.calls.map((c) => c.join(' '));
    assert.ok(calls.indexOf('exec-out screencap -p') < calls.indexOf('shell am force-stop com.sunshine.app'));
    assert.ok(existsSync(path.join(root, 'android/reports/artifacts', slug(SCENARIOS[0]), 'screenshot.png')));
  });

  it('stops at an instrumentation that cannot start', async () => {
    const root = repository();
    const rules = [...bootedRules(), { match: 'am instrument', stdoutFile: path.join(RECORDED, 'instrument-not-found.txt') }];
    const r = await runWithFakeAdb(root, ['--shard', '1/1'], rules);
    assert.equal(r.code, 1);
    assert.match(r.err, /the instrumentation did not start: INSTRUMENTATION_FAILED: com\.sunshine\.app\.test\/sunshine\.emulator\.HarnessRunner/);
    assert.equal(r.calls.filter((c) => c[1]?.startsWith('am instrument')).length, 1);
  });

  it('refuses a device that is not the profile\'s', async () => {
    const root = repository();
    const older = await runWithFakeAdb(root, [], bootedRules({ sdk: '33' }));
    assert.equal(older.code, 1);
    assert.match(older.err, /runs API 33, the profile default is API 37/);
    const noPlay = await runWithFakeAdb(root, ['--profile', 'no-play'], bootedRules());
    assert.equal(noPlay.code, 1);
    assert.match(noPlay.err, /has Google Play services, the profile no-play has none/);
    assert.ok(!noPlay.calls.some((c) => c[0] === 'install'));
  });

  it('writes the profiles of the job android-devices into one part with --append', async () => {
    const root = repository();
    const ten = SCENARIOS[5];
    const noPlay = SCENARIOS[6];
    const file = (name, s) => {
      writeFileSync(path.join(root, name), recorded('instrument-passed.txt', s));
      return path.join(root, name);
    };
    const a = await runWithFakeAdb(root, ['--profile', 'android-10', '--part', 'shard-11', '--append'], [...bootedRules({ sdk: '29' }), { match: instrumentOf(ten), stdoutFile: file('ten.txt', ten) }]);
    assert.equal(a.code, 0, a.out + a.err);
    const b = await runWithFakeAdb(root, ['--profile', 'no-play', '--part', 'shard-11', '--append'], [...bootedRules({ gms: false }), { match: instrumentOf(noPlay), stdoutFile: file('np.txt', noPlay) }]);
    assert.equal(b.code, 0, b.out + b.err);
    const part = JSON.parse(readFileSync(path.join(root, 'android/reports/shard-11.json'), 'utf8'));
    assert.deepEqual(
      part.scenarios.map((s) => `${s.name}: ${s.result}`),
      ['Android 10 works: passed', 'Without Play services: passed'],
    );
    assert.match(a.out, /note: 6 scenarios run on other profiles, 1 case scenarios with --cases/);
    const targeted = await runWithFakeAdb(root, ['--rule', 'PLAT-1', '--dry-run'], []);
    assert.match(targeted.out, /note: platform: Android 10 works runs on the profile android-10 \(--profile android-10\)/);
    assert.equal(targeted.code, 2);
    assert.match(targeted.err, /no scenario of the selection runs on the profile default/);
  });

  it('prints what would run without a device in a dry run', async () => {
    const root = repository();
    const r = await runWithFakeAdb(root, ['--dry-run', '--shard', '1/2'], [], { path: false });
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\[dry-run\] adb wait-for-device/);
    assert.match(r.out, /\[dry-run\] adb shell "am instrument -w -r --no-hidden-api-checks -e class sunshine\.emulator\.ScenarioOnDevice/);
    assert.match(r.out, /\[dry-run\] would run /);
    assert.match(r.out, /\[dry-run\] 2 scenarios would run into android\/reports\/shard-1\.json; nothing was written/);
    assert.ok(!existsSync(path.join(root, 'android/reports')));
    assert.deepEqual(r.calls, []);
  });

  it('runs the self-test, then the checks after the suite over its part and the steps that ran', async () => {
    const st = [scenario('selftest-base', 'Step 51 launches the stub', { tags: ['@stage-base'] }), scenario('selftest-base', 'Step 51 fails at a crash', { tags: ['@stage-launch-crash', '@fails-at-1'] })];
    const root = repository({ selftest: st });
    const out = (s, verdict, ran) => `${recorded('instrument-passed.txt', s).split('INSTRUMENTATION_STATUS: class=sunshine.emulator.ScenarioOnDevice\nINSTRUMENTATION_STATUS: current=1\nINSTRUMENTATION_STATUS: id=AndroidJUnitRunner\nINSTRUMENTATION_STATUS: numtests=1\nINSTRUMENTATION_STATUS: stream=.')[0]}INSTRUMENTATION_STATUS: sunshine.event=selftest\nINSTRUMENTATION_STATUS: sunshine.json=${JSON.stringify({ verdict, runId: 'run-1', ran })}\nINSTRUMENTATION_STATUS_CODE: 7\nINSTRUMENTATION_STATUS: test=scenario\nINSTRUMENTATION_STATUS_CODE: 0\nINSTRUMENTATION_CODE: -1\n`;
    writeFileSync(path.join(root, 'a.txt'), out(st[0], null, [51, 100]));
    writeFileSync(path.join(root, 'b.txt'), out(st[1], null, [51, 7]));
    writeFileSync(path.join(root, 'after.txt'), 'INSTRUMENTATION_STATUS: sunshine.event=afterAll\nINSTRUMENTATION_STATUS: sunshine.json={"problems":[]}\nINSTRUMENTATION_STATUS_CODE: 7\nINSTRUMENTATION_CODE: -1\n');
    const rules = [...bootedRules(), { match: 'sunshine.afterAll true', stdoutFile: path.join(root, 'after.txt') }, { match: instrumentOf(st[0]), stdoutFile: path.join(root, 'a.txt') }, { match: instrumentOf(st[1]), stdoutFile: path.join(root, 'b.txt') }];
    const r = await runWithFakeAdb(root, ['--selftest', '--complete'], rules);
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /self-test on the emulator: 2 scenarios as expected/);
    assert.equal(readFileSync(path.join(root, 'android/build/emulator-selftest/.selftest.steps'), 'utf8'), 'run-1\n7 51 100\n');
    const pushed = r.calls.filter((c) => c[0] === 'push').map((c) => c.at(-1));
    assert.deepEqual(pushed.slice(1), ['/data/local/tmp/sunshine/android/reports/selftest.json', '/data/local/tmp/sunshine/android/reports/.selftest.steps']);
    const afterAll = r.calls.find((c) => c.join(' ').includes('sunshine.afterAll')).join(' ');
    assert.match(afterAll, /-e sunshine.suite selftest -e sunshine.afterAll true -e sunshine.complete true/);
    assert.ok(r.calls.filter((c) => c.join(' ').includes('sunshine.scenario64')).every((c) => c.join(' ').includes('-e sunshine.suite selftest')));

    writeFileSync(path.join(root, 'b.txt'), out(st[1], 'failed at step 2, expected step 1', [51]));
    writeFileSync(path.join(root, 'after.txt'), 'INSTRUMENTATION_STATUS: sunshine.event=afterAll\nINSTRUMENTATION_STATUS: sunshine.json={"problems":["step 7 `x` has no definition"]}\nINSTRUMENTATION_STATUS_CODE: 7\nINSTRUMENTATION_CODE: -1\n');
    const bad = await runWithFakeAdb(root, ['--selftest'], rules);
    assert.equal(bad.code, 1);
    assert.match(bad.out, /selftest-base: Step 51 fails at a crash: failed at step 2, expected step 1/);
    assert.match(bad.out, /step 7 `x` has no definition/);
  });

  it('runs the cases in one instrumentation and fails the case during which the process died', async () => {
    const root = repository();
    spawnSync('git', ['init', '-q'], { cwd: root });
    spawnSync('git', ['-c', 'user.email=t@example.invalid', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'x'], { cwd: root });
    const commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    const listing = [
      { capability: 'earth', name: 'A case', case: 'ref-1' },
      { capability: 'earth', name: 'Another', case: 'ref-2' },
    ];
    writeFileSync(path.join(root, 'android/build/case-scenarios.json'), JSON.stringify(listing));
    const status = (event, value) => `INSTRUMENTATION_STATUS: sunshine.event=${event}\nINSTRUMENTATION_STATUS: sunshine.json=${JSON.stringify(value)}\nINSTRUMENTATION_STATUS_CODE: 7\n`;
    writeFileSync(
      path.join(root, 'cases.txt'),
      status('caseStarted', { name: 'ref-1' }) +
        status('case', { name: 'ref-1', result: 'passed', durationMs: 12 }) +
        status('entry', { capability: 'earth', name: 'A case', result: 'passed', durationMs: 12 }) +
        status('caseStarted', { name: 'ref-2' }) +
        'INSTRUMENTATION_RESULT: shortMsg=Process crashed.\nINSTRUMENTATION_CODE: 0\n',
    );
    const rules = [...bootedRules(), { match: 'CasesOnDevice', stdoutFile: path.join(root, 'cases.txt') }, { match: '^logcat -d', stdoutFile: path.join(RECORDED, 'logcat-crash.txt') }];
    const r = await runWithFakeAdb(root, ['--cases'], rules);
    assert.equal(r.code, 1, r.out + r.err);
    const part = JSON.parse(readFileSync(path.join(root, 'android/reports/device-cases.json'), 'utf8'));
    assert.equal(part.commit, commit);
    assert.deepEqual(part.parts, ['device-cases']);
    assert.deepEqual(
      part.cases.map((c) => `${c.name}: ${c.result}`),
      ['ref-1: passed', 'ref-2: failed'],
    );
    assert.match(part.cases[1].message, /^the process died: FATAL EXCEPTION/);
    assert.deepEqual(part.scenarios[1].failedStep.index, 3);
    assert.equal(part.scenarios[1].failedStep.text, 'the result of the case is as expected');
    const pushCall = r.calls.find((c) => c[0] === 'push');
    assert.ok(pushCall.some((p) => p.endsWith('emulator-push/spec')));
    assert.ok(existsSync(path.join(root, 'android/build/emulator-push/spec/cases/ref-1/case.toml')));
    assert.ok(existsSync(path.join(root, 'android/build/emulator-push/spec/testdata/mapterhorn/12/2/2.webp')));
    assert.ok(existsSync(path.join(root, 'android/build/emulator-push/android/build/case-scenarios.json')));
  });

  it('runs nothing with --failed when the parts hold no failure', async () => {
    const root = repository();
    const r = await runWithFakeAdb(root, ['--failed'], []);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /no scenario failed in the parts of android\/reports\/: nothing to run/);
    assert.deepEqual(r.calls, []);
  });

  it('prints the plan for $GITHUB_OUTPUT', async () => {
    const root = repository();
    const r = await runWithFakeAdb(root, ['--plan'], []);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out, 'count=10\nshards=[1,2,3,4,5,6,7,8,9,10]\ndevices-part=shard-11\ndevice-profiles=android-10 no-play\n');
    assert.match(r.err, /plan: 4 scenarios in 10 shards on default/);
    assert.deepEqual(r.calls, []);
  });
});
