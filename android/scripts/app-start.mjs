#!/usr/bin/env node
// The delivered app's own start on the emulator (design D7, review finding A-R5): no scenario runs
// the release APK with its real platform, since every scenario runs in the harness's
// instrumentation with the simulated clock, servers and connectivity. This check installs the
// delivered APK alone (the test APK, the driver and the harness are uninstalled), turns the emulator's network
// off before the start (QA-6: no live server is reached), starts the app by its launcher intent
// without instrumentation, as a user's tap on its icon does, and checks within a bounded time:
//
//   - the app's process lives, at the start and still after a hold of a few seconds (the same
//     process: a crash and a new start would show another);
//   - the log holds no `FATAL EXCEPTION` of the app's process and no `ANR in com.sunshine.app`;
//   - the map screen is shown: the UI as `uiautomator dump` reads it holds the element whose test id
//     is `map-screen` (the app's root sets `testTagsAsResourceId`, so its test ids are the
//     elements' resource ids), the screen that every start shows first (STATE-1).
//
//   node android/scripts/app-start.mjs [--apk <file>] [--serial <s>] [--limit-s <n>] [--hold-s <n>]
//        [--network-s <n>] [--root <dir>] [--dry-run]
//
// --limit-s bounds the wait for the map screen after the start (30 s), --hold-s the time the
// process must then keep running (5 s), --network-s the wait for the network to be off (15 s).
//
// The emulator runs already (android/scripts/emulator.sh default); CI runs this at the end of the
// job android-device-cases. What it saw goes to android/reports/emulator/: app-start.log (each
// command's answer), app-start.ui.xml (the last dump of the UI) and app-start.logcat.txt (the log
// from the start on). The network is turned on again at the end. --dry-run prints every adb
// command without a device.
//
// adb: $ADB, else `adb` on the PATH, else $ANDROID_HOME/platform-tools/adb.
// Exit codes: 0 the app started and showed the map screen; 1 it did not, or the device or the
// network was not ready; 2 a usage error.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Adb, APK, APP, DRIVER, findAdb, ROOT, TEST_APP } from './emulator-run.mjs';

export class UsageError extends Error {}

/** The bounds of the check, in ms: the map screen within `limitMs` of the start, then a hold. */
export const START = { limitMs: 30_000, holdMs: 5_000, networkMs: 15_000, pollMs: 500 };

/** The test id of the map screen's root (TestIds.MAP_SCREEN), a resource id in the UI's dump. */
export const MAP_SCREEN = 'map-screen';

/** Where the dump of the UI is written on the device. */
export const DUMP = '/data/local/tmp/sunshine-app-start.xml';

const VALUE = new Set(['apk', 'serial', 'limit-s', 'hold-s', 'network-s', 'root']);
const FLAG = new Set(['dry-run']);

/** The options of the command line; throws UsageError. */
export function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z-]+)$/.exec(argv[i]);
    if (!m || (!VALUE.has(m[1]) && !FLAG.has(m[1]))) throw new UsageError(`unknown argument "${argv[i]}"`);
    const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (FLAG.has(m[1])) {
      o[key] = true;
      continue;
    }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`--${m[1]} needs a value`);
    o[key] = value;
  }
  for (const [key, flag, least] of [
    ['limitS', '--limit-s', 1],
    ['holdS', '--hold-s', 0],
    ['networkS', '--network-s', 0],
  ]) {
    if (o[key] === undefined) continue;
    o[key] = Number(o[key]);
    if (!Number.isInteger(o[key]) || o[key] < least) throw new UsageError(`${flag} is a whole number of seconds`);
  }
  return o;
}

/** The launcher activity of the app from `cmd package resolve-activity --brief`, or null. */
export function launcherOf(text) {
  const m = new RegExp(`^(${APP.replace(/\./g, '\\.')}/[A-Za-z0-9_.$]+)\\s*$`, 'm').exec(text);
  return m ? m[1] : null;
}

/** Whether the dump of the UI (`uiautomator dump`) holds the map screen of the app. */
export function showsMapScreen(xml) {
  const ids = [...xml.matchAll(/<node\b[^>]*>/g)].map((n) => n[0]);
  return ids.some((node) => new RegExp(`resource-id="(?:[^"]*:id/)?${MAP_SCREEN}"`).test(node) && new RegExp(`package="${APP.replace(/\./g, '\\.')}"`).test(node));
}

