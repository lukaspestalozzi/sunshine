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
  airplaneCommand,
  busyOf,
  CASES_CLASS,
  CONFIG,
  casesOf,
  crashOf,
  demOf,
  eventsOf,
  filesToPush,
  findAdb,
  fnv1a,
  hasValidatedNetwork,
  instrumentCommand,
  junitOf,
  lastFailed,
  meanPhases,
  networkCommands,
  totalPhases,
  outcomeOf,
  Part,
  parseArgs,
  parseInstrumentation,
  partName,
  partObject,
  plan,
  profileOf,
  QUIET,
  quietDevice,
  readConfig,
  readRecords,
  recordFile,
  reportUnion,
  rebootCommands,
  resetCommands,
  restartOf,
  restartsOf,
  rootAdb,
  TASK_WAIT,
  SCENARIO_CLASS,
  scenarioArg,
  select,
  SETTLE,
  selftestPlan,
  selftestSelection,
  selftestUnion,
  selftestVerdict,
  setsOf,
  shQuote,
  slug,
  tilesOf,
  versionCodeOf,
  UsageError,
  windowOf,
} from '../emulator-run.mjs';

const SCRIPT = fileURLToPath(new URL('../emulator-run.mjs', import.meta.url));
const FAKE_ADB = fileURLToPath(new URL('./fixtures/fake-adb.mjs', import.meta.url));
const RECORDED = fileURLToPath(new URL('./fixtures/emulator/', import.meta.url));
const COMMIT = 'a'.repeat(40);
const REPOSITORY = fileURLToPath(new URL('../../../', import.meta.url));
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
function scenario(capability, name, { tags = [], isCase = false, timing = false, emulator = false, steps = 3, sets = null, caseName = null } = {}) {
  const first = (i) => {
    if (i !== 0) return null;
    if (sets) return { text: `the terrain is the pinned tile set ${sets}`, number: 22, args: [{ type: 'sets', text: sets }] };
    if (caseName) return { text: `the case \`${caseName}\``, number: 199, args: [{ type: 'text', text: `\`${caseName}\`` }] };
    return null;
  };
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
      text: first(i)?.text ?? `step ${i + 1} of ${name}`,
      number: first(i)?.number ?? 100 + i,
      args: first(i)?.args ?? [],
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

/** A self-test scenario of the restarts set: its second step restarts the device (60) or loses the power (219). */
function restartScenario(name, step = 60) {
  const s = scenario('selftest-device', name);
  s.steps[1] = { ...s.steps[1], text: `step ${step}`, number: step };
  return s;
}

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
    assert.throws(() => parseArgs(['--selftest', '--selftest-union']), /--selftest and --selftest-union do not go together/);
    assert.throws(() => parseArgs(['--selftest-union', '--shard', '1/2']), /--shard/);
    assert.throws(() => parseArgs(['--selftest-union', '--part', 'x']), /no --part/);
    assert.throws(() => parseArgs(['--selftest', '--shard', '1/2', '--part', 'x']), /named by its shard/);
    assert.throws(() => parseArgs(['--summary', 'x.md']), /--summary goes with/);
    assert.throws(() => parseArgs(['--selftest', '--shard', '1/2', '--complete']), /--selftest-union --complete/);
    assert.throws(() => parseArgs(['--selftest', '--rule', 'MAP-1']), UsageError);
  });

  it('takes the tier of the run: main by default, a pull request\'s with the scenarios and the plan only', () => {
    assert.equal(parseArgs([]).tier, 'main');
    assert.equal(parseArgs(['--tier', 'main', '--shard', '1/2']).tier, 'main');
    assert.equal(parseArgs(['--tier', 'pull-request', '--shard', '1/2']).tier, 'pull-request');
    assert.equal(parseArgs(['--tier', 'pull-request', '--plan']).tier, 'pull-request');
    assert.equal(parseArgs(['--tier', 'pull-request', '--timing']).tier, 'pull-request');
    assert.equal(parseArgs(['--tier', 'pull-request', '--restarts']).tier, 'pull-request');
    assert.equal(parseArgs(['--tier', 'pull-request', '--profile', 'android-10']).tier, 'pull-request');
    assert.throws(() => parseArgs(['--tier', 'nightly']), /--tier is pull-request or main, found "nightly"/);
    assert.throws(() => parseArgs(['--tier']), /needs a value/);
    for (const other of [['--selftest'], ['--selftest-union'], ['--cases'], ['--rule', 'MAP-1'], ['--name', 'x'], ['--capability', 'x'], ['--failed'], ['--restarts', '--selftest']]) {
      assert.throws(() => parseArgs(['--tier', 'pull-request', ...other]), /--tier pull-request goes with the scenarios' runs and --plan/, other.join(' '));
      assert.equal(parseArgs(['--tier', 'main', ...other]).tier, 'main');
    }
  });

  it('takes a part of the self-test, and the union of the parts', () => {
    const part = parseArgs(['--selftest', '--shard', '2/8', '--summary', 's.md']);
    assert.deepEqual(part.shard, { n: 2, m: 8 });
    assert.equal(part.summary, 's.md');
    const union = parseArgs(['--selftest-union', '--complete']);
    assert.equal(union.selftestUnion, true);
    assert.equal(union.complete, true);
  });

  it('names the part of each run', () => {
    assert.equal(partName(parseArgs(['--shard', '3/10'])), 'shard-3');
    assert.equal(partName(parseArgs(['--timing'])), 'timing');
    assert.equal(partName(parseArgs(['--profile', 'no-play'])), 'device-no-play');
    assert.equal(partName(parseArgs(['--rule', 'MAP-1'])), 'targeted');
    assert.equal(partName(parseArgs(['--failed'])), 'targeted');
    assert.equal(partName(parseArgs(['--selftest'])), 'emulator-selftest');
    assert.equal(partName(parseArgs(['--selftest', '--shard', '3/8'])), 'emulator-selftest-3');
    assert.equal(partName(parseArgs(['--cases'])), 'device-cases');
    assert.equal(partName(parseArgs(['--profile', 'android-10', '--part', 'shard-11', '--append'])), 'shard-11');
    assert.equal(partName(parseArgs([])), 'emulator');
  });
});

