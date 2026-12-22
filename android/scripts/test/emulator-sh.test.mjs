// The tests of emulator.sh (design D6.3): the dry run, the image and the AVD with their pins, the
// proxy, the start without KVM, the boot, the setup, a boot that fails and the stop, against a
// fake SDK whose sdkmanager, avdmanager, emulator and adb play recorded answers
// (fixtures/fake-adb.mjs). No emulator runs.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../emulator.sh', import.meta.url));
const CONFIG = fileURLToPath(new URL('../emulator-images.json', import.meta.url));
const FAKE = fileURLToPath(new URL('./fixtures/fake-adb.mjs', import.meta.url));
const IMAGE = 'system-images;android-37.0;google_apis;x86_64';
const temps = [];
const temp = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'emulator-sh-'));
  temps.push(dir);
  return dir;
};
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** A fake SDK: each tool a wrapper of the fake with its name; returns the folders and files. */
function fakeSdk({ installed = false } = {}) {
  const dir = temp();
  const sdk = path.join(dir, 'sdk');
  const tool = (file, name) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `#!/bin/sh\n${name ? `FAKE_TOOL=${name} ` : ''}exec "${process.execPath}" "${FAKE}" "$@"\n`);
    chmodSync(file, 0o755);
  };
  tool(path.join(sdk, 'cmdline-tools/latest/bin/sdkmanager'), 'sdkmanager');
  tool(path.join(sdk, 'cmdline-tools/latest/bin/avdmanager'), 'avdmanager');
  const imageDir = path.join(sdk, 'system-images/android-37.0/google_apis/x86_64');
  if (installed) {
    tool(path.join(sdk, 'emulator/emulator'), 'emulator');
    tool(path.join(sdk, 'platform-tools/adb'), null);
    writeFileSync(path.join(sdk, 'emulator/source.properties'), 'Pkg.Revision=36.4.9\n');
    mkdirSync(imageDir, { recursive: true });
    writeFileSync(path.join(imageDir, 'source.properties'), 'Pkg.Desc=Google APIs\nPkg.Revision=7\n');
  }
  const kvm = path.join(dir, 'kvm');
  writeFileSync(kvm, '');
  return { dir, sdk, imageDir, avd: path.join(dir, 'avd'), logs: path.join(dir, 'logs'), kvm, plan: path.join(dir, 'plan.json'), calls: path.join(dir, 'calls.jsonl') };
}

/** Runs emulator.sh in the fake SDK; resolves { code, out, err, calls }. */
function sh(f, args, rules, env = {}) {
  writeFileSync(f.plan, JSON.stringify(rules));
  const full = {
    ...process.env,
    ANDROID_HOME: f.sdk,
    ANDROID_SDK_ROOT: '',
    ANDROID_AVD_HOME: f.avd,
    EMULATOR_LOG_DIR: f.logs,
    KVM_DEVICE: f.kvm,
    FAKE_ADB_PLAN: f.plan,
    FAKE_ADB_LOG: f.calls,
    HTTPS_PROXY: '',
    https_proxy: '',
    GITHUB_ACTIONS: '',
    ...env,
  };
  delete full.ADB;
  return new Promise((resolve) => {
    const child = spawn('bash', [SCRIPT, ...args], { env: full });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.stderr.on('data', (d) => {
      err += d;
    });
    child.on('close', (code) => {
      const calls = existsSync(f.calls)
        ? readFileSync(f.calls, 'utf8')
            .trim()
            .split('\n')
            .filter(Boolean)
            .map((l) => JSON.parse(l))
        : [];
      rmSync(f.calls, { force: true });
      resolve({ code, out, err, calls });
    });
  });
}

/** The answers of sdkmanager and avdmanager that install the image and create the AVD. */
function installRules(f) {
  return [
    {
      match: '^sdkmanager .*--install',
      writeFiles: {
        [path.join(f.imageDir, 'source.properties')]: 'Pkg.Revision=7\n',
        [path.join(f.sdk, 'emulator/source.properties')]: 'Pkg.Revision=36.4.9\n',
      },
    },
    { match: '^avdmanager create avd', writeFiles: { [path.join(f.avd, 'sunshine-default.avd/config.ini')]: 'avd.ini.encoding=UTF-8\nhw.lcd.density=420\nhw.ramSize=2048\nimage.sysdir.1=system-images/android-37.0/google_apis/x86_64/\n' } },
  ];
}

