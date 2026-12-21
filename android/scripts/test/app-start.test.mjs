// The tests of app-start.mjs (design D7, review finding A-R5): the options, the readings of the
// device's answers (the launcher activity, the dump of the UI, the default network, the process,
// the crashes and ANRs in the log), then whole runs against the fake `adb` of emulator-run.mjs's
// tests (fixtures/fake-adb.mjs) on the PATH. No device and no emulator.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { launcherOf, MAP_SCREEN, networkOff, parseArgs, pidOf, problemsOf, showsMapScreen, UsageError } from '../app-start.mjs';

const SCRIPT = fileURLToPath(new URL('../app-start.mjs', import.meta.url));
const FAKE_ADB = fileURLToPath(new URL('./fixtures/fake-adb.mjs', import.meta.url));

const temps = [];
function temp() {
  const dir = mkdtempSync(path.join(tmpdir(), 'app-start-'));
  temps.push(dir);
  return dir;
}
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** A dump of the UI as `uiautomator dump` writes it, with the app's map screen or another element. */
function dump({ id = MAP_SCREEN, pkg = 'com.sunshine.app' } = {}) {
  return (
    `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">` +
    `<node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="${pkg}" bounds="[0,0][800,1700]">` +
    `<node index="0" text="" resource-id="${id}" class="android.view.View" package="${pkg}" bounds="[0,0][800,1700]">` +
    `<node index="0" text="46.8182° N, 8.2275° E" resource-id="coordinates-text" class="android.widget.TextView" package="${pkg}" bounds="[104,92][415,133]" />` +
    '</node></node></hierarchy>'
  );
}

const CRASH = [
  '12-17 08:39:01.100  4321  4321 E AndroidRuntime: FATAL EXCEPTION: main',
  '12-17 08:39:01.100  4321  4321 E AndroidRuntime: Process: com.sunshine.app, PID: 4321',
  '12-17 08:39:01.100  4321  4321 E AndroidRuntime: java.lang.IllegalStateException: no network engine',
  '12-17 08:39:01.100  4321  4321 E AndroidRuntime: \tat sunshine.app.AppGraph.<init>(AppGraph.kt:42)',
].join('\n');

describe('the options', () => {
  it('takes the APK, the serial, the bounds, the root and --dry-run', () => {
    assert.deepEqual(parseArgs(['--apk', 'x.apk', '--serial', 'emulator-5554', '--limit-s', '20', '--hold-s', '0', '--network-s', '3', '--root', '/r', '--dry-run']), {
      apk: 'x.apk',
      serial: 'emulator-5554',
      limitS: 20,
      holdS: 0,
      networkS: 3,
      root: '/r',
      dryRun: true,
    });
  });

  it('refuses what it does not know and bounds that are no whole seconds', () => {
    assert.throws(() => parseArgs(['--selftest']), UsageError);
    assert.throws(() => parseArgs(['--apk']), /needs a value/);
    assert.throws(() => parseArgs(['--limit-s', '0']), /--limit-s is a whole number/);
    assert.throws(() => parseArgs(['--hold-s', '1.5']), /--hold-s is a whole number/);
  });
});

describe('the readings of the device', () => {
  it('finds the launcher activity that the launcher intent resolves to', () => {
    const answer = 'priority=0 preferredOrder=0 match=0x108000 specificIndex=-1 isDefault=true\ncom.sunshine.app/sunshine.app.ui.MainActivity\n';
    assert.equal(launcherOf(answer), 'com.sunshine.app/sunshine.app.ui.MainActivity');
    assert.equal(launcherOf('No activity found\n'), null);
    assert.equal(launcherOf('com.sunshine.app.test/sunshine.emulator.X\n'), null);
  });

  it('reads the map screen from the dump only as an element of the app', () => {
    assert.ok(showsMapScreen(dump()));
    assert.ok(showsMapScreen(dump({ id: `com.sunshine.app:id/${MAP_SCREEN}` })));
    assert.ok(!showsMapScreen(dump({ id: 'settings-page' })));
    assert.ok(!showsMapScreen(dump({ pkg: 'com.google.android.apps.nexuslauncher' })));
    assert.ok(!showsMapScreen('ERROR: could not get idle state.\n'));
  });

  it('reads that no network is the default one', () => {
    assert.ok(networkOff('NetworkProviders for:\n\nActive default network: none\n\nCurrent network preferences:\n'));
    assert.ok(!networkOff('Active default network: 100\n'));
    assert.ok(!networkOff(''));
  });

  it('reads the process id', () => {
    assert.equal(pidOf('4321\n'), 4321);
    assert.equal(pidOf(''), null);
  });

  it('finds the app\'s crashes and ANRs in the log, and nothing of other processes', () => {
    const other = CRASH.replaceAll('com.sunshine.app,', 'com.google.android.gms,');
    const anr = '12-17 08:39:02.000   622   650 E ActivityManager: ANR in com.sunshine.app (com.sunshine.app/sunshine.app.ui.MainActivity)';
    const testAnr = '12-17 08:39:02.000   622   650 E ActivityManager: ANR in com.sunshine.app.test';
    assert.deepEqual(problemsOf(`${other}\n${testAnr}\n`), []);
    assert.deepEqual(problemsOf(`${CRASH}\n${anr}\n`), [
      'FATAL EXCEPTION: main | Process: com.sunshine.app, PID: 4321 | java.lang.IllegalStateException: no network engine',
      'ANR in com.sunshine.app (com.sunshine.app/sunshine.app.ui.MainActivity)',
    ]);
    assert.equal(problemsOf(CRASH.replace('com.sunshine.app,', 'com.sunshine.app:work,')).length, 1);
  });
});