/** Whether `dumpsys connectivity` says that no network is the default one. */
export function networkOff(text) {
  return /^\s*Active default network: none\s*$/m.test(text);
}

/** The process id of the app from `pidof`, or null. */
export function pidOf(text) {
  const m = /^\s*(\d+)/.exec(text);
  return m ? Number(m[1]) : null;
}

/**
 * The crashes and ANRs of the app in a log (`logcat -d`, threadtime): each `FATAL EXCEPTION` whose
 * next lines name the app's process (`Process: com.sunshine.app, PID: …`, also a process of the app
 * with a suffix), with its exception's line, and each `ANR in com.sunshine.app`.
 */
export function problemsOf(log) {
  const lines = log.split('\n');
  const app = APP.replace(/\./g, '\\.');
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/FATAL EXCEPTION/.test(line)) {
      const next = lines.slice(i + 1, i + 4);
      const process = next.findIndex((l) => new RegExp(`Process: ${app}(:[^,\\s]+)?,`).test(l));
      if (process >= 0) {
        const message = lines[i + 2 + process] ?? '';
        found.push(`${line.replace(/^.*?(FATAL EXCEPTION)/, '$1').trim()} | ${next[process].replace(/^.*?(Process:)/, '$1').trim()} | ${message.replace(/^.*?: /, '').trim()}`);
      }
    }
    const anr = new RegExp(`ANR in ${app}(?=[\\s(:]|$).*$`).exec(line);
    if (anr) found.push(anr[0].trim());
  }
  return found;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs the check on the device of `adb`; resolves { ok, problems, notes }. `record(name, text)`
 * keeps what the device answered; `log` prints the course of the check.
 */
export async function appStart(adb, { apk, bounds = START, log = () => {}, record = () => {}, now = Date.now, sleep = delay } = {}) {
  const problems = [];
  // Each command's answer goes to the record; `keep` shortens a long one to what the check read.
  const answer = async (command, { keep = (text) => text, ...options } = {}) => {
    const r = await adb.shell(command, options);
    record('log', `$ adb shell ${command}\n${keep(r.out)}${r.err ? `[stderr] ${r.err}` : ''}\n`);
    return r;
  };
  const defaultLine = (text) => `${(/^\s*Active default network:.*$/m.exec(text) ?? ['(no line "Active default network")'])[0].trim()}\n`;

  // The device and the delivered APK alone.
  const waited = await adb.run(['wait-for-device'], { timeoutMs: 60_000 });
  if (waited.code !== 0 || waited.timedOut) return { ok: false, problems: [`no device answers adb: start it with android/scripts/emulator.sh default`] };
  if (!adb.dryRun && (await answer('getprop sys.boot_completed')).out.trim() !== '1') return { ok: false, problems: ['the device has not finished booting'] };
  await adb.run(['uninstall', TEST_APP]);
  await adb.run(['uninstall', DRIVER.testApp]);
  await adb.run(['uninstall', APP]);
  const installed = await adb.run(['install', '-r', apk], { timeoutMs: 300_000 });
  record('log', `$ adb install -r ${apk}\n${installed.out}${installed.err}\n`);
  if (!adb.dryRun && !`${installed.out}${installed.err}`.includes('Success')) return { ok: false, problems: [`adb install ${path.basename(apk)} failed: ${(installed.out + installed.err).trim()}`] };

  // The network off before the start (QA-6), and on again at the end whatever happened.
  await answer('cmd connectivity airplane-mode enable; svc wifi disable; svc data disable');
  try {
    let off = adb.dryRun;
    const until = now() + bounds.networkMs;
    while (!off) {
      off = networkOff((await answer('dumpsys connectivity', { keep: defaultLine })).out);
      if (off || now() >= until) break;
      await sleep(bounds.pollMs);
    }
    if (!off) return { ok: false, problems: [`the network is still on ${bounds.networkMs / 1000} s after airplane mode, Wi-Fi and mobile data were turned off ("Active default network" is not "none"): the app was not started (QA-6)`] };
    log('the network is off');

    // The start by the launcher intent, without instrumentation.
    await adb.shell('logcat -b all -c');
    const resolved = await answer(`cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER ${APP}`);
    const activity = adb.dryRun ? `${APP}/sunshine.app.ui.MainActivity` : launcherOf(resolved.out);
    if (!activity) return { ok: false, problems: [`the launcher intent resolves to no activity of ${APP}: ${resolved.out.trim()}`] };
    const startedAt = now();
    const start = await answer(`am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${activity}`, { timeoutMs: 60_000 });
    if (!adb.dryRun && (/Error/.test(start.out + start.err) || !/Status: ok/.test(start.out))) problems.push(`am start did not start ${activity}: ${(start.out + start.err).trim()}`);
    log(`started ${activity}`);

    // The process lives and the map screen is shown, within the limit.
    let pid = null;
    let shown = adb.dryRun;
    let dump = '';
    while (!adb.dryRun && problems.length === 0) {
      pid = pidOf((await answer(`pidof ${APP}`)).out);
      if (pid !== null) {
        dump = (await adb.shell(`uiautomator dump ${DUMP} >/dev/null 2>&1; cat ${DUMP}; rm -f ${DUMP}`, { timeoutMs: 60_000 })).out;
        shown = showsMapScreen(dump);
      }
      if (shown || now() - startedAt >= bounds.limitMs) break;
      await sleep(bounds.pollMs);
    }
    if (dump) record('ui', dump);
    const seconds = ((now() - startedAt) / 1000).toFixed(1);
    if (!adb.dryRun && problems.length === 0) {
      if (pid === null) problems.push(`the app's process does not live ${seconds} s after the start`);
      else if (!shown) problems.push(`the map screen (\`${MAP_SCREEN}\`) is not shown ${seconds} s after the start (the dump of the UI is app-start.ui.xml)`);
      else log(`the map screen is shown ${seconds} s after the start, process ${pid}`);
    }

    // The hold: still the same process, and no crash and no ANR in the log.
    if (problems.length === 0) {
      await sleep(bounds.holdMs);
      const later = adb.dryRun ? pid : pidOf((await answer(`pidof ${APP}`)).out);
      if (later !== pid) problems.push(later === null ? `the app's process ended within ${bounds.holdMs / 1000} s after the map screen was shown` : `the app's process changed from ${pid} to ${later} (it ended and started again)`);
    }
    const logcat = (await adb.run(['logcat', '-d', '-b', 'main', '-b', 'system', '-b', 'crash'], { timeoutMs: 60_000 })).out;
    record('logcat', logcat);
    for (const p of problemsOf(logcat)) problems.push(`the log: ${p}`);
    return { ok: problems.length === 0, problems };
  } finally {
    await answer('cmd connectivity airplane-mode disable; svc wifi enable; svc data enable');
  }
}

