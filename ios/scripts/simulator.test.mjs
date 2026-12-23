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
import { isBehaviour, readFeature, readFeatures, stepNumbers } from './features.mjs';
import { programOptions } from './run.mjs';
import { chooseRuntime, deviceType, galleryFeature, galleryText, IOS27, jobOf, listed, readArguments, simulate, table, timeLeft, windowOf } from './simulator.mjs';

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
  test('a scenario goes by its window and by its steps', () => {
    const job = (tags, numbers, ...steps) => jobOf(scenario(tags, ...steps), numbers);
    assert.equal(job(['ios'], [51, 100]), 'scenarios');
    assert.equal(job(['ios', 'window-402x874'], [44, 51]), 'scenarios');
    assert.equal(job(['ios', 'window-820x1180'], [51, 54]), 'devices');
    assert.equal(job(['ios'], [51, 58, 60]), 'restarts');
    assert.equal(job(['ios'], [51, 54]), 'process');
    assert.equal(job(['ios'], [48, 51], "the device's 12-hour clock is on"), 'process');
    assert.equal(job(['ios'], [48, 51], "the device's dark mode is on"), 'scenarios');
    assert.equal(windowOf(scenario(['window-667x375'])), '375x667');
  });

  test('every window that a scenario of the app states has a device', () => {
    const { devices, default: standard } = table();
    assert.ok(devices[standard]);
    for (const s of all) assert.ok(devices[windowOf(s)], `${s.id}: ${windowOf(s)}`);
  });

  test('a scenario that resizes the window runs on the iPad, one that restarts the device in a job of its own', () => {
    for (const s of all.filter(isBehaviour)) {
      const numbers = numbersOf(s);
      if (numbers.includes(251)) assert.equal(windowOf(s), '820x1180', s.id);
      if (numbers.includes(60)) assert.equal(jobOf(s, numbers), 'restarts', s.id);
    }
  });

  test('the list for the newest iOS names scenarios of the app, each once, and of every capability', () => {
    const names = listed(readFileSync(path.join(DEFAULT_ROOT, IOS27), 'utf8'));
    assert.equal(new Set(names).size, names.length);
    const known = new Map(all.filter(isBehaviour).map((s) => [s.id, s]));
    for (const name of names) assert.ok(known.has(name), `${IOS27}: no scenario ${name}`);
    const capabilities = new Set(names.map((n) => known.get(n).capability));
    for (const s of known.values()) assert.ok(capabilities.has(s.capability), `${IOS27} has no scenario of ${s.capability}`);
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
  assert.deepEqual(timeLeft('600', 0), { options: ['--minutes', '10.00'], limitMs: 960_000 });
  assert.deepEqual(timeLeft('600', 700_000), { options: ['--minutes', '0.00'], limitMs: 360_000 });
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
    at(/^sunshine-test selftest --device simulator$/);
    const settings = JSON.parse(readFileSync(path.join(folder, 'settings.json'), 'utf8'));
    assert.match(settings.app, /^\/.*Release-iphonesimulator\/SunshineHarnessApp\.app$/);
    assert.deepEqual([settings.udid, settings.runtime, settings.type, settings.width, settings.height, settings.isStub], ['UDID', 'iOS 27.1', 'iPhone 17', 402, 874, true]);
  });

  test('the first part of the self-test has the XCTests, the others have not', async () => {
    for (const [shard, count] of [['1/2', 1], ['2/2', 0]]) {
      assert.equal(await run(['selftest', '--shard', shard, '--complete'], ':'), 0);
      const lines = log();
      assert.equal(lines.filter((l) => /SunshineAppleTests/.test(l)).length, count);
      assert.ok(lines.includes(`sunshine-test selftest --shard ${shard} --complete --device simulator`), lines.join('\n'));
    }
  });

  test('a failure of the driver is the result, with the logs taken before the simulator goes', async () => {
    assert.equal(await run(['selftest'], 'exit 1'), 1);
    const lines = log();
    const screen = lines.findIndex((l) => /io UDID screenshot/.test(l));
    assert.ok(screen >= 0 && screen < lines.findIndex((l) => /simctl delete UDID/.test(l)));
  });

  test('Hands that ends is started again once the simulator is up, and given up when it never works', async () => {
    assert.equal(await run(['scenarios', '--only', 'rule=APPLE-1'], `case "$*" in *--list*) echo 'map-screen: The map fills the whole screen of an iPhone' ;; *) sleep 1 ;; esac`, 'exit 65'), 0);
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
    const ids = ['platform-ios: The app runs on an iPad in portrait and in landscape', 'map-screen: The map fills the whole screen of an iPhone'];
    const code = await run(['scenarios', '--only', 'rule=APPLE-1', '--seed', '3'], `case "$*" in *--list*) echo "${ids.join('\n')}" ;; esac`);
    assert.equal(code, 0);
    const lines = log();
    assert.ok(lines.includes('sunshine-test scenarios --list --allow-missing --only rule=APPLE-1'), lines.join('\n'));
    assert.deepEqual(lines.filter((l) => /simctl (create|delete)/.test(l)).map((l) => l.replace('xcrun simctl ', '').replace(/ \S*SimRuntime\S*/, '')).sort(), ['create sunshine-402x874 t17', 'create sunshine-820x1180 tpad', 'delete UDID', 'delete UDID'].sort());
    const runs = lines.filter((l) => /^sunshine-test scenarios --scenarios/.test(l));
    assert.equal(runs.length, 2);
    for (const window of ['820x1180', '402x874']) assert.ok(runs.some((l) => l.includes(`--part targeted-${window} --seed 3 --device simulator`)), runs.join('\n'));
  });

  test('without a build it says how to make one', async () => {
    rmSync(path.join(products, 'test-products.tar'));
    await assert.rejects(simulate(['selftest', '--runtime', '27']), /nothing is built: node ios\/scripts\/run.mjs app/);
  });
});