/** Runs the script with the fake adb on the PATH; resolves { code, out, err, calls }. */
function runWithFakeAdb(root, args, rules) {
  const bin = temp();
  writeFileSync(path.join(bin, 'adb'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_ADB}" "$@"\n`);
  chmodSync(path.join(bin, 'adb'), 0o755);
  const plan = path.join(bin, 'plan.json');
  const log = path.join(bin, 'calls.jsonl');
  writeFileSync(plan, JSON.stringify(rules));
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, FAKE_ADB_PLAN: plan, FAKE_ADB_LOG: log, ANDROID_HOME: '/nowhere', ANDROID_SDK_ROOT: '' };
  delete env.ADB;
  delete env.ANDROID_SERIAL;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SCRIPT, '--root', root, ...args], { env });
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
            .map((c) => c.join(' '))
        : [];
      resolve({ code, out, err, calls });
    });
  });
}

/** A repository with the delivered APK where the run takes it. */
function repository() {
  const root = temp();
  const apk = path.join(root, 'android/app/build/outputs/apk/release/app-release.apk');
  mkdirSync(path.dirname(apk), { recursive: true });
  writeFileSync(apk, 'PK');
  return { root, apk };
}

/** The rules of a device on which the delivered app starts offline and shows its map screen. */
function startingRules({ network = 'none', pids = ['4321'], ui = dump(), log = '' } = {}) {
  return [
    { match: '^wait-for-device$' },
    { match: '^shell getprop sys.boot_completed$', stdout: '1\n' },
    { match: '^uninstall ', stdout: 'Success\n' },
    { match: '^install -r ', stdout: 'Performing Streamed Install\nSuccess\n' },
    { match: '^shell dumpsys connectivity$', stdout: `NetworkProviders for:\nActive default network: ${network}\n` },
    { match: '^shell cmd package resolve-activity ', stdout: 'priority=0 preferredOrder=0 match=0x108000\ncom.sunshine.app/sunshine.app.ui.MainActivity\n' },
    { match: '^shell am start -W ', stdout: 'Starting: Intent { act=android.intent.action.MAIN }\nStatus: ok\nLaunchState: COLD\nTotalTime: 1830\nComplete\n' },
    ...pids.map((pid) => ({ match: '^shell pidof com\\.sunshine\\.app$', stdout: pid ? `${pid}\n` : '', once: true })),
    { match: '^shell pidof com\\.sunshine\\.app$', stdout: `${pids.at(-1)}\n` },
    { match: '^shell uiautomator dump ', stdout: ui },
    { match: '^logcat -d ', stdout: log },
  ];
}

const index = (calls, re) => calls.findIndex((c) => re.test(c));