describe('the profiles', () => {
  it('pins the images of design D6.3 and thirteen shards in one place', () => {
    assert.equal(config.shards, 13);
    assert.equal(config.scenarioLimitS, 300);
    assert.equal(config.profiles.default.image, 'system-images;android-37.0;google_apis;x86_64');
    assert.deepEqual(config.profiles.default.screen, { widthPx: 800, heightPx: 1700, dpi: 320 });
    assert.equal(config.profiles.default.ramMb, 4096);
    assert.equal(config.profiles['android-10'].image, 'system-images;android-29;google_apis;x86_64');
    assert.equal(config.profiles['android-12'].image, 'system-images;android-31;google_apis;x86_64');
    assert.equal(config.profiles['android-13'].image, 'system-images;android-33;google_apis;x86_64');
    assert.equal(config.profiles['no-play'].image, 'system-images;android-37.0;default;x86_64');
    assert.equal(config.profiles['no-play'].playServices, false);
    assert.deepEqual(config.selftest, { scenarioS: 7, partS: 900 });
    assert.equal(config.shardS, 480);
  });

  it('refuses a configuration that is not one', () => {
    const dir = temp();
    const file = path.join(dir, 'images.json');
    const bad = structuredClone(config);
    bad.shards = 0;
    bad.profiles['android-12'].deviceTags = ['@android-10'];
    bad.profiles.default.image = 'android-37';
    bad.selftest = { scenarioS: 8 };
    writeFileSync(file, JSON.stringify(bad));
    assert.throws(() => readConfig(file), /shards[\s\S]*selftest\.partS[\s\S]*image[\s\S]*same device tags/);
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
    const p = plan(SCENARIOS, { ...config, shards: 10 });
    assert.deepEqual(p.shards, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(p.devicesPart, 'shard-11');
    assert.deepEqual(plan(SCENARIOS, config).shards.length, config.shards);
    assert.deepEqual(p.deviceProfiles, ['android-10', 'no-play']);
    assert.deepEqual(p.jobs, { shards: 4, timing: 1, restarts: 0, devices: 2, cases: 1 });
    assert.deepEqual(p.problems, []);
    const odd = plan([...SCENARIOS, scenario('x', 'eleven', { tags: ['@android-11'] })], { ...config, shards: 4 });
    assert.equal(odd.devicesPart, 'shard-5');
    assert.match(odd.problems.join('\n'), /x: eleven: no profile/);
  });

  // The tier of a pull request (change test-tiers, STEPS.md 4.8): the shards hold the device
  // scenarios, the JVM run gives the others; the other jobs run as on main.
  const device = (list, names) => list.map((s) => ({ ...s, device: names.includes(s.name) }));
  const TIERED = [
    ...device(SCENARIOS, ['A pinch zooms', 'The dialog shows', 'Android 10 works', 'Without Play services']),
    { ...restartScenario('The app is there after a restart'), device: true },
  ];

  it('runs in a pull request\'s shards only the device scenarios, and the other jobs as on main', () => {
    const pr = (...args) => select(TIERED, parseArgs(['--tier', 'pull-request', ...args]), config);
    assert.deepEqual(ids(pr()), ['A pinch zooms', 'The dialog shows']);
    assert.deepEqual(ids(select(TIERED, parseArgs([]), config)), ['The map opens', 'A pinch zooms', 'A small window', 'The dialog shows']);
    assert.deepEqual(ids(select(TIERED, parseArgs(['--tier', 'main']), config)), ['The map opens', 'A pinch zooms', 'A small window', 'The dialog shows']);
    const all = [];
    for (let n = 1; n <= 3; n++) all.push(...ids(pr('--shard', `${n}/3`)));
    assert.deepEqual(all.sort(), ['A pinch zooms', 'The dialog shows']);
    assert.deepEqual(ids(pr('--timing')), ['The overlay is fast']);
    assert.deepEqual(ids(pr('--restarts')), ['The app is there after a restart']);
    assert.deepEqual(ids(pr('--profile', 'android-10')), ['Android 10 works']);
    assert.deepEqual(ids(pr('--profile', 'no-play')), ['Without Play services']);
  });

  it('refuses a pull request\'s tier over scenarios that do not say whether they are device scenarios', () => {
    assert.throws(() => select(SCENARIOS, parseArgs(['--tier', 'pull-request']), config), /map-screen: The map opens: the compiled scenario does not say whether it is a device scenario \(`device`\): compile again/);
    assert.throws(() => plan(SCENARIOS, config, { tier: 'pull-request' }), /does not say whether it is a device scenario/);
    assert.deepEqual(plan(SCENARIOS, config, { tier: 'main' }).problems, []);
  });

  it('plans a pull request\'s shards from the seconds of its device scenarios, and never more than the shards of main', () => {
    const many = Array.from({ length: 400 }, (_, i) => ({ ...scenario('cap', `s${i}`), device: i < 100 }));
    const weights = Object.fromEntries(many.map((s) => [s.id, 10_000]));
    const sized = { ...config, shards: 13, shardS: 300 };
    // 100 device scenarios of 10 s are 1000 s: 4 shards of at most 300 s
    let p = plan(many, sized, { tier: 'pull-request', weights });
    assert.equal(p.count, 4);
    assert.deepEqual(p.shards, [1, 2, 3, 4]);
    assert.equal(p.devicesPart, 'shard-5');
    assert.deepEqual(p.jobs, { shards: 100, timing: 0, restarts: 0, devices: 0, cases: 0 });
    assert.equal(p.inProcess, 300);
    assert.equal(p.shardSeconds, 1000);
    assert.deepEqual(p.problems, []);
    // exactly full shards need no further one; one second more does
    assert.equal(plan(many.slice(0, 90), sized, { tier: 'pull-request', weights }).count, 3);
    assert.equal(plan(many.slice(0, 91), sized, { tier: 'pull-request', weights }).count, 4);
    // never more than main's shards, and one shard also for no device scenario at all
    assert.equal(plan(many, { ...sized, shards: 3 }, { tier: 'pull-request', weights }).count, 3);
    p = plan(many.slice(100), sized, { tier: 'pull-request', weights });
    assert.equal(p.count, 1);
    assert.equal(p.inProcess, 300);
    // a scenario without a weight counts as the mean of the known ones, as the shards count it
    assert.equal(plan(many, sized, { tier: 'pull-request', weights: { [many[0].id]: 30_000 } }).count, 10);
    // main: the number of shards of the configuration, whatever the weights are
    p = plan(many, sized, { tier: 'main', weights });
    assert.equal(p.count, 13);
    assert.equal(p.jobs.shards, 400);
    assert.equal(p.inProcess, 0);
    assert.equal(plan(many, sized).count, 13);
  });

  it('plans a pull request: every device scenario is in one job, the others are the in-process run\'s', () => {
    const p = plan(TIERED, config, { tier: 'pull-request' });
    assert.deepEqual(p.jobs, { shards: 2, timing: 1, restarts: 1, devices: 2, cases: 1 });
    assert.equal(p.inProcess, 2);
    assert.deepEqual(p.deviceProfiles, ['android-10', 'no-play']);
    assert.deepEqual(p.problems, []);
    // a device scenario that no job would hold is a problem, as any scenario is on main
    const odd = plan([...TIERED, { ...scenario('x', 'eleven', { tags: ['@android-11'] }), device: true }], config, { tier: 'pull-request' });
    assert.match(odd.problems.join('\n'), /x: eleven: no profile/);
  });

  it('holds in a pull request\'s jobs every device scenario of the specs, in 10 shards by the weights of today', async () => {
    const android = temp();
    mkdirSync(path.join(android, 'harness/src/main/assets/selftest'), { recursive: true });
    const { compileAll } = await import('../features.mjs');
    await compileAll({ root: REPOSITORY, android, log: () => {} });
    const compiled = JSON.parse(readFileSync(path.join(android, 'build/scenarios.json'), 'utf8')).scenarios;
    const weights = JSON.parse(readFileSync(path.join(REPOSITORY, 'android/harness/weights.json'), 'utf8'));
    const p = plan(compiled, config, { tier: 'pull-request', weights });
    assert.deepEqual(p.problems, []);
    assert.equal(p.count, 10, `${p.count} shards for ${p.shardSeconds} s`);
    const held = new Set();
    const runs = [
      ...p.shards.map((n) => ['--shard', `${n}/${p.count}`]),
      ['--timing'],
      ['--restarts'],
      ...p.deviceProfiles.map((profile) => ['--profile', profile]),
    ];
    for (const args of runs) {
      for (const s of select(compiled, parseArgs(['--tier', 'pull-request', ...args]), config, { weights }).chosen) {
        assert.ok(!held.has(s.id), `${s.id} runs in two jobs`);
        held.add(s.id);
      }
    }
    const wanted = compiled.filter((s) => s.device || s.timing);
    assert.equal(compiled.filter((s) => s.device).length, 433);
    for (const s of wanted) assert.ok(held.has(s.id), `${s.id} runs in no job of a pull request`);
    // the shards hold nothing but device scenarios; the other jobs may hold more, as on main
    for (const n of p.shards) {
      for (const s of select(compiled, parseArgs(['--tier', 'pull-request', '--shard', `${n}/${p.count}`]), config, { weights }).chosen) assert.ok(s.device, s.id);
    }
    assert.equal(p.jobs.shards + p.jobs.timing + p.jobs.restarts + p.jobs.devices, held.size);
    assert.equal(p.inProcess, compiled.filter((s) => !s.isCase).length - held.size);
    // main holds every scenario, in the shards of the configuration
    const main = plan(compiled, config, { weights });
    assert.equal(main.count, config.shards);
    assert.equal(main.inProcess, 0);
    assert.equal(main.jobs.shards, p.jobs.shards + p.inProcess);
  });

  it('runs the lifecycle set in the shards, and the restarts set alone (change emulator-driver, the switch)', () => {
    const withSteps = (name, numbers, opts) => {
      const s = scenario('lifecycle', name, opts);
      s.steps = numbers.map((number, i) => ({ index: i + 1, keyword: 'And', text: `step ${number}`, number, args: [] }));
      return s;
    };
    const restart = withSteps('A restart', [52, 54, 157]);
    const update = withSteps('An update', [52, 209]);
    const withdrawn = withSteps('Access withdrawn after the launch', [26, 52, 27, 26, 79]);
    const reboot = withSteps('A restart of the device', [52, 60, 54]);
    const power = withSteps('A power loss', [52, 61, 219]);
    const elsewhere = withSteps('On Android 10', [52, 54], { tags: ['@android-10'] });
    const all = [...SCENARIOS, restart, update, withdrawn, reboot, power, elsewhere];
    assert.deepEqual(ids(select(all, parseArgs([]), config)), ['The map opens', 'A pinch zooms', 'A small window', 'The dialog shows', 'A restart', 'An update', 'Access withdrawn after the launch']);
    assert.deepEqual(ids(select(all, parseArgs(['--restarts']), config)), ['A restart of the device', 'A power loss']);
    assert.deepEqual(ids(select(all, parseArgs(['--profile', 'android-10']), config)), ['Android 10 works', 'On Android 10']);
    const shards = [1, 2, 3].flatMap((n) => ids(select(all, parseArgs(['--shard', `${n}/3`]), config)));
    assert.deepEqual([...shards].sort(), ids(select(all, parseArgs([]), config)).sort());
    const p = plan(all, config);
    assert.deepEqual(p.problems, []);
    assert.deepEqual(p.jobs, { shards: 7, timing: 1, restarts: 2, devices: 3, cases: 1 });
    assert.throws(() => parseArgs(['--lifecycle']), /unknown argument "--lifecycle"/);
    assert.throws(() => parseArgs(['--driver']), /unknown argument "--driver"/);
  });

  it('runs the restarts set alone, with --restarts (change emulator-driver, stage 5)', () => {
    const withSteps = (name, numbers, opts) => {
      const s = scenario('restarts', name, opts);
      s.steps = numbers.map((number, i) => ({ index: i + 1, keyword: 'And', text: `step ${number}`, number, args: [] }));
      return s;
    };
    const reboot = withSteps('A restart of the device', [52, 60, 52]);
    const power = withSteps('A power loss', [219, 52, 141]);
    const end = withSteps('An end', [52, 61]);
    assert.deepEqual([reboot, power, end].map(restartsOf), [true, true, false]);
    assert.deepEqual(ids(select([reboot, power, end], parseArgs(['--restarts']), config)), ['A restart of the device', 'A power loss']);
    assert.equal(partName(parseArgs(['--restarts'])), 'restarts');
    assert.equal(partName(parseArgs(['--restarts', '--selftest'])), 'emulator-selftest-restarts');
    assert.deepEqual(selftestSelection([reboot, power, end], { restarts: true }).map((s) => s.name), ['A restart of the device', 'A power loss']);
    assert.throws(() => parseArgs(['--restarts', '--name', 'x']), /whole restarts set/);
    assert.throws(() => parseArgs(['--restarts', '--shard', '1/2']), /whole restarts set/);
    assert.throws(() => parseArgs(['--restarts', '--profile', 'android-10']), /profile default/);
    assert.throws(() => parseArgs(['--restarts', '--timing']), /do not go together/);
  });

  it('restarts the device when a phase asks for it, and only then (L12)', () => {
    const phase = { event: 'phase', value: { kind: 'reboot', next: 4, path: '/data/user/0/sunshine.driver/files/checkpoint.json' } };
    assert.deepEqual(restartOf([{ event: 'started', value: {} }, phase]), phase.value);
    assert.equal(restartOf([phase, { event: 'entry', value: {} }]), null);
    assert.equal(restartOf([{ event: 'phase', value: { kind: 'other' } }]), null);
    assert.equal(restartOf([{ event: 'phase', error: 'no JSON' }]), null);
    assert.equal(restartOf([]), null);
    assert.deepEqual(rebootCommands(37), ['cmd connectivity airplane-mode enable', 'svc power reboot']);
    assert.deepEqual(rebootCommands(37, true), ['cmd connectivity airplane-mode enable', 'reboot']);
    assert.match(rebootCommands(29)[0], /^settings put global airplane_mode_on 1/);
    const resumed = instrumentCommand({ suite: 'scenarios', scenarioId: 'a: b', extra: { 'sunshine.resume': 'true' }, cls: 'x' });
    assert.match(resumed, /-e sunshine\.resume true/);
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

/** A compiled self-test: its scenarios and the Android steps of the vocabulary. */
function selftestFile(scenarios, steps = [7, 51, 100, 199]) {
  return { format: 1, platform: 'android', source: 'selftest', commit: COMMIT, runId: 'run-1', vocabulary: { version: '1.3', steps: steps.map((n) => ({ number: n, pattern: `step pattern ${n}`, needsEmulator: n === 7 })) }, scenarios };
}

/** A run's record as emulator-run.mjs writes it. */
function record(part, scenarios, { shard = null, restarts = false, verdicts = {}, ran = {}, defined = [7, 51, 100, 199], problems = [], error = null, commit = COMMIT } = {}) {
  return {
    format: 1,
    part,
    commit,
    runId: `run-${part}`,
    vocabulary: '1.3',
    feature: null,
    shard,
    restarts,
    scenarios: scenarios.map((s) => ({ id: s.id, verdict: verdicts[s.id] ?? null, ran: ran[s.id] ?? [51] })),
    afterAll: error ? { error } : { problems, defined },
  };
}

describe('the self-test in parts', () => {
  const ST = [
    scenario('selftest-base', 'Step 51 launches the stub', { tags: ['@stage-base'] }),
    scenario('selftest-base', 'Step 51 fails at a crash', { tags: ['@stage-launch-crash', '@fails-at-1'] }),
    scenario('selftest-terrain', 'Steps 199 to 201 run a case', { caseName: 'ref-2' }),
    scenario('selftest-network', 'Step 7 goes offline', { tags: ['@stage-base'] }),
    scenario('selftest-network', 'Step 100 reads a text', { tags: ['@stage-base'] }),
  ];
  const compiled = selftestFile(ST);
  const ran = { [ST[0].id]: [51, 100], [ST[1].id]: [51], [ST[2].id]: [199], [ST[3].id]: [7], [ST[4].id]: [100] };

  it('splits the self-test into parts that hold each scenario once, and keeps a feature', () => {
    for (const m of [1, 2, 3, 8]) {
      const all = [];
      for (let n = 1; n <= m; n++) all.push(...selftestSelection(ST, { shard: { n, m } }).map((s) => s.id));
      assert.deepEqual([...all].sort(), ST.map((s) => s.id).sort(), `${m} parts`);
    }
    assert.deepEqual(
      selftestSelection(ST, { feature: 'selftest-network' }).map((s) => s.name),
      ['Step 7 goes offline', 'Step 100 reads a text'],
    );
  });

  it('plans as many parts as the seconds of its scenarios need', () => {
    const many = (n) => Array.from({ length: n }, (_, i) => scenario('selftest-x', `s${i}`));
    const eight = { ...config, selftest: { scenarioS: 8, partS: 600 } };
    assert.deepEqual(selftestPlan(many(558), eight), { count: 8, parts: [1, 2, 3, 4, 5, 6, 7, 8], seconds: 4464, restarts: 0 });
    assert.equal(selftestPlan(many(75), eight).count, 1);
    assert.equal(selftestPlan(many(76), eight).count, 2);
    assert.equal(selftestPlan([], eight).count, 1);
    // The configuration of today: 603 self-test scenarios outside the restarts set, of 7 s on the
    // driver, in parts of 900 s make 5 parts.
    assert.deepEqual(selftestPlan(many(603), config), { count: 5, parts: [1, 2, 3, 4, 5], seconds: 4221, restarts: 0 });
    assert.equal(selftestPlan(many(128), config).count, 1);
    assert.equal(selftestPlan(many(129), config).count, 2);
    // The scenarios of the restarts set run in their own part, and the parts are sized without them.
    const reboots = Array.from({ length: 5 }, (_, i) => restartScenario(`r${i}`));
    assert.deepEqual(selftestPlan([...many(128), ...reboots], config), { count: 1, parts: [1], seconds: 896, restarts: 5 });
  });

  it('runs the restarts set\'s self-test scenarios in their own part, and the union takes it with the parts', () => {
    const reboot = restartScenario('Step 60 restarts the device');
    const power = restartScenario('Step 219 loses the power', 219);
    const all = [...ST, reboot, power];
    const withRestarts = selftestFile(all);
    for (const m of [1, 2, 3]) {
      const parts = [];
      for (let n = 1; n <= m; n++) parts.push(...selftestSelection(all, { shard: { n, m } }).map((s) => s.id));
      assert.deepEqual([...parts].sort(), ST.map((s) => s.id).sort(), `${m} parts`);
    }
    assert.deepEqual(selftestSelection(all, { restarts: true }), [reboot, power]);
    assert.deepEqual(selftestSelection(all, {}), all);
    const allRan = { ...ran, [reboot.id]: [60], [power.id]: [219] };
    const one = selftestSelection(all, { shard: { n: 1, m: 2 } });
    const two = selftestSelection(all, { shard: { n: 2, m: 2 } });
    const parts = [record('emulator-selftest-1', one, { shard: { n: 1, m: 2 }, ran: allRan }), record('emulator-selftest-2', two, { shard: { n: 2, m: 2 }, ran: allRan })];
    const restarts = record('emulator-selftest-restarts', [reboot, power], { restarts: true, ran: allRan });
    const union = selftestUnion(withRestarts, [...parts, restarts]);
    assert.deepEqual(union.problems, []);
    assert.deepEqual(union.counts.asExpected, all.length);
    // Without its part, its scenarios ran nowhere; twice, it is named; with a whole run, it ran twice.
    const missing = selftestUnion(withRestarts, parts).problems;
    assert.deepEqual(missing, [`${reboot.id}: ran in no part`, `${power.id}: ran in no part`]);
    assert.match(selftestUnion(withRestarts, [...parts, restarts, restarts]).problems.join('\n'), /2 records of the restarts set's self-test/);
    assert.match(selftestUnion(withRestarts, [record('emulator-selftest', all, { ran: allRan }), restarts]).problems.join('\n'), /mix a whole run with parts/);
    // Alone, the part of the restarts set holds only its scenarios.
    assert.match(selftestUnion(withRestarts, [restarts]).problems.join('\n'), /Step 51 launches the stub: ran in no part/);
  });

  it('names the cases that the steps use, and the tile sets of a case', () => {
    assert.deepEqual(casesOf([...ST, scenario('x', 'y', { caseName: 'ref-0' })]), ['ref-0', 'ref-2']);
    const dir = temp();
    writeFileSync(path.join(dir, 'case.toml'), 'ref = "REF-2"\nkind = "horizon"\ndem = ["T-RJU", "T-INT"]\n');
    assert.deepEqual(demOf(dir), ['T-RJU', 'T-INT']);
    assert.deepEqual(demOf(path.join(dir, 'none')), []);
  });

  it('takes a scenario as expected only from the device\'s verdict of this compile', () => {
    const entry = { capability: 'a', name: 'b', result: 'failed', failedStep: { index: 1, text: 'the app is launched', message: 'it ended' } };
    const sent = (value) => ({ entry, events: [{ event: 'selftest', value }] });
    assert.equal(selftestVerdict(ST[1], sent({ verdict: null, runId: 'r' }), 'r'), null);
    assert.equal(selftestVerdict(ST[1], sent({ verdict: 'expected to pass', runId: 'r' }), 'r'), 'expected to pass');
    assert.match(selftestVerdict(ST[1], sent({ verdict: null, runId: 'other' }), 'r'), /the device ran the compile other, the host r/);
    assert.match(selftestVerdict(ST[1], { entry, events: [] }, 'r'), /^no verdict from the device: step 1 `the app is launched`: it ended/);
  });

  it('passes the union of all parts: every scenario once and as expected, every step defined and run', () => {
    const one = selftestSelection(ST, { shard: { n: 1, m: 2 } });
    const two = selftestSelection(ST, { shard: { n: 2, m: 2 } });
    const records = [record('emulator-selftest-1', one, { shard: { n: 1, m: 2 }, ran }), record('emulator-selftest-2', two, { shard: { n: 2, m: 2 }, ran })];
    const union = selftestUnion(compiled, records, { complete: true });
    assert.deepEqual(union.problems, []);
    assert.deepEqual(union.counts, { parts: 2, scenarios: 5, ran: 5, asExpected: 5, steps: 4, defined: 4, stepsRan: 4 });
    const lines = [];
    const file = path.join(temp(), 'summary.md');
    assert.equal(reportUnion(union, { log: (l) => lines.push(l), summaryFile: file }), 0);
    assert.match(lines.join('\n'), /self-test on the emulator in 2 parts: 5 of 5 scenarios as expected; selftest --complete: 4 of 4 Android steps have a definition, 4 of 4 ran on the emulator: passed/);
    assert.match(readFileSync(file, 'utf8'), /^## Android: self-test on the emulator\n[\s\S]*\*\*Passed:\*\*/);
    // One whole run is the union of its one record.
    assert.deepEqual(selftestUnion(compiled, [record('emulator-selftest', ST, { ran })], { complete: true }).problems, []);
  });

  it('names each fault of the union once, and every step that has no definition or did not run', () => {
    const one = selftestSelection(ST, { shard: { n: 1, m: 3 } });
    const three = selftestSelection(ST, { shard: { n: 3, m: 3 } });
    const vocabulary = 'step 100: STEPS.md 4.8 says it does not need the emulator, its definition (Base.kt) is marked emulator-only';
    const records = [
      record('emulator-selftest-1', one, { shard: { n: 1, m: 3 }, ran, verdicts: { [one[0].id]: 'expected to fail at step 1, passed' }, problems: [vocabulary], defined: [51, 100, 199] }),
      record('emulator-selftest-3', [...three, one[0]], { shard: { n: 3, m: 3 }, ran: { ...ran, [one[0].id]: [] }, problems: [vocabulary], defined: [51, 100, 199] }),
    ];
    const missing = ST.filter((s) => !one.includes(s) && !three.includes(s));
    const { problems } = selftestUnion(compiled, records, { complete: true });
    assert.ok(problems.includes('part 2 of 3 left no record: its scenarios did not run'), problems.join('\n'));
    for (const s of missing) assert.ok(problems.includes(`${s.id}: ran in no part`), s.id);
    assert.ok(problems.includes(`${one[0].id}: ran 2 times (emulator-selftest-1, emulator-selftest-3): a scenario runs once (QA-3)`));
    assert.ok(problems.includes(`${one[0].id}: expected to fail at step 1, passed`));
    assert.equal(problems.filter((p) => p === vocabulary).length, 1);
    assert.ok(problems.includes('step 7 `step pattern 7` has no definition'));
    const notRun = missing.flatMap((s) => ran[s.id]).filter((n) => ![...one, ...three].some((x) => ran[x.id].includes(n)));
    for (const n of new Set(notRun)) if (n !== 7) assert.ok(problems.includes(`step ${n} \`step pattern ${n}\` ran in no self-test scenario`), String(n));
    // Without --complete no step is counted; a part whose checks did not end is named.
    const quiet = selftestUnion(compiled, [record('emulator-selftest', ST, { error: 'the process died: Process crashed.' })]);
    assert.deepEqual(quiet.problems, ['emulator-selftest: the checks after the suite sent no result: the process died: Process crashed.']);
    assert.match(selftestUnion(compiled, [record('emulator-selftest', ST, { error: 'x' })], { complete: true }).problems.join('\n'), /no run sent the steps that have a definition/);
  });

  it('refuses records of another commit, of different builds, mixed or missing', () => {
    assert.match(selftestUnion(compiled, []).problems[0], /no run of the self-test on the emulator left a record/);
    const other = selftestUnion(compiled, [record('emulator-selftest', ST, { commit: 'b'.repeat(40), ran })], { complete: true });
    assert.match(other.problems.join('\n'), /emulator-selftest: ran the commit b{40}, the self-test here is the commit a{40}/);
    const one = selftestSelection(ST, { shard: { n: 1, m: 2 } });
    const two = selftestSelection(ST, { shard: { n: 2, m: 2 } });
    const builds = selftestUnion(compiled, [record('emulator-selftest-1', one, { shard: { n: 1, m: 2 }, ran }), record('emulator-selftest-2', two, { shard: { n: 2, m: 2 }, ran, defined: [7, 51, 100] })], { complete: true });
    assert.match(builds.problems.join('\n'), /the parts name different steps with a definition/);
    const mixed = selftestUnion(compiled, [record('emulator-selftest', ST, { ran }), record('emulator-selftest-1', one, { shard: { n: 1, m: 2 }, ran })]);
    assert.match(mixed.problems.join('\n'), /mix a whole run with parts/);
    const stray = selftestUnion(compiled, [record('emulator-selftest', [...ST, scenario('selftest-old', 'Gone')], { ran })]);
    assert.match(stray.problems.join('\n'), /selftest-old: Gone: is no self-test scenario of this commit/);
  });

  it('fails a scenario that is not as expected, and says so in the log and the summary', () => {
    const verdicts = { [ST[1].id]: 'expected to fail at step 1, it passed' };
    const union = selftestUnion(compiled, [record('emulator-selftest', ST, { ran, verdicts })], { complete: true });
    assert.match(union.problems.join('\n'), /Step 51 fails at a crash: expected to fail at step 1, it passed/);
    assert.equal(union.counts.asExpected, ST.length - 1);
    const lines = [];
    const file = path.join(temp(), 'summary.md');
    assert.equal(reportUnion(union, { log: (l) => lines.push(l), summaryFile: file }), 1);
    assert.match(lines.join('\n'), /4 of 5 scenarios as expected; .*: FAILED, 1 problems/);
    assert.match(readFileSync(file, 'utf8'), /\*\*1 problems:\*\*/);
  });

  it('reads the records of the parts in their order', () => {
    const root = temp();
    for (const n of [10, 2, 1, 'restarts']) {
      mkdirSync(path.dirname(recordFile(root, `emulator-selftest-${n}`)), { recursive: true });
      writeFileSync(recordFile(root, `emulator-selftest-${n}`), JSON.stringify({ part: `emulator-selftest-${n}` }));
    }
    writeFileSync(path.join(root, 'android/reports/emulator/emulator-selftest-1.log'), '');
    writeFileSync(recordFile(root, 'lifecycle'), '{}');
    assert.deepEqual(
      readRecords(root).map((r) => r.part),
      ['emulator-selftest-1', 'emulator-selftest-2', 'emulator-selftest-10', 'emulator-selftest-restarts'],
    );
    assert.deepEqual(readRecords(temp()), []);
  });
});

describe('the device commands', () => {
  it('quotes for the device shell only what is not plain', () => {
    assert.equal(shQuote('sunshine.root'), 'sunshine.root');
    assert.equal(shQuote("it's here"), `'it'\\''s here'`);
  });

  it('passes the scenario as base64url, the driver\'s runner and the class', () => {
    const id = "map-screen: The map's “first” frame — 5 °";
    const command = instrumentCommand({ cls: SCENARIO_CLASS, suite: 'scenarios', scenarioId: id });
    assert.equal(Buffer.from(scenarioArg(id), 'base64url').toString('utf8'), id);
    assert.match(scenarioArg(id), /^[A-Za-z0-9_-]+$/);
    assert.equal(
      command,
      `am instrument -w -r --no-hidden-api-checks -e class sunshine.driver.DriverScenario -e sunshine.root /data/local/tmp/sunshine -e sunshine.suite scenarios -e sunshine.scenario64 ${scenarioArg(id)} sunshine.driver/sunshine.driver.DriverRunner`,
    );
    assert.match(instrumentCommand({ cls: 'C', extra: { 'sunshine.case': 'ref 1' } }), /-e sunshine.case 'ref 1' sunshine\.driver/);
    // The cases run CasesOnDevice in the driver's own process.
    assert.equal(
      instrumentCommand({ cls: CASES_CLASS }),
      'am instrument -w -r --no-hidden-api-checks -e class sunshine.emulator.CasesOnDevice -e sunshine.root /data/local/tmp/sunshine sunshine.driver/sunshine.driver.DriverRunner',
    );
    // The driver is the only runner: the in-process runner's options are gone.
    for (const argv of [['--driver'], ['--apk', 'x.apk'], ['--test-apk', 'x.apk']]) assert.throws(() => parseArgs(argv), /unknown argument/, argv.join(' '));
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

  it('waits before the log until no task of the app is left, and says when one is (round 11, 205)', () => {
    const resets = resetCommands(config.profiles.default, SCENARIOS[0]);
    assert.ok(resets.includes(`{ ${TASK_WAIT}; } >/dev/null 2>&1 || echo 'reset failed: the app'\\''s task'`));
    assert.ok(resets.indexOf(TASK_WAIT) < resets.indexOf('logcat -c'));
    assert.match(TASK_WAIT, /dumpsys activity activities \| grep -q ' A=\[0-9\]\*:com\\\.sunshine\\\.app\[ \}\]'/);
    // The wait is bounded and fails when the task stays: 25 looks, 0.1 s apart.
    assert.match(TASK_WAIT, /while \[ \$i -lt 25 \] && /);
    assert.match(TASK_WAIT, /done; \[ \$i -lt 25 \]$/);
  });

  it('runs the task wait in a shell: through at once, after the task is gone, or failing after its bound', () => {
    const dir = temp();
    const count = path.join(dir, 'count');
    writeFileSync(
      path.join(dir, 'dumpsys'),
      `#!/bin/sh\nn=$(cat ${count}); n=$((n+1)); echo $n > ${count}\n` +
        `[ "$n" -le "$LEFT" ] && echo '  * Task{b45837d #90 type=standard A=10234:com.sunshine.app U=0 visible=false}'\n` +
        `echo '  * Task{aa #91 type=standard A=10235:com.sunshine.app.test U=0}'\n`,
      { mode: 0o755 },
    );
    const run = (left) => {
      writeFileSync(count, '0');
      const r = spawnSync('sh', ['-c', `{ ${TASK_WAIT}; } >/dev/null 2>&1 || echo 'reset failed'`], {
        env: { ...process.env, LEFT: String(left), PATH: `${dir}:${process.env.PATH}` },
        encoding: 'utf8',
      });
      return { out: r.stdout.trim(), looks: Number(readFileSync(count, 'utf8').trim()) };
    };
    assert.deepEqual(run(0), { out: '', looks: 1 });
    assert.deepEqual(run(3), { out: '', looks: 4 });
    assert.deepEqual(run(100), { out: 'reset failed', looks: 25 });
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

describe('the isolation of a timing scenario', () => {
  const stat = (busy, idle) => `cpu  ${busy} 0 0 ${idle} 0 0 0 0 0 0\ncpu0 1 2 3 4\n`;
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual}, expected ${expected}`);

  it('reads the busy share between two samples of /proc/stat', () => {
    near(busyOf(stat(100, 900) + stat(130, 970)), 0.3);
    assert.equal(busyOf(`${stat(100, 900)}${stat(100, 1000)}`), 0);
    assert.equal(busyOf('cpu  1 2 3 4 5 6 7\n'), null);
    assert.equal(busyOf(''), null);
    assert.equal(busyOf(stat(100, 900) + stat(100, 900)), null);
    // iowait counts as idle.
    near(busyOf('cpu  100 0 0 800 100 0 0 0\ncpu  110 0 0 880 110 0 0 0\n'), 0.1);
  });

  /** A device whose samples are [busy] in turn, on a clock that each sample moves by a second. */
  function device(busy) {
    const calls = [];
    let t = 0;
    let i = 0;
    const adb = {
      shell(command) {
        calls.push(command);
        if (!command.includes('/proc/stat')) return Promise.resolve({ out: '' });
        t += 1000;
        const b = busy[Math.min(i++, busy.length - 1)];
        return Promise.resolve({ out: b === null ? 'denied' : stat(1000, 9000) + stat(1000 + b * 100, 9000 + (1 - b) * 100) });
      },
    };
    return { adb, calls, now: () => t };
  }

  it('lets the broadcasts settle, then waits until the processors are quiet', async () => {
    const d = device([0.9, 0.6, 0.2, 0.1]);
    const q = await quietDevice(d.adb, { now: d.now });
    assert.equal(q.ms, 3000);
    assert.equal(q.quiet, true);
    near(q.busy, 0.2);
    assert.equal(d.calls[0], 'am wait-for-broadcast-idle');
    assert.match(d.calls[1], /^head -n 1 \/proc\/stat; sleep 1; head -n 1 \/proc\/stat$/);
    assert.equal(d.calls.length, 4);
  });

  it('gives up at its bound, and at once without a reading, and never fails', async () => {
    const busy = device([0.9]);
    const q = await quietDevice(busy.adb, { now: busy.now });
    assert.equal(q.quiet, false);
    assert.equal(q.ms, QUIET.boundMs);
    assert.equal(busy.calls.length, 1 + QUIET.boundMs / 1000);
    const none = device([null]);
    assert.deepEqual(await quietDevice(none.adb, { now: none.now }), { ms: 1000, busy: null, quiet: false });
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
    // The entry that the driver still sends after the app was stopped at the limit: the limit is named first.
    const late = outcomeOf(s, parseInstrumentation(recorded('instrument-failed.txt', s)), { timedOut: true, limitS: 300 });
    assert.equal(late.failedStep.index, 2);
    assert.match(late.failedStep.message, /^the scenario did not end within 300 s .*the app was stopped, then: expected the text "Off", found "On"$/);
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
    assert.equal(parsed.failed, 'sunshine.driver/sunshine.driver.DriverRunner');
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
  const compiled = (source, list) => JSON.stringify({ ...selftestFile(list), source });
  write('android/build/scenarios.json', compiled('features', scenarios));
  write('android/build/selftest.json', compiled('selftest', selftest));
  write('android/app/build/outputs/apk/agent/app-agent.apk', 'agent apk');
  write('android/driver/build/outputs/apk/agent/driver-agent.apk', 'driver apk');
  write('android/app/build/outputs/apk/agent-update/app-agent-update.apk', 'update apk');
  write('android/harness/src/main/assets/selftest/stages/base.json', '{}');
  write('android/harness/src/main/assets/selftest/base.feature', 'Feature: selftest-base\n');
  write('spec/testdata/manifest.csv', 'z,x,y,status,bytes,sha256,sets\n12,1,1,200,3,x,T-INT T-LAU\n12,1,2,404,0,,T-INT\n12,2,2,200,3,x,T-RJU\n12,3,3,200,3,x,T-INT-O\n');
  write('spec/testdata/SETS.md', '# sets\n');
  write('spec/testdata/mapterhorn/12/1/1.webp', 'one');
  write('spec/testdata/mapterhorn/12/2/2.webp', 'two');
  write('spec/testdata/mapterhorn/12/3/3.webp', 'three');
  write('spec/cases/ref-1/case.toml', 'name = "ref-1"\n');
  write('spec/cases/ref-2/case.toml', 'ref = "REF-2"\ndem = ["T-RJU"]\n');
  write('spec/cases/ref-2/NOTES.md', '# ref-2\n');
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
    // The self-test's steps 22 and 199 read the tiles of their sets and the cases they name.
    const selftest = filesToPush(root, { mode: 'selftest', sets: ['T-INT'], cases: ['ref-2', 'ref-0', '../x', '..'] });
    for (const f of ['spec/cases/ref-2/NOTES.md', 'spec/cases/ref-2/case.toml', 'spec/testdata/mapterhorn/12/1/1.webp', 'spec/testdata/mapterhorn/12/2/2.webp']) assert.ok(selftest.includes(f), f);
    assert.ok(!selftest.some((f) => f.startsWith('spec/cases/ref-1/') || f.endsWith('12/3/3.webp') || f.startsWith('spec/cases/../')));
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
    // The driver's network (prepareNetwork): validated at once, nothing leaves the device.
    { match: '^shell dumpsys connectivity$', stdout: '  NetworkAgentInfo{network{100} handle{1} ni{WIFI CONNECTED} Score{VALIDATED}}\n' },
    { match: '^shell toybox nc ', stdout: 'REJECTED\n' },
    // After each scenario: the agent build (version 100) is still installed (restoreVersion).
    { match: '^shell pm list packages --show-versioncode com.sunshine.app$', stdout: 'package:com.sunshine.app versionCode:100\n' },
    { match: '^shell pm clear com.sunshine.app$', stdout: 'Success\n' },
    { match: '^shell \\{ wm size', stdout: 'reset failed: the dark mode\n' },
  ];
}

const instrumentOf = (s) => `am instrument .*sunshine.scenario64 ${scenarioArg(s.id)} `;

describe('a run against a fake adb', { concurrency: true }, () => {
  it('keeps the watchdog\'s newest traces when the platform\'s system process ended', async () => {
    const root = repository();
    const [opens] = SCENARIOS;
    const crashed = 'INSTRUMENTATION_STATUS_CODE: 1\nonError: commandError=false message=INSTRUMENTATION_ABORTED: System has crashed.\nINSTRUMENTATION_ABORTED: System has crashed.\n';
    const rules = [
      ...bootedRules(),
      { match: instrumentOf(opens), stdout: crashed },
      { match: '^shell ls -t /data/anr$', stdout: 'anr_4\nanr_3\nanr_2\nanr_1\n' },
    ];
    const r = await runWithFakeAdb(root, ['--name', opens.name], rules);
    assert.equal(r.code, 1, r.out + r.err);
    const pulled = r.calls.filter((c) => c[0] === 'pull' && c[1].startsWith('/data/anr/')).map((c) => [c[1], path.relative(path.join(root, 'android/reports/artifacts'), c[2])]);
    const dir = slug(opens);
    assert.deepEqual(pulled, [['/data/anr/anr_4', `${dir}/anr_4.txt`], ['/data/anr/anr_3', `${dir}/anr_3.txt`], ['/data/anr/anr_2', `${dir}/anr_2.txt`]]);
  });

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

    // The order of the device's commands: the device checked, the network set up as root, the
    // agent build and the driver installed, the files and the update APK pushed, then for each
    // scenario pm clear, the resets and the instrumentation.
    const calls = r.calls.map((c) => c.join(' '));
    const first = (re) => calls.findIndex((c) => re.test(c));
    assert.ok(first(/^shell getprop sys\.boot_completed/) < first(/^root$/));
    assert.ok(first(/^root$/) < first(/^shell settings put global captive_portal_mode 0$/));
    assert.ok(first(/^shell toybox nc /) < first(/^uninstall sunshine\.driver$/));
    assert.ok(first(/^uninstall sunshine\.driver$/) < first(/^uninstall com\.sunshine\.app$/));
    assert.ok(first(/^uninstall com\.sunshine\.app$/) < first(/^install .*app-agent\.apk$/));
    assert.ok(first(/^install .*app-agent\.apk$/) < first(/^install .*driver-agent\.apk$/));
    assert.ok(first(/^install .*driver-agent\.apk$/) < first(/^push .*emulator-push/));
    assert.ok(first(/^push .*emulator-push/) < first(/^push .*app-agent-update\.apk \/data\/local\/tmp\/sunshine\/app-agent-update\.apk$/));
    assert.ok(!calls.some((c) => /com\.sunshine\.app\.test|androidTest|app-release/.test(c)), 'no test APK of the app and no release APK');
    // API 37: the driver is queryable; the app is not.
    assert.ok(calls.some((c) => /^install -r -t --force-queryable .*driver-agent\.apk$/.test(c)));
    assert.ok(calls.some((c) => /^install -r -t [^-].*app-agent\.apk$/.test(c)));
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

  it('fails the run on a failed scenario and names it, with no list that excuses it', async () => {
    const [opens, pinch, small] = SCENARIOS;
    const dialog = SCENARIOS[7];
    const rulesOf = (root) => {
      const write = (name, text) => {
        const file = path.join(root, name);
        writeFileSync(file, text);
        return file;
      };
      return [
        ...bootedRules(),
        { match: instrumentOf(opens), stdoutFile: write('opens.txt', recorded('instrument-passed.txt', opens)) },
        { match: instrumentOf(pinch), stdoutFile: write('pinch.txt', recorded('instrument-failed.txt', pinch)) },
        { match: instrumentOf(small), stdoutFile: write('small.txt', recorded('instrument-died.txt', small)) },
        { match: instrumentOf(dialog), stdoutFile: write('dialog.txt', recorded('instrument-passed.txt', dialog)) },
        { match: '^logcat -d', stdoutFile: path.join(RECORDED, 'logcat-crash.txt') },
        { match: '^exec-out screencap -p$', stdout: 'PNG' },
      ];
    };
    const root = repository();
    const r = await runWithFakeAdb(root, [], rulesOf(root));
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /\[2\/4\] FAILED map-screen: A pinch zooms \(/);
    assert.match(r.out, /emulator: 4 scenarios, 2 passed, 2 failed, in/);
    assert.match(r.out, /\n {2}FAILED map-screen: A pinch zooms\n/);
    assert.doesNotMatch(r.out + r.err, /known limit/);
    // The part holds them as failed (QA-3).
    const part = JSON.parse(readFileSync(path.join(root, 'android/reports/emulator.json'), 'utf8'));
    assert.deepEqual(part.scenarios.filter((x) => x.result === 'failed').map((x) => x.name), ['A pinch zooms', 'A small window']);
  });

  it('stops a scenario at the real limit and names it so', async () => {
    const root = repository();
    const rules = [...bootedRules(), { match: 'am instrument', sleepMs: 4000, stdout: 'late' }, { match: '^exec-out screencap', stdout: 'PNG' }];
    const r = await runWithFakeAdb(root, ['--name', 'The map opens', '--limit-s', '1'], rules);
    assert.equal(r.code, 1);
    const part = JSON.parse(readFileSync(path.join(root, 'android/reports/targeted.json'), 'utf8'));
    assert.match(part.scenarios[0].failedStep.message, /did not end within 1 s of real time/);
    const calls = r.calls.map((c) => c.join(' '));
    // The app is stopped first and the driver may end by itself; then the driver is stopped too.
    const stops = calls.filter((c) => c.startsWith('shell am force-stop'));
    assert.deepEqual(stops, ['shell am force-stop com.sunshine.app', 'shell am force-stop sunshine.driver; am force-stop com.sunshine.app']);
    assert.ok(calls.indexOf('exec-out screencap -p') < calls.indexOf(stops[0]));
    assert.ok(existsSync(path.join(root, 'android/reports/artifacts', slug(SCENARIOS[0]), 'screenshot.png')));
  });

  it('isolates a timing scenario after its reset, before its instrumentation, and logs how', async () => {
    const root = repository();
    const fast = SCENARIOS.find((x) => x.timing);
    const passed = path.join(root, 'fast.txt');
    writeFileSync(passed, recorded('instrument-passed.txt', fast));
    const rules = [
      ...bootedRules(),
      { match: '^shell head -n 1 /proc/stat', stdout: 'cpu  100 0 0 900 0 0 0 0\ncpu  110 0 0 990 0 0 0 0\n' },
      { match: instrumentOf(fast), stdoutFile: passed },
    ];
    const r = await runWithFakeAdb(root, ['--timing'], rules);
    assert.equal(r.code, 0, r.out + r.err);
    const calls = r.calls.map((c) => c.join(' ')).filter((c) => /^shell (pm clear|\{ wm size|am wait-for-broadcast-idle|head -n 1|am instrument)/.test(c));
    assert.deepEqual(
      calls.map((c) => c.split(' ').slice(0, 3).join(' ')),
      ['shell pm clear', 'shell { wm', 'shell am wait-for-broadcast-idle', 'shell head -n', 'shell am instrument'],
    );
    assert.match(readFileSync(path.join(root, 'android/reports/emulator/timing.log'), 'utf8'), /\[emulator-run\] isolation: quiet after \d+\.\d s \(10 % busy\)/);
  });

  it('lets the device settle before the first scenario of a part only, and logs how', async () => {
    const root = repository();
    const [, pinch, small] = SCENARIOS;
    const write = (name, text) => {
      const file = path.join(root, name);
      writeFileSync(file, text);
      return file;
    };
    const rules = [
      ...bootedRules(),
      { match: '^shell head -n 1 /proc/stat', stdout: 'cpu  100 0 0 900 0 0 0 0\ncpu  120 0 0 1000 0 0 0 0\n' },
      { match: instrumentOf(pinch), stdoutFile: write('pinch.txt', recorded('instrument-passed.txt', pinch)) },
      { match: instrumentOf(small), stdoutFile: write('small.txt', recorded('instrument-passed.txt', small)) },
    ];
    const r = await runWithFakeAdb(root, ['--rule', 'MAP-2'], rules);
    assert.equal(r.code, 0, r.out + r.err);
    const calls = r.calls.map((c) => c.join(' ')).filter((c) => /^shell (pm clear|\{ wm size|am wait-for-broadcast-idle|head -n 1|am instrument)/.test(c));
    assert.deepEqual(
      calls.map((c) => c.split(' ').slice(0, 3).join(' ')),
      ['shell pm clear', 'shell { wm', 'shell am wait-for-broadcast-idle', 'shell head -n', 'shell am instrument', 'shell pm clear', 'shell { wm', 'shell am instrument'],
    );
    const log = readFileSync(path.join(root, 'android/reports/emulator/targeted.log'), 'utf8');
    assert.equal(log.match(/\[emulator-run\] first scenario of the part: quiet after \d+\.\d s \(17 % busy\)/g)?.length, 1);
    const runs = [...log.matchAll(/^===== (.*)$/gm)].map((m) => m[1]);
    assert.equal(runs.length, 2);
    assert.ok(log.indexOf('first scenario of the part') < log.indexOf(`===== ${runs[1]}`));
    assert.equal(SETTLE.boundMs, 30_000);
    assert.equal(SETTLE.busyMax, QUIET.busyMax);
  });

  it('stops at an instrumentation that cannot start', async () => {
    const root = repository();
    const rules = [...bootedRules(), { match: 'am instrument', stdoutFile: path.join(RECORDED, 'instrument-not-found.txt') }];
    const r = await runWithFakeAdb(root, ['--shard', '1/1'], rules);
    assert.equal(r.code, 1);
    assert.match(r.err, /the instrumentation did not start: INSTRUMENTATION_FAILED: sunshine\.driver\/sunshine\.driver\.DriverRunner/);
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
    assert.match(r.out, /\[dry-run\] adb shell "am instrument -w -r --no-hidden-api-checks -e class sunshine\.driver\.DriverScenario/);
    assert.match(r.out, /\[dry-run\] would run /);
    assert.match(r.out, /\[dry-run\] 2 scenarios would run into android\/reports\/shard-1\.json; nothing was written/);
    assert.ok(!existsSync(path.join(root, 'android/reports')));
    assert.deepEqual(r.calls, []);
  });

  /** A self-test scenario's instrumentation: its entry (failed at `failedAt`), the device's verdict and JUnit's end. */
  const selftestOut = (s, { failedAt = null, verdict = null, ran = [], runId = 'run-1' } = {}) => {
    const status = (event, value) => `INSTRUMENTATION_STATUS: sunshine.event=${event}\nINSTRUMENTATION_STATUS: sunshine.json=${JSON.stringify(value)}\nINSTRUMENTATION_STATUS_CODE: 7\n`;
    const entry = failedAt
      ? { capability: s.capability, name: s.name, result: 'failed', durationMs: 5, failedStep: { index: failedAt, text: s.steps[failedAt - 1].text, message: 'the stub ended' }, artifacts: [`artifacts/${slug(s)}/failure.txt`] }
      : { capability: s.capability, name: s.name, result: 'passed', durationMs: 5 };
    return `${status('started', { id: s.id, slug: slug(s), reports: '/sdcard/reports' })}${status('entry', entry)}${status('selftest', { verdict, runId, ran })}INSTRUMENTATION_STATUS: test=scenario\nINSTRUMENTATION_STATUS_CODE: ${verdict ? -2 : 0}\nINSTRUMENTATION_CODE: -1\n`;
  };
  const afterOut = (value) => `INSTRUMENTATION_STATUS: sunshine.event=afterAll\nINSTRUMENTATION_STATUS: sunshine.json=${JSON.stringify(value)}\nINSTRUMENTATION_STATUS_CODE: 7\nINSTRUMENTATION_CODE: -1\n`;
  const SELFTEST = [
    scenario('selftest-base', 'Step 51 launches the stub', { tags: ['@stage-base'], sets: '`T-INT`' }),
    scenario('selftest-base', 'Step 51 fails at a crash', { tags: ['@stage-launch-crash', '@fails-at-1'] }),
    scenario('selftest-terrain', 'Steps 199 to 201 run a case', { caseName: 'ref-2' }),
  ];
  /** The fake adb's rules for the self-test: each scenario's file, then the checks after the suite. */
  const selftestRules = (root, outs, after) => {
    const rules = [...bootedRules()];
    writeFileSync(path.join(root, 'after.txt'), afterOut(after));
    rules.push({ match: 'sunshine.afterAll true', stdoutFile: path.join(root, 'after.txt') });
    for (const [i, s] of SELFTEST.entries()) {
      writeFileSync(path.join(root, `st-${i}.txt`), outs[i]);
      rules.push({ match: instrumentOf(s), stdoutFile: path.join(root, `st-${i}.txt`) });
    }
    rules.push({ match: '^pull .*/artifacts/', pullFiles: { 'failure.txt': 'failed', 'screenshot.png': 'png' } });
    return rules;
  };

  it('runs the whole self-test, judges each scenario by its verdict, then checks the union of its one run', async () => {
    const root = repository({ selftest: SELFTEST });
    const outs = [selftestOut(SELFTEST[0], { ran: [51, 100] }), selftestOut(SELFTEST[1], { failedAt: 1, ran: [51, 7] }), selftestOut(SELFTEST[2], { ran: [199] })];
    const r = await runWithFakeAdb(root, ['--selftest', '--complete'], selftestRules(root, outs, { problems: [], defined: [7, 51, 100, 199] }));
    assert.equal(r.code, 0, r.out + r.err);
    // A @fails-at scenario that fails at its step is as expected, never FAILED, and keeps no artifacts.
    assert.match(r.out, /\[2\/3\] as expected selftest-base: Step 51 fails at a crash/);
    assert.doesNotMatch(r.out, /FAILED/);
    assert.match(r.out, /emulator-selftest: 3 scenarios, 3 as expected, 0 not as expected/);
    assert.match(r.out, /self-test on the emulator: 3 of 3 scenarios as expected; selftest --complete: 4 of 4 Android steps have a definition, 4 of 4 ran on the emulator: passed/);
    assert.ok(!r.calls.some((c) => c[0] === 'pull'));
    assert.ok(!existsSync(path.join(root, 'android/reports/artifacts', slug(SELFTEST[1]))));
    // The files that steps 22 and 199 read on the device: the tiles of T-INT, the case and its dem set's tiles.
    for (const f of ['spec/testdata/mapterhorn/12/1/1.webp', 'spec/cases/ref-2/case.toml', 'spec/testdata/mapterhorn/12/2/2.webp', 'android/harness/src/main/assets/selftest/stages/base.json']) {
      assert.ok(existsSync(path.join(root, 'android/build/emulator-push', f)), f);
    }
    assert.equal(readFileSync(path.join(root, 'android/build/emulator-selftest/.selftest.steps'), 'utf8'), 'run-1\n7 51 100 199\n');
    assert.equal(readFileSync(path.join(root, 'android/build/emulator-selftest/selftest.selected'), 'utf8'), `${SELFTEST.map((s) => s.id).join('\n')}\n`);
    const pushed = r.calls.filter((c) => c[0] === 'push').map((c) => c.at(-1));
    // The compiled files, the driver's update APK (L10), then the self-test's files for the checks after the suite.
    assert.deepEqual(pushed.slice(1), ['/data/local/tmp/sunshine/app-agent-update.apk', '/data/local/tmp/sunshine/android/reports/selftest.json', '/data/local/tmp/sunshine/android/reports/.selftest.steps', '/data/local/tmp/sunshine/android/reports/selftest.selected']);
    const afterAll = r.calls.find((c) => c.join(' ').includes('sunshine.afterAll')).join(' ');
    assert.match(afterAll, /-e sunshine.suite selftest -e sunshine.afterAll true -e sunshine.selected android\/reports\/selftest.selected /);
    assert.doesNotMatch(afterAll, /sunshine.complete/);
    assert.ok(r.calls.filter((c) => c.join(' ').includes('sunshine.scenario64')).every((c) => c.join(' ').includes('-e sunshine.suite selftest')));
    const rec = JSON.parse(readFileSync(recordFile(root, 'emulator-selftest'), 'utf8'));
    assert.equal(rec.shard, null);
    assert.deepEqual(rec.afterAll, { problems: [], defined: [7, 51, 100, 199] });
    assert.deepEqual(
      rec.scenarios.map((x) => [x.verdict, x.ran]),
      [
        [null, [51, 100]],
        [null, [51, 7]],
        [null, [199]],
      ],
    );

    // A verdict that differs, a check after the suite and a step without a definition fail the run.
    const bad = [outs[0], selftestOut(SELFTEST[1], { failedAt: 2, verdict: 'expected to fail at step 1, failed at step 2', ran: [51] }), outs[2]];
    const vocabulary = 'step 100: STEPS.md 4.8 says it does not need the emulator, its definition (Base.kt) is marked emulator-only';
    const r2 = await runWithFakeAdb(root, ['--selftest', '--complete'], selftestRules(root, bad, { problems: [vocabulary], defined: [51, 100, 199] }));
    assert.equal(r2.code, 1);
    assert.match(r2.out, /\[2\/3\] NOT AS EXPECTED selftest-base: Step 51 fails at a crash \([\d.]+ s\)\n {4}expected to fail at step 1, failed at step 2/);
    assert.match(r2.out, /FAILED, 3 problems\n {2}selftest-base: Step 51 fails at a crash: expected to fail at step 1, failed at step 2\n {2}step 100: STEPS\.md 4\.8[^\n]*\n {2}step 7 `step pattern 7` has no definition/);
    assert.ok(existsSync(path.join(root, 'android/reports/artifacts', slug(SELFTEST[1]), 'failure.txt')));
  });

  it('runs the self-test in parts and checks their union once, naming a part that is missing', async () => {
    const root = repository({ selftest: SELFTEST });
    const outs = [selftestOut(SELFTEST[0], { ran: [51, 100] }), selftestOut(SELFTEST[1], { failedAt: 1, ran: [51, 7] }), selftestOut(SELFTEST[2], { ran: [199] })];
    const rules = selftestRules(root, outs, { problems: [], defined: [7, 51, 100, 199] });
    for (const n of [1, 2]) {
      const r = await runWithFakeAdb(root, ['--selftest', '--shard', `${n}/2`], rules);
      assert.equal(r.code, 0, r.out + r.err);
      const mine = selftestSelection(SELFTEST, { shard: { n, m: 2 } });
      assert.match(r.out, new RegExp(`self-test on the emulator: ${mine.length} scenarios, part ${n} of 2 into the part emulator-selftest-${n}`));
      assert.match(r.out, new RegExp(`part ${n} of 2: ${mine.length} scenarios as expected`));
      assert.equal(r.calls.filter((c) => c.join(' ').includes('sunshine.scenario64')).length, mine.length);
      assert.deepEqual(
        JSON.parse(readFileSync(path.join(root, `android/reports/emulator-selftest-${n}.json`), 'utf8')).scenarios.length,
        mine.length,
      );
      assert.deepEqual(JSON.parse(readFileSync(recordFile(root, `emulator-selftest-${n}`), 'utf8')).shard, { n, m: 2 });
    }
    const summaryFile = path.join(root, 'summary.md');
    const union = await runWithFakeAdb(root, ['--selftest-union', '--complete', '--summary', summaryFile], []);
    assert.equal(union.code, 0, union.out + union.err);
    assert.deepEqual(union.calls, []);
    assert.match(union.out, /2 records \(emulator-selftest-1, emulator-selftest-2\) of 3 scenarios/);
    assert.match(union.out, /self-test on the emulator in 2 parts: 3 of 3 scenarios as expected; selftest --complete: 4 of 4 Android steps have a definition, 4 of 4 ran on the emulator: passed/);
    assert.match(readFileSync(summaryFile, 'utf8'), /4 of 4 Android steps have a definition, 4 of 4 ran on the emulator\.\n\n\*\*Passed:\*\*/);
    const merged = JSON.parse(readFileSync(path.join(root, 'android/reports/emulator-selftest.json'), 'utf8'));
    assert.deepEqual(merged.parts, ['emulator-selftest']);
    assert.equal(merged.scenarios.length, 3);

    rmSync(recordFile(root, 'emulator-selftest-2'));
    const missing = await runWithFakeAdb(root, ['--selftest-union', '--complete', '--summary', summaryFile], []);
    assert.equal(missing.code, 1);
    assert.match(missing.out, /part 2 of 2 left no record: its scenarios did not run/);
    for (const s of selftestSelection(SELFTEST, { shard: { n: 2, m: 2 } })) assert.match(missing.out, new RegExp(`${s.id}: ran in no part`));
    assert.match(readFileSync(summaryFile, 'utf8'), /\*\*\d+ problems:\*\*\n\n- part 2 of 2 left no record/);

    // A part that ends early leaves the record of what it ran.
    const [first, second] = selftestSelection(SELFTEST, { shard: { n: 1, m: 1 } });
    const early = [...rules];
    early.splice(early.findIndex((x) => x.match === instrumentOf(second)), 0, { match: instrumentOf(second), stdoutFile: path.join(RECORDED, 'instrument-not-found.txt') });
    const cut = await runWithFakeAdb(root, ['--selftest', '--shard', '1/1'], early);
    assert.equal(cut.code, 1);
    const partial = JSON.parse(readFileSync(recordFile(root, 'emulator-selftest-1'), 'utf8'));
    assert.deepEqual(
      partial.scenarios.map((x) => x.id),
      [first.id],
    );
    assert.deepEqual(partial.afterAll, { error: 'the run ended before the checks after the suite' });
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
    assert.equal(r.out, 'count=13\nshards=[1,2,3,4,5,6,7,8,9,10,11,12,13]\ndevices-part=shard-14\ndevice-profiles=android-10 no-play\nselftest-count=1\nselftest-parts=[1]\n');
    assert.match(r.err, /plan: 4 scenarios in 13 shards on default/);
    const many = Array.from({ length: 400 }, (_, i) => scenario('selftest-x', `s${i}`));
    const big = await runWithFakeAdb(repository({ selftest: [...many, restartScenario('r1'), restartScenario('r2', 219)] }), ['--plan'], []);
    assert.match(big.out, /selftest-count=4\nselftest-parts=\[1,2,3,4\]\n$/);
    assert.match(big.err, /the self-test's 400 scenarios outside the restarts set at 7 s each, about 47 min, in 4 parts of at most 900 s \(about 100 scenarios each\), and its 2 scenarios of the restarts set in the part emulator-selftest-restarts/);
    assert.deepEqual(r.calls, []);
  });

  it('prints the plan of a pull request: the shards that its device scenarios need', async () => {
    const tiered = SCENARIOS.map((s) => ({ ...s, device: s.name === 'A pinch zooms' || s.emulator }));
    const r = await runWithFakeAdb(repository({ scenarios: tiered }), ['--plan', '--tier', 'pull-request'], []);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out, 'count=1\nshards=[1]\ndevices-part=shard-2\ndevice-profiles=android-10 no-play\nselftest-count=1\nselftest-parts=[1]\n');
    assert.match(r.err, /plan: a pull request: 2 device scenarios in 1 shards on default \(about 1 min of scenarios, at most 480 s a shard\), 2 scenarios that are no device scenarios with the JVM run alone \(STEPS\.md 4\.8\)/);
    const main = await runWithFakeAdb(repository({ scenarios: tiered }), ['--plan', '--tier', 'main'], []);
    assert.match(main.out, /^count=13\n/);
    assert.doesNotMatch(main.err, /a pull request/);
    const none = await runWithFakeAdb(repository(), ['--plan', '--tier', 'pull-request'], []);
    assert.equal(none.code, 1, none.err);
    assert.equal(none.out, '');
    assert.match(none.err, /does not say whether it is a device scenario/);
  });
});

describe('the driver\'s network (change emulator-driver 5g, N2)', () => {
  it('validates without a probe, turns private DNS off and rejects every packet but loopback\'s, first in OUTPUT and once', () => {
    const c = networkCommands();
    assert.deepEqual(c.slice(0, 2), ['settings put global captive_portal_mode 0', 'settings put global private_dns_mode off']);
    for (const tool of ['iptables', 'ip6tables']) {
      assert.ok(c.includes(`${tool} -C OUTPUT -j REJECT 2>/dev/null || { ${tool} -I OUTPUT 1 -j REJECT && ${tool} -I OUTPUT 1 -o lo -j ACCEPT; }`));
    }
    assert.equal(c.length, 4);
  });

  it('switches airplane mode by cmd connectivity from API 30 and by the setting and its broadcast before', () => {
    assert.equal(airplaneCommand(37, true), 'cmd connectivity airplane-mode enable');
    assert.equal(airplaneCommand(31, false), 'cmd connectivity airplane-mode disable');
    assert.equal(airplaneCommand(29, true), 'settings put global airplane_mode_on 1 && am broadcast -a android.intent.action.AIRPLANE_MODE --ez state true && svc wifi disable && svc data disable');
    assert.equal(airplaneCommand(29, false), 'settings put global airplane_mode_on 0 && am broadcast -a android.intent.action.AIRPLANE_MODE --ez state false && svc wifi enable && svc data enable');
  });

  it('reads a validated network from a network agent\'s line only', () => {
    assert.equal(hasValidatedNetwork('Current Networks:\n  NetworkAgentInfo{network{100}  handle{1} ni{WIFI CONNECTED extra: } Capabilities: INTERNET&NOT_RESTRICTED&TRUSTED&VALIDATED&NOT_VPN}\n'), true);
    assert.equal(hasValidatedNetwork('  NetworkAgentInfo{network{100} Capabilities: INTERNET&NOT_RESTRICTED}\nNetworkRequest [ REQUEST id=1, [ Capabilities: INTERNET&VALIDATED ] ]\n'), false);
    assert.equal(hasValidatedNetwork(''), false);
  });

  it('tries adb root again after the device is back when adbd closed the connection, three times in all', async () => {
    const fake = (codes) => {
      const calls = [];
      return { calls, dryRun: false, run: async (args) => { calls.push(args[0]); return args[0] === 'root' ? { code: codes.shift(), out: '', err: 'adb: unable to connect for root: closed' } : { code: 0, out: '', err: '' }; } };
    };
    const once = fake([1, 0]);
    await rootAdb(once);
    assert.deepEqual(once.calls, ['root', 'wait-for-device', 'root', 'wait-for-device']);
    const never = fake([1, 1, 1]);
    await assert.rejects(rootAdb(never), /adb root failed three times: adb: unable to connect for root: closed/);
    assert.equal(never.calls.length, 6);
  });
});

describe('meanPhases', () => {
  it('averages each phase over the results that carry it, ignoring non-numbers', () => {
    const results = [{ phases: { reset: 1000, instrument: 4000, read: 300 } }, { phases: { reset: 2000, instrument: 5000, read: 'x' } }, {}];
    assert.deepEqual(meanPhases(results), { reset: 1500, instrument: 4500, read: 300 });
  });
  it('is empty without phases', () => {
    assert.deepEqual(meanPhases([{}, { phases: {} }]), {});
  });
});

describe('totalPhases', () => {
  it('sums the phases of a prefix, largest first, with how many results carry each', () => {
    const results = [{ phases: { 'step 51': 2000, 'step 102': 100, reset: 5 } }, { phases: { 'step 51': 1000 } }];
    assert.deepEqual(totalPhases(results, 'step '), [['step 51', 3000, 2], ['step 102', 100, 1]]);
  });
});

describe("the driver's update (change emulator-driver, L10)", () => {
  it('reads the installed version code from pm list packages', () => {
    assert.equal(versionCodeOf('package:com.sunshine.app versionCode:101\n'), '101');
    assert.equal(versionCodeOf('package:com.sunshine.app.test versionCode:1\npackage:com.sunshine.app versionCode:100\n'), '100');
    assert.equal(versionCodeOf('package:com.sunshine.app.test versionCode:1\n'), null);
    assert.equal(versionCodeOf(''), null);
  });
});
