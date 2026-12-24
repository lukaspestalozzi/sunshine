// The tests of simulator.mjs: which job and which device a scenario gets, and one run with programs
// in place of Xcode's. What the real ones do, only macOS shows.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { loadVocabulary, matchStep } from '../../tools/spec/lib/steps-doc.mjs';
import { isBehaviour, isJourney, readFeature, readFeatures, stepNumbers } from './features.mjs';
import { programOptions } from './run.mjs';
import { chooseRuntime, deviceType, galleryFeature, galleryText, jobOf, journeysOf, readArguments, selftestFor, simulate, table, timeLeft, windowOf } from './simulator.mjs';

const vocabulary = loadVocabulary(DEFAULT_ROOT);
const numbersOf = stepNumbers(vocabulary);
const features = mkdtempSync(path.join(os.tmpdir(), 'ios-features-'));
let all = [];
before(() => {
  const r = spawnSync(process.execPath, ['tools/spec/generate.mjs', '--platform', 'ios', '--out', features], { cwd: DEFAULT_ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  all = readFeatures(features);
});
after(() => rmSync(features, { recursive: true, force: true }));

const scenario = (tags, ...steps) => ({ tags, steps });

describe('what runs where', () => {
  test('a journey goes by its window, and another scenario has no job', () => {
    assert.equal(jobOf(scenario(['ios', 'journey'])), 'journeys');
    assert.equal(jobOf(scenario(['ios', 'journey', 'window-402x874'])), 'journeys');
    assert.equal(jobOf(scenario(['ios', 'journey', 'window-820x1180'])), 'devices');
    assert.equal(jobOf(scenario(['ios', 'window-820x1180'])), null);
    assert.equal(windowOf(scenario(['window-667x375'])), '375x667');
  });

  test('every journey is in one job, and both jobs have some', () => {
    const [journeys, devices] = ['journeys', 'devices'].map((job) => journeysOf(job, features));
    assert.ok(journeys.length > 0 && devices.length > 0);
    assert.deepEqual([...journeys, ...devices].sort(), all.filter(isJourney).map((s) => s.id).sort());
  });

  test('the self-test on the simulator has the scenarios whose steps its runs use, and the pairs of the isolation', () => {
    const own = selftestFor(
      [{ id: 'used', steps: ['a', 'own'] }, { id: 'unused', steps: ['a', 'b'] }, { id: 'pair', capability: 'isolation', steps: ['b'] }],
      [scenario(['journey'], 'a'), scenario(['ios'], 'b')], (text) => ({ a: 1, b: 2 })[text]);
    assert.deepEqual(own.map((s) => s.id), ['used', 'pair']);
  });

  test('every window that a scenario of the app states has a device', () => {
    const { devices, default: standard } = table();
    assert.ok(devices[standard]);
    for (const s of all) assert.ok(devices[windowOf(s)], `${s.id}: ${windowOf(s)}`);
  });

  test('a scenario that resizes the window runs on the iPad', () => {
    for (const s of all.filter(isBehaviour)) if (numbersOf(s).includes(251)) assert.equal(windowOf(s), '820x1180', s.id);
  });

  test('the gallery is written with the steps of the vocabulary, for windows that have a device', () => {
    const { views } = JSON.parse(readFileSync(path.join(DEFAULT_ROOT, 'ios/harness/gallery.json'), 'utf8'));
    const read = readFeature(galleryFeature(views));
    assert.equal(new Set(read.map((s) => s.name)).size, views.length);
    for (const s of read) {
      assert.ok(table().devices[windowOf(s)], s.name);
      for (const step of s.steps) assert.equal(matchStep(vocabulary, step).length, 1, `${s.name}: ${step}`);
    }
  });
});

test('the gallery takes the name as run.mjs hands it on', () => {
  assert.equal(galleryText(programOptions({ name: 'dialog' })), 'dialog');
  assert.equal(galleryText([]), undefined);
  assert.throws(() => galleryText(programOptions({ rule: 'VIEW-1' })), /gallery takes only --name/);
});

test('the program ends before the job does, and has no limit without a job', () => {
  assert.deepEqual(timeLeft('', 0), { options: [], limitMs: null });
  assert.deepEqual(timeLeft('600', 0), { options: ['--minutes', '10.00'], limitMs: 1_860_000 });
  assert.deepEqual(timeLeft('600', 700_000), { options: ['--minutes', '0.00'], limitMs: 1_260_000 });
});

test('chooses the newest usable runtime of the version', () => {
  const runtimes = [['iOS 26.5', '26.5', true], ['iOS 27.2', '27.2', true], ['iOS 27.10', '27.10', true], ['iOS 27.11', '27.11', false], ['tvOS 27.12', '27.12', true]]
    .map(([name, version, isAvailable]) => ({ name, version, isAvailable, identifier: `com.apple.CoreSimulator.SimRuntime.${name.replace(/[ .]/g, '-')}` }));
  runtimes.push({ name: 'iOS 27.12', version: '27.12', isAvailable: true, identifier: 'com.apple.CoreSimulator.SimRuntime.iOS-27-12-iPhone' });
  assert.equal(chooseRuntime({ runtimes }, '27').version, '27.10');
  assert.equal(chooseRuntime({ runtimes }, 26).version, '26.5');
  assert.throws(() => chooseRuntime({ runtimes }, '28'), /no simulator runtime of iOS 28 here: iOS 26.5/);
});

test('finds a device type by its name or by its identifier', () => {
  const types = [{ name: 'iPad (A16)', identifier: 'a.b' }, { name: 'iPhone SE (3. Generation)', identifier: 'com.apple.CoreSimulator.SimDeviceType.iPhone-SE-3rd-generation' }];
  assert.equal(deviceType(types, 'iPad (A16)'), 'a.b');
  assert.equal(deviceType(types, 'iPhone SE (3rd generation)'), types[1].identifier);
  assert.throws(() => deviceType(types, 'iPhone 17'), /no simulator iPhone 17/);
});

test('reads its options and hands the others on', () => {
  const read = readArguments(['scenarios', '--runtime', '27', '--only', 'rule=VIEW-1', '--seed', '4', '--allow-missing']);
  assert.deepEqual([read.what, read.major, read.runtime, read.selection, read.rest], ['scenarios', '27', true, ['--only', 'rule=VIEW-1'], ['--seed', '4', '--allow-missing']]);
  assert.throws(() => readArguments(['all']), /one of cases, devices/);
  assert.throws(() => readArguments(['scenarios', '--runtime']), /needs a value/);
});

describe('a run with programs in place of Xcode\'s', () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'ios-simulator-'));
  const products = path.join(DEFAULT_ROOT, 'ios/build/products');
  const kept = path.join(folder, 'products');
  const calls = path.join(folder, 'calls');
  const program = (name, body) => {
    const file = path.join(folder, name);
    writeFileSync(file, `#!/bin/sh\necho "${path.basename(name)} $*" >> "${calls}"\n${body}\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const log = () => readFileSync(calls, 'utf8').trim().split('\n');

  before(() => {
    // A built app of a developer's Mac comes back afterwards.
    if (existsSync(products)) renameSync(products, kept);
    mkdirSync(path.join(folder, 'test/Release-iphonesimulator'), { recursive: true });
    mkdirSync(products, { recursive: true });
  });
  after(() => {
    rmSync(products, { recursive: true, force: true });
    if (existsSync(kept)) renameSync(kept, products);
    rmSync(folder, { recursive: true, force: true });
  });

  const run = async (argv, driver, hands = 'echo "Executed 3 tests"; sleep 0.2') => {
    writeFileSync(calls, '');
    program('test/sunshine-test', driver);
    assert.equal(spawnSync('tar', ['-cf', path.join(products, 'test-products.tar'), '-C', folder, 'test']).status, 0);
    const xcrun = program('xcrun', `case "$*" in
      *"list runtimes"*) echo '{"runtimes": [{"name": "iOS 27.1", "version": "27.1", "isAvailable": true, "identifier": "com.apple.CoreSimulator.SimRuntime.iOS-27-1"}]}' ;;
      *"list devicetypes"*) echo '{"devicetypes": [{"name": "iPhone 17", "identifier": "t17"}, {"name": "iPad (A16)", "identifier": "tpad"}]}' ;;
      *"simctl create"*) echo UDID ;;
    esac`);
    const xcodebuild = program('xcodebuild', hands);
    return simulate([...argv, '--runtime', '27'], { xcrun, xcodebuild });
  };

  test('the self-test: a new simulator, the XCTests, Hands, the driver with the stub, and the end of it', async () => {
    const code = await run(['selftest'], `cp "$SUNSHINE_SIMULATOR" "${folder}/settings.json"`);
    assert.equal(code, 0);
    const lines = log();
    const at = (pattern) => {
      const i = lines.findIndex((l) => pattern.test(l));
      assert.ok(i >= 0, `${pattern}\n${lines.join('\n')}`);
      return i;
    };
    const order = [/simctl create sunshine-402x874 t17 \S*iOS-27-1/, /bootstatus UDID -b/, /-only-testing:SunshineAppleTests/, /-only-testing:Hands\/Hands\/testServe/, /simctl shutdown UDID/, /simctl delete UDID/].map(at);
    assert.deepEqual(order, order.toSorted((a, b) => a - b));
    at(/^sunshine-test selftest --scenarios ios\/build\/selftest\.txt --device simulator$/);
    const settings = JSON.parse(readFileSync(path.join(folder, 'settings.json'), 'utf8'));
    assert.match(settings.app, /^\/.*Release-iphonesimulator\/SunshineHarnessApp\.app$/);
    assert.deepEqual([settings.udid, settings.runtime, settings.type, settings.width, settings.height, settings.isStub], ['UDID', 'iOS 27.1', 'iPhone 17', 402, 874, true]);
  });

  test('the first part of the self-test has the XCTests, the others have not', async () => {
    for (const [shard, count] of [['1/2', 1], ['2/2', 0]]) {
      assert.equal(await run(['selftest', '--shard', shard], ':'), 0);
      const lines = log();
      assert.equal(lines.filter((l) => /SunshineAppleTests/.test(l)).length, count);
      assert.ok(lines.includes(`sunshine-test selftest --scenarios ios/build/selftest.txt --shard ${shard} --device simulator`), lines.join('\n'));
    }
  });

  test('a failure of the driver is the result, with the logs taken before the simulator goes', async () => {
    assert.equal(await run(['selftest'], 'exit 1'), 1);
    const lines = log();
    const screen = lines.findIndex((l) => /io UDID screenshot/.test(l));
    assert.ok(screen >= 0 && screen < lines.findIndex((l) => /simctl delete UDID/.test(l)));
  });

  test('Hands that ends is started again once the simulator is up, and given up when it never works', async () => {
    assert.equal(await run(['scenarios', '--only', 'rule=APPLE-1'], `case "$*" in *--list*) echo 'screens-and-navigation: Journey: Interrupted and back' ;; *) sleep 1 ;; esac`, 'exit 65'), 0);
    const lines = log().filter((l) => /testServe|bootstatus/.test(l)).map((l) => (/testServe/.test(l) ? 'Hands' : 'boot'));
    assert.deepEqual(lines, ['boot', 'Hands', 'boot', 'Hands', 'boot', 'Hands', 'boot', 'Hands']);
  });

  test('Hands that cannot touch the simulator is ended at once and started again', async () => {
    const since = Date.now();
    const once = `[ -e "${folder}/second" ] && exit 0; touch "${folder}/second"; echo "Hands-Runner Failed to initialize for UI testing: Timed out waiting for AX loaded notification"; exec sleep 30`;
    assert.equal(await run(['selftest', '--shard', '2/2'], 'sleep 2', once), 0);
    assert.ok(log().filter((l) => /testServe/.test(l)).length > 1);
    assert.ok(Date.now() - since < 20_000);
  });

  test('chosen scenarios of two windows run on two devices, one after the other', async () => {
    const ids = ['platform-ios: Journey: An iPad turned and in half its width', 'screens-and-navigation: Journey: Interrupted and back'];
    const code = await run(['scenarios', '--only', 'rule=APPLE-1', '--seed', '3'], `case "$*" in *--list*) echo "${ids.join('\n')}" ;; esac`);
    assert.equal(code, 0);
    const lines = log();
    assert.ok(lines.includes('sunshine-test scenarios --list --allow-missing --only rule=APPLE-1'), lines.join('\n'));
    assert.deepEqual(lines.filter((l) => /simctl (create|delete)/.test(l)).map((l) => l.replace('xcrun simctl ', '').replace(/ \S*SimRuntime\S*/, '')).sort(), ['create sunshine-402x874 t17', 'create sunshine-820x1180 tpad', 'delete UDID', 'delete UDID'].sort());
    const runs = lines.filter((l) => /^sunshine-test scenarios --scenarios/.test(l));
    assert.equal(runs.length, 2);
    for (const window of ['820x1180', '402x874']) assert.ok(runs.some((l) => l.includes(`--part targeted-${window} --seed 3 --device simulator`)), runs.join('\n'));
  });

  test('the media analysis is switched off before anything runs, and a refusal stops nothing', async () => {
    assert.equal(await run(['selftest', '--shard', '2/2'], ':'), 0);
    const lines = log();
    const off = ['disable', 'bootout'].map((verb) => lines.indexOf(`xcrun simctl spawn UDID launchctl ${verb} system/com.apple.mediaanalysisd`));
    assert.ok(off.every((i) => i > 0 && i < lines.findIndex((l) => /testServe/.test(l))), lines.join('\n'));
  });

  test('without a choice, scenarios says what runs what counts', async () => {
    await assert.rejects(run(['scenarios'], ':'), /sim journeys/);
  });

  test('without a build it says how to make one', async () => {
    rmSync(path.join(products, 'test-products.tar'));
    await assert.rejects(simulate(['selftest', '--runtime', '27']), /nothing is built: node ios\/scripts\/run.mjs app/);
  });
});