describe('a run against a fake adb', { concurrency: true }, () => {
  it('installs the delivered APK alone, turns the network off before the start and passes on the map screen', async () => {
    const { root } = repository();
    const r = await runWithFakeAdb(root, ['--hold-s', '0'], startingRules());
    assert.equal(r.code, 0, r.out + r.err);
    assert.match(r.out, /passed: the delivered app started offline, showed the map screen/);
    const c = r.calls;
    assert.ok(index(c, /^uninstall com\.sunshine\.app\.test$/) >= 0, 'the test APK is uninstalled');
    assert.ok(index(c, /^uninstall sunshine\.driver$/) >= 0, 'the driver is uninstalled');
    assert.ok(index(c, /^install -r .*app-release\.apk$/) >= 0, 'the delivered APK is installed');
    assert.ok(!c.some((x) => /androidTest|instrument/.test(x)), 'no test APK and no instrumentation');
    const off = index(c, /airplane-mode enable; svc wifi disable; svc data disable/);
    const checked = index(c, /^shell dumpsys connectivity$/);
    const start = index(c, /^shell am start -W -a android\.intent\.action\.MAIN -c android\.intent\.category\.LAUNCHER -n com\.sunshine\.app\/sunshine\.app\.ui\.MainActivity$/);
    const on = index(c, /airplane-mode disable; svc wifi enable; svc data enable/);
    assert.ok(off >= 0 && off < checked && checked < start && start < on, c.join('\n'));
    assert.equal(on, c.length - 1, 'the network is turned on again last');
    const reports = path.join(root, 'android/reports/emulator');
    assert.match(readFileSync(path.join(reports, 'app-start.log'), 'utf8'), /Active default network: none/);
    assert.ok(showsMapScreen(readFileSync(path.join(reports, 'app-start.ui.xml'), 'utf8')));
  });

  it('does not start the app while the network is on, and turns it on again', async () => {
    const { root } = repository();
    const r = await runWithFakeAdb(root, ['--network-s', '1'], startingRules({ network: '100' }));
    assert.equal(r.code, 1);
    assert.match(r.err, /the network is still on .*the app was not started \(QA-6\)/);
    assert.equal(index(r.calls, /am start/), -1);
    assert.match(r.calls.at(-1), /airplane-mode disable/);
  });

  it('fails on a crash of the app in the log', async () => {
    const { root } = repository();
    const r = await runWithFakeAdb(root, ['--hold-s', '0'], startingRules({ log: `${CRASH}\n` }));
    assert.equal(r.code, 1);
    assert.match(r.err, /the log: FATAL EXCEPTION: main \| Process: com\.sunshine\.app, PID: 4321 \| java\.lang\.IllegalStateException: no network engine/);
    assert.match(readFileSync(path.join(root, 'android/reports/emulator/app-start.logcat.txt'), 'utf8'), /FATAL EXCEPTION/);
  });

  it('fails when the map screen is not shown within the limit', async () => {
    const { root } = repository();
    const r = await runWithFakeAdb(root, ['--limit-s', '1', '--hold-s', '0'], startingRules({ ui: dump({ id: 'settings-page' }) }));
    assert.equal(r.code, 1);
    assert.match(r.err, /the map screen \(`map-screen`\) is not shown \d+\.\d s after the start/);
  });

  it('fails when the process does not live or ends and starts again during the hold', async () => {
    const dead = repository();
    const none = await runWithFakeAdb(dead.root, ['--limit-s', '1', '--hold-s', '0'], startingRules({ pids: [''] }));
    assert.equal(none.code, 1);
    assert.match(none.err, /the app's process does not live/);
    const again = repository();
    const changed = await runWithFakeAdb(again.root, ['--hold-s', '1'], startingRules({ pids: ['4321', '5555'] }));
    assert.equal(changed.code, 1);
    assert.match(changed.err, /the app's process changed from 4321 to 5555/);
  });

  it('fails when the delivered APK is missing or not installed', async () => {
    const empty = temp();
    const missing = await runWithFakeAdb(empty, [], startingRules());
    assert.equal(missing.code, 1);
    assert.match(missing.err, /app-release\.apk is missing: node android\/scripts\/run\.mjs apks makes it/);
    assert.deepEqual(missing.calls, []);
    const { root } = repository();
    const rules = startingRules().map((rule) => (rule.match === '^install -r ' ? { ...rule, stdout: 'Failure [INSTALL_FAILED_INVALID_APK]\n' } : rule));
    const r = await runWithFakeAdb(root, [], rules);
    assert.equal(r.code, 1);
    assert.match(r.err, /adb install app-release\.apk failed: Failure \[INSTALL_FAILED_INVALID_APK\]/);
    assert.equal(index(r.calls, /airplane-mode/), -1);
  });

  it('prints every adb command with --dry-run and needs no device', async () => {
    const { root } = repository();
    const r = await runWithFakeAdb(root, ['--dry-run', '--hold-s', '0'], []);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.calls, []);
    for (const command of ['uninstall com.sunshine.app.test', 'install -r', 'airplane-mode enable', 'am start -W', 'logcat -d', 'airplane-mode disable']) assert.ok(r.out.includes(command), command);
  });
});