/** The answers of adb for a device that boots. */
function bootRules(f, { boot = '1' } = {}) {
  return [
    { match: '^devices$', stdout: 'List of devices attached\n\n' },
    { match: '^-s emulator-5554 get-state$', stdout: 'device\n' },
    { match: '^-s emulator-5554 shell getprop sys.boot_completed$', stdout: `${boot}\n` },
    { match: '^-s emulator-5554 shell pm path android$', stdout: 'package:/system/framework/framework-res.apk\n' },
    { match: '^-s emulator-5554 shell getprop ro.build.version.release$', stdout: '17\n' },
    { match: '^-s emulator-5554 shell getprop ro.build.version.sdk$', stdout: '37\n' },
    { match: '^-s emulator-5554 shell wm size$', stdout: 'Physical size: 800x1700\n' },
    { match: '^-s emulator-5554 shell wm density$', stdout: 'Physical density: 320\n' },
    { match: '^-s emulator-5554 shell \\{ settings', stdout: 'setup failed: locksettings set-disabled true\n' },
    { match: '^-s emulator-5554 emu kill$', killPidFile: path.join(f.logs, 'emulator.pid') },
  ];
}

describe('emulator.sh', { concurrency: true }, () => {
  it('prints every command of a start in a dry run, and changes nothing', async () => {
    const f = fakeSdk();
    const r = await sh(f, ['--dry-run', 'default'], []);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /\$ yes \| \S+sdkmanager +--install emulator platform-tools system-images\\;android-37\.0\\;google_apis\\;x86_64/);
    assert.match(r.out, /avdmanager create avd --force --name sunshine-default --package 'system-images;android-37.0;google_apis;x86_64'/);
    assert.match(r.out, /hw\.lcd\.width=800 hw\.lcd\.height=1700 hw\.lcd\.density=320 hw\.ramSize=4096/);
    assert.match(r.out, /emulator\/emulator -avd sunshine-default -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back none -camera-front none -timezone Europe\/Zurich -accel on -memory 4096 -feature -GLAsyncSwap -show-kernel/);
    assert.match(r.out, /getprop sys\.boot_completed.*at most 600 s/);
    assert.match(r.out, /settings put global device_provisioned 1/);
    assert.match(r.out, /locksettings set-disabled true/);
    assert.doesNotMatch(r.out, /animation_scale/);
    assert.deepEqual(r.calls, []);
    assert.ok(!existsSync(f.logs));
    assert.ok(!existsSync(f.avd));
  });

  it('restarts the platform\'s runtime on Android 10, after the boot and before the setup', async () => {
    const f = fakeSdk({ installed: true });
    const dry = await sh(f, ['--dry-run', 'android-10'], []);
    assert.match(dry.out, /shell "stop && setprop sys\.boot_completed 0 && start"/);
    const image = path.join(f.sdk, 'system-images/android-29/google_apis/x86_64');
    mkdirSync(image, { recursive: true });
    writeFileSync(path.join(image, 'source.properties'), 'Pkg.Revision=13\n');
    const create = { match: '^avdmanager create avd', writeFiles: { [path.join(f.avd, 'sunshine-android-10.avd/config.ini')]: 'hw.ramSize=2048\n' } };
    const heap = { match: 'dalvik-main space', stdout: '12c00000-14c00000 rw-p 00000000 00:00 0 [anon:dalvik-main space (region space)]\n' };
    const rules = [create, heap, ...bootRules(f), { match: '^emulator ', stdout: 'INFO: booting\n', sleepMs: 60_000 }];
    const r = await sh(f, ['android-10'], rules);
    await sh(f, ['stop'], rules);
    assert.equal(r.code, 0, r.err);
    const calls = r.calls.map((c) => c.join(' '));
    const at = (text) => calls.findIndex((c) => c.includes(text));
    const restart = at('shell stop && setprop sys.boot_completed 0 && start');
    assert.ok(at('getprop sys.boot_completed') < at('emulator-5554 root') && at('emulator-5554 root') < restart, calls.join('\n'));
    assert.ok(calls.slice(restart).some((c) => c.endsWith('getprop sys.boot_completed')), 'waits for the boot again');
    assert.ok(restart < at('device_provisioned'), 'the setup comes after the restart');
    assert.match(r.out, /the runtime restarted in \d+ s, the zygote's heap: 12c00000-14c00000 /);
  });

  it('prints the cache of the images for $GITHUB_OUTPUT, and refuses a profile that does not exist', async () => {
    const f = fakeSdk();
    const r = await sh(f, ['cache', 'android-10', 'no-play'], []);
    assert.equal(r.code, 0, r.err);
    assert.equal(
      r.out,
      `key=emulator-images_system-images-android-29-google_apis-x86_64-unpinned_system-images-android-37.0-default-x86_64-unpinned\npath<<SUNSHINE_PATHS\n${f.sdk}/system-images/android-29/google_apis/x86_64\n${f.sdk}/system-images/android-37.0/default/x86_64\nSUNSHINE_PATHS\n`,
    );
    const bad = await sh(f, ['--dry-run', 'android-11'], []);
    assert.equal(bad.code, 2);
    assert.match(bad.err, /no profile "android-11"/);
    for (const args of [[], ['stop', 'now'], ['prepare'], ['cache'], ['--dry-run']]) assert.equal((await sh(f, args, [])).code, 2, args.join(' '));
  });

  it('installs what is missing through the proxy, prints the revisions and makes the AVD of the profile', async () => {
    const f = fakeSdk();
    const r = await sh(f, ['prepare', 'default'], installRules(f), { HTTPS_PROXY: 'http://proxy.example:3128', GITHUB_ACTIONS: 'true' });
    assert.equal(r.code, 0, r.err);
    const install = r.calls.find((c) => c[0] === 'sdkmanager');
    assert.deepEqual(install.slice(1), ['--proxy=http', '--proxy_host=proxy.example', '--proxy_port=3128', '--install', 'emulator', 'platform-tools', IMAGE]);
    assert.match(r.out, new RegExp(`::notice title=emulator image::${IMAGE.replaceAll(';', ';')} revision 7 \\(pinned: none\\)`));
    assert.match(r.out, /::notice title=emulator::revision 36\.4\.9 \(pinned: none\)/);
    assert.deepEqual(r.calls.find((c) => c[0] === 'avdmanager').slice(1), ['create', 'avd', '--force', '--name', 'sunshine-default', '--package', IMAGE]);
    const config = readFileSync(path.join(f.avd, 'sunshine-default.avd/config.ini'), 'utf8');
    assert.match(config, /^image\.sysdir\.1=system-images\/android-37\.0\/google_apis\/x86_64\/$/m);
    assert.match(config, /^hw\.lcd\.density=320$/m);
    assert.doesNotMatch(config, /hw\.lcd\.density=420|hw\.ramSize=2048/);
    for (const line of ['hw.lcd.width=800', 'hw.lcd.height=1700', 'hw.ramSize=4096', 'hw.gpu.mode=swiftshader_indirect', 'hw.initialOrientation=portrait']) assert.ok(config.split('\n').includes(line), line);
  });

  it('fails when a pinned revision differs from the installed one', async () => {
    const f = fakeSdk({ installed: true });
    const config = JSON.parse(readFileSync(CONFIG, 'utf8'));
    config.profiles.default.revision = '6';
    const pinned = path.join(f.dir, 'images.json');
    writeFileSync(pinned, JSON.stringify(config));
    const r = await sh(f, ['prepare', 'default'], installRules(f), { EMULATOR_IMAGES: pinned });
    assert.equal(r.code, 1);
    assert.match(r.err, /is revision 7, emulator-images\.json pins 6/);
    assert.ok(!r.calls.some((c) => c[0] === 'sdkmanager'), 'nothing to install');
    config.profiles.default.revision = '7';
    config.emulator.revision = '36.4.9';
    writeFileSync(pinned, JSON.stringify(config));
    assert.equal((await sh(f, ['prepare', 'default'], installRules(f), { EMULATOR_IMAGES: pinned })).code, 0);
  });

  it('starts no emulator without KVM', async () => {
    const f = fakeSdk({ installed: true });
    const r = await sh(f, ['default'], [...installRules(f), ...bootRules(f)], { KVM_DEVICE: path.join(f.dir, 'no-kvm') });
    assert.equal(r.code, 1);
    assert.match(r.err, /no KVM/);
    assert.ok(!r.calls.some((c) => c[0] === 'emulator'));
  });

  it('starts the emulator headless, returns once it booted, sets it up, and stops it', async () => {
    const f = fakeSdk({ installed: true });
    const rules = [...installRules(f), ...bootRules(f), { match: '^emulator ', stdout: 'INFO: booting\n', sleepMs: 60_000 }];
    const r = await sh(f, ['default'], rules);
    assert.equal(r.code, 0, r.err);
    const emulator = r.calls.find((c) => c[0] === 'emulator');
    assert.deepEqual(emulator.slice(1), ['-avd', 'sunshine-default', '-port', '5554', '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-gpu', 'swiftshader_indirect', '-camera-back', 'none', '-camera-front', 'none', '-timezone', 'Europe/Zurich', '-accel', 'on', '-memory', '4096', '-feature', '-GLAsyncSwap', '-show-kernel']);
    assert.match(r.out, /sunshine-default booted in \d+ s/);
    assert.match(r.out, /emulator-5554: Android 17 \(API 37\), Physical size: 800x1700 Physical density: 320/);
    assert.match(r.err, /setup failed: locksettings set-disabled true/);
    const setup = r.calls.find((c) => c.join(' ').includes('device_provisioned')).join(' ');
    for (const s of ['settings put secure user_setup_complete 1', 'settings put global package_verifier_enable 0', 'svc power stayon true', 'logcat -G 16M']) assert.ok(setup.includes(s), s);
    const pid = Number(readFileSync(path.join(f.logs, 'emulator.pid'), 'utf8'));
    assert.doesNotThrow(() => process.kill(pid, 0), 'the emulator runs on');

    const stop = await sh(f, ['stop'], rules);
    assert.equal(stop.code, 0, stop.err);
    assert.deepEqual(stop.calls[0], ['-s', 'emulator-5554', 'emu', 'kill']);
    assert.match(stop.out, /stopped/);
    assert.ok(!existsSync(path.join(f.logs, 'emulator.pid')));
    assert.ok(!r.calls.some((c) => c.join(' ').includes('shell stop')), 'the runtime restarts on Android 10 only');
    assert.throws(() => process.kill(pid, 0), 'the emulator has ended');
  });

  it('stops only once adb no longer lists the emulator, so that the next start finds none', async () => {
    const f = fakeSdk({ installed: true });
    const listed = { match: '^devices$', stdout: 'List of devices attached\nemulator-5554\toffline\n', once: true };
    const r = await sh(f, ['stop'], [listed, ...bootRules(f)]);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.calls.filter((c) => c[0] === 'devices').length, 2, 'asked again after the emulator was still listed');
    assert.match(r.out, /stopped/);
  });

  it('reuses the emulator of the profile that runs, and refuses another', async () => {
    const f = fakeSdk({ installed: true });
    const running = (name) => [{ match: '^devices$', stdout: 'List of devices attached\nemulator-5554\tdevice\n' }, { match: '^-s emulator-5554 emu avd name$', stdout: `${name}\r\nOK\r\n` }, ...bootRules(f).slice(1)];
    const same = await sh(f, ['default'], running('sunshine-default'));
    assert.equal(same.code, 0, same.err);
    assert.match(same.out, /sunshine-default runs already on emulator-5554/);
    assert.ok(!same.calls.some((c) => c[0] === 'emulator' || c[0] === 'avdmanager'));
    const other = await sh(f, ['default'], running('sunshine-android-10'));
    assert.equal(other.code, 1);
    assert.match(other.err, /runs sunshine-android-10, not sunshine-default/);
  });

  it('fails a boot that does not end in time, with the tail of the emulator\'s log', async () => {
    const f = fakeSdk({ installed: true });
    const rules = [...installRules(f), ...bootRules(f, { boot: '0' }), { match: '^emulator ', stdout: 'INFO: still booting\n', sleepMs: 60_000 }];
    const r = await sh(f, ['default'], rules, { BOOT_TIMEOUT: '3' });
    assert.equal(r.code, 1);
    assert.match(r.err, /emulator-5554 did not boot within 3 s; the last lines of .*emulator-default\.log/);
    assert.match(r.err, /INFO: still booting/);
    await sh(f, ['stop'], bootRules(f));
  });

  it('fails at once when the emulator ends during its boot', async () => {
    const f = fakeSdk({ installed: true });
    const rules = [...installRules(f), { match: '^devices$', stdout: 'List of devices attached\n\n' }, { match: '^emulator ', stderr: "PANIC: Missing emulator engine program for 'x86_64' CPU.\n", code: 1 }];
    const started = Date.now();
    const r = await sh(f, ['default'], rules, { BOOT_TIMEOUT: '60' });
    assert.equal(r.code, 1);
    assert.match(r.err, /the emulator ended before adb saw it/);
    assert.match(r.err, /PANIC: Missing emulator engine program/);
    assert.ok(Date.now() - started < 30_000);
  });
});