export async function main(argv, { env = process.env, log = console.log } = {}) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`app-start.mjs: ${e.message}`);
    return 2;
  }
  const root = path.resolve(o.root ?? ROOT);
  const apk = path.resolve(root, o.apk ?? APK);
  const out = path.join(root, 'android/reports/emulator');
  mkdirSync(out, { recursive: true });
  const kept = { log: [], ui: '', logcat: '' };
  const record = (name, text) => {
    if (name === 'log') kept.log.push(text);
    else kept[name] = text;
  };
  const adb = new Adb({ adb: o.dryRun ? 'adb' : findAdb(env), serial: o.serial ?? env.ANDROID_SERIAL, dryRun: o.dryRun, log });
  const bounds = { ...START };
  if (o.limitS !== undefined) bounds.limitMs = o.limitS * 1000;
  if (o.holdS !== undefined) bounds.holdMs = o.holdS * 1000;
  if (o.networkS !== undefined) bounds.networkMs = o.networkS * 1000;
  if (!o.dryRun && !existsSync(apk)) {
    console.error(`app-start.mjs: ${apk} is missing: node android/scripts/run.mjs apks makes it`);
    return 1;
  }
  log(`app-start: the delivered APK ${path.relative(root, apk)} alone, the network off, the start by the launcher intent`);
  const r = await appStart(adb, { apk, bounds, log: (m) => log(`app-start: ${m}`), record });
  writeFileSync(path.join(out, 'app-start.log'), kept.log.join('\n'));
  if (kept.ui) writeFileSync(path.join(out, 'app-start.ui.xml'), kept.ui);
  if (kept.logcat) writeFileSync(path.join(out, 'app-start.logcat.txt'), kept.logcat);
  if (r.ok) {
    log('app-start: passed: the delivered app started offline, showed the map screen and kept running, with no crash and no ANR in the log');
    return 0;
  }
  console.error(`app-start.mjs: FAILED\n${r.problems.map((p) => `  ${p}`).join('\n')}`);
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(`app-start.mjs: ${e.stack ?? e}`);
      process.exitCode = 1;
    },
  );
}
