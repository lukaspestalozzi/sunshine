#!/usr/bin/env node
// The scenarios, the self-test and the cases on the emulator (design D6.3, D7, DX-2). Trust-critical
// (QA-8): it joins the device's entries into the report part that counts for Android
// (openspec/STEPS.md 4.8, docs/test-report.md 6.5).
//
//   node android/scripts/emulator-run.mjs [--profile <p>] [--shard n/m] [--timing]
//        [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed]
//        [--part <name>] [--append] [--serial <s>] [--compiled] [--dry-run]
//   node android/scripts/emulator-run.mjs --selftest [--complete] [--feature <f>]
//   node android/scripts/emulator-run.mjs --cases [--case <name>]
//   node android/scripts/emulator-run.mjs --plan
//
// The emulator runs already (android/scripts/emulator.sh <profile>). The script compiles the
// scenarios (android/scripts/features.mjs; `--compiled` uses android/build/ as it is), checks that
// the device is the profile's (its API level, Google Play services or none), installs
// app-release.apk and app-release-androidTest.apk, pushes the compiled files, the self-test's files
// and the pinned tiles that the selected scenarios name to /data/local/tmp/sunshine/, then runs each
// scenario in an instrumentation of its own:
//
//   adb shell pm clear com.sunshine.app; the resets of the profile (resetCommands);
//   adb shell am instrument -w -r -e class sunshine.emulator.ScenarioOnDevice
//       -e sunshine.scenario64 <id, base64url> ... com.sunshine.app.test/sunshine.emulator.HarnessRunner
//
// The device sends the scenario's entry of the part as an instrumentation status (result code 7,
// `sunshine.event` and `sunshine.json`, see HarnessRunner.kt); the script only joins the entries,
// sorted by capability and name, into android/reports/<part>.json in the format of
// docs/test-report.md, after every scenario. An instrumentation that ends without the entry (the
// process died, or the real limit of 5 min a scenario passed) is a failure at the step that ran
// last, named "the process died" with the crash from the log. Nothing is retried (QA-3). A failed
// scenario's artifacts (the device's, then the log and the instrumentation's output) are pulled to
// android/reports/artifacts/<scenario>/; every instrumentation's output goes to
// android/reports/emulator/<part>.log and the real time of each scenario to
// android/reports/emulator/<part>.timings.json.
//
// Which scenarios: every scenario but the case scenarios, by profile: a scenario runs on the
// profile of emulator-images.json whose deviceTags are exactly its device tags (STEPS.md 2.7), on
// `default` when it has none. On `default` the @timing scenarios run only with --timing (the job
// android-timing) and the others in shards (--shard n/m, greedy by android/harness/weights.json);
// another profile runs all of its scenarios. --rule, --name, --capability and --failed (the failed
// scenarios of the parts in android/reports/) select among them, @timing ones included (DX-2).
//
// The parts: shard-<n>, timing, device-<profile>, targeted (a selection), emulator (none of these),
// emulator-selftest, device-cases; --part names it, --append adds to it (the job android-devices
// writes the four profiles into `shard-<shards + 1>`). Only shard-*, timing and cases make the
// platform's report (report-android).
//
// --selftest runs android/build/selftest.json on the device, scenario by scenario, compares each
// with its @fails-at tag (SelfTest.verdict on the device), then pushes the part and the steps that
// ran and runs the checks after the suite there (`--complete` adds the completeness of every
// Android step). --cases runs CasesOnDevice in one instrumentation over spec/cases/,
// spec/extra-cases/ and spec/testdata/ and writes the part `device-cases` (D6.1), which
// `tools/checks/report-check.mjs --only cases` checks. --plan prints, for $GITHUB_OUTPUT, the
// shards of the job android-emulator (the number is `shards` in emulator-images.json, the one place
// to change it), the part of the job android-devices and its profiles, and fails when a scenario
// would run in no job or in two. --dry-run prints what would run and every adb command, without a
// device.
//
// adb: $ADB, else `adb` on the PATH, else $ANDROID_HOME/platform-tools/adb.
// Exit codes: 0 every selected test passed; 1 a test failed or the device is not ready; 2 a usage
// error.

import { spawn, spawnSync } from 'node:child_process';
import { accessSync, appendFileSync, constants, copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assignShards, parseShard, readWeights } from './shards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');

export const APP = 'com.sunshine.app';
export const TEST_APP = 'com.sunshine.app.test';
export const RUNNER = `${TEST_APP}/sunshine.emulator.HarnessRunner`;
export const SCENARIO_CLASS = 'sunshine.emulator.ScenarioOnDevice';
export const CASES_CLASS = 'sunshine.emulator.CasesOnDevice';
export const DEVICE_ROOT = '/data/local/tmp/sunshine';
/** The result code of the device's statuses (HarnessRunner.kt `Status.CODE`). */
export const STATUS_CODE = 7;
/** The device tags of STEPS.md 2.7 that choose a profile; `@window-…` is set by `wm size`. */
export const DEVICE_TAG = /^@(android-\d+|no-play-services)$/;
export const CONFIG = path.join(HERE, 'emulator-images.json');
export const APK = 'android/app/build/outputs/apk/release/app-release.apk';
export const TEST_APK = 'android/app/build/outputs/apk/androidTest/release/app-release-androidTest.apk';
const SELFTEST_ASSETS = 'android/harness/src/main/assets/selftest';
const PART_NAME = /^[a-z0-9._-]+$/;
const COMMIT = /^([0-9a-f]{40}|[0-9a-f]{64})$/;
/** The parts of an emulator run whose failed scenarios --failed selects. */
const EMULATOR_PART = /^(shard-\d+|timing|emulator|device-[a-z0-9.-]+|targeted|earlier-targeted)\.json$/;

export class UsageError extends Error {}

// ---------------------------------------------------------------------------------------------
// Options and configuration

const VALUE = new Set(['profile', 'shard', 'rule', 'name', 'capability', 'part', 'serial', 'feature', 'case', 'root', 'config', 'apk', 'test-apk', 'device-root', 'limit-s']);
const FLAG = new Set(['timing', 'failed', 'append', 'compiled', 'dry-run', 'selftest', 'complete', 'cases', 'plan']);

/** The options of the command line; throws UsageError. */
export function parseArgs(argv) {
  const o = { profile: 'default' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const m = /^--([a-z-]+)$/.exec(arg);
    if (!m || (!VALUE.has(m[1]) && !FLAG.has(m[1]))) throw new UsageError(`unknown argument "${arg}"`);
    const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (FLAG.has(m[1])) {
      o[key] = true;
      continue;
    }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`--${m[1]} needs a value`);
    o[key] = value;
  }
  if (o.shard !== undefined) {
    try {
      o.shard = parseShard(o.shard);
    } catch (e) {
      throw new UsageError(e.message);
    }
  }
  if (o.rule !== undefined && !/^[A-Z]+-[0-9]+$/.test(o.rule)) throw new UsageError(`--rule takes a rule id such as TERR-5, found "${o.rule}"`);
  if (o.part !== undefined && !PART_NAME.test(o.part)) throw new UsageError(`--part is lower-case letters, digits, '.', '_' and '-', found "${o.part}"`);
  if (o.limitS !== undefined) {
    o.limitS = Number(o.limitS);
    if (!Number.isInteger(o.limitS) || o.limitS < 1) throw new UsageError('--limit-s is a whole number of seconds');
  }
  const modes = ['selftest', 'cases', 'plan', 'timing'].filter((k) => o[k]);
  if (modes.length > 1) throw new UsageError(`--${modes.join(' and --')} do not go together`);
  if (o.complete && !o.selftest) throw new UsageError('--complete goes with --selftest');
  if (o.feature !== undefined && !o.selftest) throw new UsageError('--feature goes with --selftest');
  if (o.case !== undefined && !o.cases) throw new UsageError('--case goes with --cases');
  if ((o.selftest || o.cases || o.plan) && (selection(o) || o.shard)) throw new UsageError('--rule, --name, --capability, --failed and --shard select scenarios, not with --selftest, --cases or --plan');
  if (o.append && !o.part) throw new UsageError('--append needs --part');
  return o;
}

/** Whether the options select scenarios by rule, name, capability or the last failures (DX-2). */
export function selection(o) {
  return Boolean(o.rule || o.name || o.capability || o.failed);
}

/** Reads and checks emulator-images.json. */
export function readConfig(file = CONFIG) {
  const c = JSON.parse(readFileSync(file, 'utf8'));
  const problems = [];
  if (!Number.isInteger(c.shards) || c.shards < 1 || c.shards > 64) problems.push('shards is a whole number from 1 to 64');
  for (const key of ['scenarioLimitS', 'casesLimitS']) if (!Number.isInteger(c[key]) || c[key] < 1) problems.push(`${key} is a whole number of seconds`);
  if (!c.profiles || typeof c.profiles !== 'object' || !c.profiles.default) problems.push('profiles holds at least `default`');
  const seen = new Map();
  for (const [name, p] of Object.entries(c.profiles ?? {})) {
    if (!/^[a-z0-9-]+$/.test(name)) problems.push(`the profile "${name}" is lower-case letters, digits and '-'`);
    if (!/^system-images;android-[0-9.]+;[a-z_]+;x86_64$/.test(p.image ?? '')) problems.push(`${name}: image is a package such as system-images;android-37.0;google_apis;x86_64`);
    if (!Number.isInteger(p.api)) problems.push(`${name}: api is the API level`);
    if (!Array.isArray(p.deviceTags) || p.deviceTags.some((t) => !DEVICE_TAG.test(t))) problems.push(`${name}: deviceTags are device tags of STEPS.md 2.7`);
    if (typeof p.playServices !== 'boolean') problems.push(`${name}: playServices is true or false`);
    const s = p.screen ?? {};
    if (![s.widthPx, s.heightPx, s.dpi].every((v) => Number.isInteger(v) && v > 0)) problems.push(`${name}: screen holds widthPx, heightPx and dpi`);
    if (!Number.isInteger(p.ramMb)) problems.push(`${name}: ramMb is the RAM in MB`);
    if (p.revision !== null && typeof p.revision !== 'string') problems.push(`${name}: revision is null or the pinned revision`);
    const key = [...(p.deviceTags ?? [])].sort().join(' ');
    if (seen.has(key)) problems.push(`${name} and ${seen.get(key)} have the same device tags`);
    seen.set(key, name);
  }
  if ((c.profiles?.default?.deviceTags ?? []).length) problems.push('default has no device tag');
  if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
  return c;
}

// ---------------------------------------------------------------------------------------------
// Selection

/** The profile that runs a scenario: the one whose device tags are exactly the scenario's. */
export function profileOf(scenario, config) {
  const tags = scenario.tags.filter((t) => DEVICE_TAG.test(t)).sort();
  const key = tags.join(' ');
  for (const [name, p] of Object.entries(config.profiles)) if ([...p.deviceTags].sort().join(' ') === key) return name;
  throw new Error(`${scenario.id}: no profile of emulator-images.json has exactly the device tags ${key}`);
}

/** The window of a `@window-<w>x<h>` tag, in pt, or null. */
export function windowOf(scenario) {
  const tag = scenario.tags.find((t) => t.startsWith('@window-'));
  if (!tag) return null;
  const m = /^@window-(\d+)x(\d+)$/.exec(tag);
  if (!m) throw new Error(`${scenario.id}: the tag ${tag} is not @window-<w>x<h>`);
  return { widthPt: Number(m[1]), heightPt: Number(m[2]) };
}

/**
 * The scenarios to run: `chosen`, in the compiled file's order; `elsewhere`, those of the
 * selection that another profile runs; `cases`, the case scenarios of the selection.
 */
export function select(scenarios, o, config, { weights = {}, failed = new Set() } = {}) {
  if (!config.profiles[o.profile]) throw new UsageError(`--profile is one of ${Object.keys(config.profiles).join(', ')}, found "${o.profile}"`);
  let pool = scenarios;
  if (o.rule) pool = pool.filter((s) => s.tags.includes(`@${o.rule}`));
  if (o.capability) pool = pool.filter((s) => s.capability === o.capability);
  if (o.name) pool = pool.filter((s) => s.name === o.name || s.id === o.name);
  if (o.failed) pool = pool.filter((s) => failed.has(s.id));
  const cases = pool.filter((s) => s.isCase);
  pool = pool.filter((s) => !s.isCase);
  const elsewhere = pool.filter((s) => profileOf(s, config) !== o.profile);
  let chosen = pool.filter((s) => profileOf(s, config) === o.profile);
  if (o.timing) chosen = chosen.filter((s) => s.timing);
  else if (!selection(o) && o.profile === 'default') chosen = chosen.filter((s) => !s.timing);
  if (o.shard) {
    const assigned = assignShards(
      chosen.map((s) => s.id),
      weights,
      o.shard.m,
    );
    chosen = chosen.filter((s) => assigned.get(s.id) === o.shard.n);
  }
  return { chosen, elsewhere, cases };
}

/** The part's name of a run. */
export function partName(o) {
  if (o.part) return o.part;
  if (o.selftest) return 'emulator-selftest';
  if (o.cases) return 'device-cases';
  if (selection(o)) return 'targeted';
  if (o.timing) return 'timing';
  if (o.shard) return `shard-${o.shard.n}`;
  if (o.profile !== 'default') return `device-${o.profile}`;
  return 'emulator';
}

/**
 * The jobs of CI (D7): `shards` (the job android-emulator's matrix), the part and the profiles of
 * android-devices, and the problems: a scenario that no job or two jobs would run.
 */
export function plan(scenarios, config) {
  const count = config.shards;
  const devicesPart = `shard-${count + 1}`;
  const jobs = { shards: 0, timing: 0, devices: 0, cases: 0 };
  const profiles = new Set();
  const problems = [];
  for (const s of scenarios) {
    if (s.isCase) {
      jobs.cases++;
      continue;
    }
    let profile;
    try {
      profile = profileOf(s, config);
      windowOf(s);
    } catch (e) {
      problems.push(e.message);
      continue;
    }
    const runs = [];
    for (const o of [{ profile: 'default' }, { profile: 'default', timing: true }, ...Object.keys(config.profiles).filter((p) => p !== 'default').map((p) => ({ profile: p }))]) {
      if (select([s], o, config).chosen.length) runs.push(o.timing ? 'timing' : o.profile === 'default' ? 'shards' : `devices (${o.profile})`);
    }
    if (runs.length !== 1) problems.push(`${s.id}: runs in ${runs.length ? runs.join(' and ') : 'no job'}`);
    else if (runs[0] === 'shards') jobs.shards++;
    else if (runs[0] === 'timing') jobs.timing++;
    else {
      jobs.devices++;
      profiles.add(profile);
    }
  }
  const deviceProfiles = Object.keys(config.profiles).filter((p) => profiles.has(p));
  return { count, shards: Array.from({ length: count }, (_, i) => i + 1), devicesPart, deviceProfiles, jobs, problems };
}

/** The tile sets that the scenarios' steps name (`{sets}`, STEPS.md 3.2). */
export function setsOf(scenarios) {
  const sets = new Set();
  for (const s of scenarios) {
    for (const step of s.steps) {
      for (const arg of step.args ?? []) {
        if (arg?.type !== 'sets') continue;
        for (const m of arg.text.matchAll(/`([^`]+)`/g)) sets.add(m[1]);
      }
    }
  }
  return [...sets].sort();
}

/** The failed scenarios of the emulator's parts in a reports folder (what --failed selects). */
export function lastFailed(reports) {
  const out = new Set();
  if (!existsSync(reports)) return out;
  for (const name of readdirSync(reports).sort()) {
    if (!EMULATOR_PART.test(name)) continue;
    try {
      const part = JSON.parse(readFileSync(path.join(reports, name), 'utf8'));
      for (const s of part.scenarios ?? []) if (s.result === 'failed') out.add(`${s.capability}: ${s.name}`);
    } catch {
      // A part that cannot be read holds no failure to select.
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The device's commands

/** Quotes a word for the device's shell, where it is not plain. */
export function shQuote(word) {
  const text = String(word);
  return /^[A-Za-z0-9_./:=@%+,-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\\''")}'`;
}

/** A scenario's id as the instrumentation takes it: base64url of its UTF-8, without padding. */
export function scenarioArg(id) {
  return Buffer.from(id, 'utf8').toString('base64url');
}

/** The `am instrument` command of one run; `extra` are more `-e` arguments. */
export function instrumentCommand({ cls, deviceRoot = DEVICE_ROOT, suite, scenarioId, extra = {} }) {
  const args = { class: cls, 'sunshine.root': deviceRoot };
  if (suite) args['sunshine.suite'] = suite;
  if (scenarioId !== undefined) args['sunshine.scenario64'] = scenarioArg(scenarioId);
  Object.assign(args, extra);
  const e = Object.entries(args).flatMap(([k, v]) => ['-e', shQuote(k), shQuote(v)]);
  return ['am', 'instrument', '-w', '-r', '--no-hidden-api-checks', ...e, RUNNER].join(' ');
}

/**
 * The resets before each scenario (D6.3), one shell command: each reset that fails prints
 * `reset failed: <what>` and the others go on. The window: the profile's display, or the
 * `@window-…` tag's size at the profile's density (`wm size`); the rest as the profile starts.
 */
export function resetCommands(profile, scenario) {
  const window = windowOf(scenario);
  const scale = profile.screen.dpi / 160;
  const size = window ? `wm size ${Math.round(window.widthPt * scale)}x${Math.round(window.heightPt * scale)}` : 'wm size reset';
  const location = profile.api >= 30 ? 'cmd location set-location-enabled true' : 'settings put secure location_mode 3';
  const resets = [
    ['the window', size],
    ['the density', 'wm density reset'],
    ['the font scale', 'settings put system font_scale 1.0'],
    ['the rotation', 'settings put system accelerometer_rotation 0 && settings put system user_rotation 0'],
    ['the dark mode', 'cmd uimode night no'],
    ['the location switch', location],
    ['the screen', 'input keyevent KEYCODE_WAKEUP && wm dismiss-keyguard'],
    ['the log', 'logcat -c'],
  ];
  return resets.map(([what, command]) => `{ ${command}; } >/dev/null 2>&1 || echo ${shQuote(`reset failed: ${what}`)}`).join('; ');
}

// ---------------------------------------------------------------------------------------------
// The instrumentation's output

/**
 * Parses the output of `am instrument -r`: the status bundles with their codes, the result bundle
 * and code, and `INSTRUMENTATION_FAILED` / `ABORTED`. A value that goes on over lines keeps them.
 * `pending` is a status bundle without its code (the process died while it was sent).
 */
export function parseInstrumentation(text) {
  const out = { statuses: [], result: {}, code: null, failed: null, aborted: null, pending: null };
  let bundle = {};
  let target = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    let m;
    if ((m = /^INSTRUMENTATION_STATUS: ([^=]*)=(.*)$/.exec(line))) {
      bundle[m[1]] = m[2];
      target = { values: bundle, key: m[1] };
    } else if ((m = /^INSTRUMENTATION_STATUS_CODE: (-?\d+)\s*$/.exec(line))) {
      out.statuses.push({ code: Number(m[1]), values: bundle });
      bundle = {};
      target = null;
    } else if ((m = /^INSTRUMENTATION_RESULT: ([^=]*)=(.*)$/.exec(line))) {
      out.result[m[1]] = m[2];
      target = { values: out.result, key: m[1] };
    } else if ((m = /^INSTRUMENTATION_CODE: (-?\d+)\s*$/.exec(line))) {
      out.code = Number(m[1]);
      target = null;
    } else if ((m = /(?:^|\s)INSTRUMENTATION_FAILED: (.*)$/.exec(line))) {
      // am prints it alone, or as `android.util.AndroidException: INSTRUMENTATION_FAILED: <runner>`.
      out.failed = m[1];
      target = null;
    } else if ((m = /^INSTRUMENTATION_ABORTED: (.*)$/.exec(line))) {
      out.aborted = m[1];
      target = null;
    } else if (target) {
      target.values[target.key] += `\n${line}`;
    }
  }
  if (Object.keys(bundle).length) out.pending = bundle;
  return out;
}

/** The device's statuses (code 7), in order: { event, value } or { event, error }. */
export function eventsOf(parsed) {
  const out = [];
  for (const s of parsed.statuses) {
    if (s.code !== STATUS_CODE || s.values['sunshine.event'] === undefined) continue;
    const event = s.values['sunshine.event'].trim();
    try {
      out.push({ event, value: JSON.parse(s.values['sunshine.json'] ?? '') });
    } catch (e) {
      out.push({ event, error: `the status "${event}" holds no JSON: ${e.message}` });
    }
  }
  return out;
}

const JUNIT = { 0: 'passed', '-1': 'error', '-2': 'failure', '-3': 'ignored', '-4': 'assumption failure' };

/** JUnit's end of the test as AndroidJUnitRunner reports it: { outcome, stack } or null. */
export function junitOf(parsed) {
  const ends = parsed.statuses.filter((s) => s.values.test !== undefined && JUNIT[s.code] !== undefined);
  if (!ends.length) return null;
  const last = ends.at(-1);
  return { outcome: JUNIT[last.code], stack: (last.values.stack ?? '').trim() };
}

/** The crash in a log (`logcat -v threadtime`): the first fatal exception, native crash or ANR of the app, in a few lines. */
export function crashOf(log) {
  const lines = log.split('\n').map((l) => l.replace(/\r$/, ''));
  const message = (l) => l.replace(/^.*?\s[VDIWEF]\s+[^:]*?:\s?/, '');
  for (let i = 0; i < lines.length; i++) {
    if (/AndroidRuntime.*FATAL EXCEPTION/.test(lines[i])) {
      const block = [message(lines[i])];
      for (let j = i + 1; j < lines.length && block.length < 3; j++) {
        if (!/AndroidRuntime/.test(lines[j])) continue;
        const text = message(lines[j]);
        if (/^Process: /.test(text)) continue;
        block.push(text.trim());
      }
      return block.join(' | ');
    }
    if (/Fatal signal \d+/.test(lines[i])) return message(lines[i]).trim();
    if (/ANR in com\.sunshine\.app/.test(lines[i])) return message(lines[i]).trim();
  }
  return null;
}

/** Why an instrumentation ended without its result, in one line. */
export function deathReason(parsed, crash) {
  const junit = junitOf(parsed);
  const first = (text) => text.split('\n').find((l) => l.trim())?.trim();
  const said = [crash, junit && junit.outcome !== 'passed' ? first(junit.stack) : null, parsed.result.shortMsg, parsed.result.longMsg && first(parsed.result.longMsg), parsed.failed, parsed.aborted].find((t) => t);
  return said ?? 'the instrumentation ended without the scenario\'s result';
}

/**
 * The entry of one scenario from its instrumentation (docs/test-report.md 2): the device's own
 * entry, or a failure at the step that ran last when there is none ("the process died", or the
 * real limit). A device entry that passed counts as failed when JUnit's test did not pass after it.
 */
export function outcomeOf(scenario, parsed, { timedOut = false, limitS = 300, elapsedMs = 0, crash = null } = {}) {
  const events = eventsOf(parsed);
  const bad = events.find((e) => e.error);
  const entry = events.find((e) => e.event === 'entry' && !e.error)?.value;
  const steps = events.filter((e) => e.event === 'step' && !e.error);
  const failedAt = (index, message) => {
    const i = Math.min(Math.max(1, index), scenario.steps.length);
    return { capability: scenario.capability, name: scenario.name, result: 'failed', durationMs: elapsedMs, failedStep: { index: i, text: scenario.steps[i - 1].text, message } };
  };
  if (bad) return failedAt(steps.at(-1)?.value.index ?? 1, `the device sent a status that cannot be read: ${bad.error}`);
  if (entry) {
    if (entry.capability !== scenario.capability || entry.name !== scenario.name) {
      return failedAt(1, `the device sent the entry of "${entry.capability}: ${entry.name}" for this scenario`);
    }
    const junit = junitOf(parsed);
    const ended = junit !== null && !timedOut;
    if (entry.result === 'passed' && (!ended || !['passed'].includes(junit.outcome))) {
      const why = timedOut ? `did not end within ${limitS} s` : ended ? `failed: ${junit.stack.split('\n')[0]}` : `died: ${deathReason(parsed, crash)}`;
      return failedAt(scenario.steps.length, `the scenario passed, then its instrumentation ${why}`);
    }
    return entry;
  }
  const last = steps.at(-1)?.value.index ?? 1;
  if (timedOut) return failedAt(last, `the scenario did not end within ${limitS} s of real time (D6.3): the instrumentation was stopped`);
  return failedAt(last, `the process died: ${deathReason(parsed, crash)}`);
}

// ---------------------------------------------------------------------------------------------
// The artifacts' folder (Artifacts.slug of the harness)

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;

/** 64-bit FNV-1a over the UTF-8 bytes (the harness's Seed.fnv1a). */
export function fnv1a(text) {
  let h = FNV_OFFSET;
  for (const b of Buffer.from(text, 'utf8')) h = BigInt.asUintN(64, (h ^ BigInt(b)) * FNV_PRIME);
  return h;
}

/** The folder of a scenario's artifacts, as Artifacts.slug names it on the device. */
export function slug(scenario) {
  const words = `${scenario.capability}-${scenario.name}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
  return `${words}-${fnv1a(scenario.id).toString(16).slice(-8)}`;
}

// ---------------------------------------------------------------------------------------------
// The part

const byScenario = (a, b) => (a.capability < b.capability ? -1 : a.capability > b.capability ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/** The part's object in the format of docs/test-report.md 2, entries sorted. */
export function partObject(part, commit, scenarios, cases = []) {
  return { format: 1, platform: 'android', commit, parts: [part], scenarios: [...scenarios].sort(byScenario), cases: [...cases].sort(byName) };
}

function writeJson(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.writing`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, file);
}

/** A part written after each scenario; with `append` it goes on from the part of the same commit. */
export class Part {
  constructor(file, name, commit, { append = false } = {}) {
    this.file = file;
    this.name = name;
    this.commit = commit;
    this.scenarios = new Map();
    this.cases = new Map();
    if (append && existsSync(file)) {
      const before = JSON.parse(readFileSync(file, 'utf8'));
      if (before.commit !== commit) throw new Error(`${file} holds the commit ${before.commit}, this run tests ${commit}: it is not appended to`);
      if (JSON.stringify(before.parts) !== JSON.stringify([name])) throw new Error(`${file} is the part ${JSON.stringify(before.parts)}, not ${name}`);
      for (const s of before.scenarios) this.scenarios.set(`${s.capability}: ${s.name}`, s);
      for (const c of before.cases) this.cases.set(c.name, c);
    }
  }

  add(entry) {
    const id = `${entry.capability}: ${entry.name}`;
    if (this.scenarios.has(id)) throw new Error(`the part ${this.name} holds ${id} already: a scenario runs once (QA-3)`);
    this.scenarios.set(id, entry);
  }

  addCase(entry) {
    if (this.cases.has(entry.name)) throw new Error(`the part ${this.name} holds the case ${entry.name} already`);
    this.cases.set(entry.name, entry);
  }

  write() {
    writeJson(this.file, partObject(this.name, this.commit, this.scenarios.values(), this.cases.values()));
  }
}

// ---------------------------------------------------------------------------------------------
// The files pushed to the device

function walk(dir, base) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, base));
    else out.push(path.relative(base, full));
  }
  return out;
}

/** The pinned tiles of the sets, as spec/testdata/manifest.csv lists them (the 404s have no file). */
export function tilesOf(root, sets) {
  const manifest = path.join(root, 'spec/testdata/manifest.csv');
  if (!sets.length || !existsSync(manifest)) return [];
  const [header, ...rows] = readFileSync(manifest, 'utf8').trim().split('\n');
  const cols = header.split(',');
  const at = (name) => cols.indexOf(name);
  const want = new Set(sets);
  const out = [];
  for (const row of rows) {
    const v = row.split(',');
    if (v[at('status')] !== '200') continue;
    if (!v[at('sets')].split(' ').some((s) => want.has(s))) continue;
    out.push(`spec/testdata/mapterhorn/${v[at('z')]}/${v[at('x')]}/${v[at('y')]}.webp`);
  }
  return out;
}

/** The repository's files that a run pushes, relative to the root. */
export function filesToPush(root, { mode, sets = [] }) {
  const files = ['android/build/scenarios.json', 'android/build/selftest.json'];
  const testdata = path.join(root, 'spec/testdata');
  const top = existsSync(testdata) ? readdirSync(testdata).filter((n) => statSync(path.join(testdata, n)).isFile()) : [];
  files.push(...top.map((n) => `spec/testdata/${n}`));
  if (mode === 'selftest') files.push(...walk(path.join(root, SELFTEST_ASSETS), root));
  if (mode === 'cases') {
    files.push('android/build/case-scenarios.json');
    for (const dir of ['spec/cases', 'spec/extra-cases', 'spec/testdata/mapterhorn']) files.push(...walk(path.join(root, dir), root));
  } else {
    files.push(...tilesOf(root, sets));
  }
  return [...new Set(files)].filter((f) => existsSync(path.join(root, f)));
}

/** Links (or copies) the files into a fresh stage folder; returns its top-level entries. */
export function stage(root, files, dir) {
  rmSync(dir, { recursive: true, force: true });
  for (const file of files) {
    const to = path.join(dir, file);
    mkdirSync(path.dirname(to), { recursive: true });
    try {
      linkSync(path.join(root, file), to);
    } catch {
      copyFileSync(path.join(root, file), to);
    }
  }
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

// ---------------------------------------------------------------------------------------------
// adb

function executable(file) {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/** The adb to use: $ADB, else `adb` on the PATH, else the SDK's. */
export function findAdb(env = process.env) {
  if (env.ADB) return env.ADB;
  for (const dir of (env.PATH ?? '').split(path.delimiter)) if (dir && executable(path.join(dir, 'adb'))) return path.join(dir, 'adb');
  const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT || '/opt/android-sdk';
  const inSdk = path.join(sdk, 'platform-tools', 'adb');
  if (executable(inSdk)) return inSdk;
  throw new Error('no adb: set $ADB, put adb on the PATH or install the SDK\'s platform-tools (ANDROID_HOME)');
}

export class Adb {
  constructor({ adb, serial, dryRun = false, log = console.log }) {
    this.adb = adb;
    this.serial = serial;
    this.dryRun = dryRun;
    this.log = log;
  }

  /** Runs adb; resolves { code, out, err, bytes, timedOut }. Never rejects for an exit code. */
  run(args, { timeoutMs = 120_000 } = {}) {
    const full = this.serial ? ['-s', this.serial, ...args] : args;
    if (this.dryRun) {
      this.log(`[dry-run] adb ${full.map((a) => (/^[A-Za-z0-9_./:=@%+,-]+$/.test(a) ? a : JSON.stringify(a))).join(' ')}`);
      return Promise.resolve({ code: 0, out: '', err: '', bytes: Buffer.alloc(0), timedOut: false });
    }
    return new Promise((resolve) => {
      const child = spawn(this.adb, full, { stdio: ['ignore', 'pipe', 'pipe'] });
      const out = [];
      const err = [];
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeoutMs);
      child.stdout.on('data', (d) => out.push(d));
      child.stderr.on('data', (d) => err.push(d));
      child.on('error', (e) => err.push(Buffer.from(String(e))));
      child.on('close', (code) => {
        clearTimeout(timer);
        const bytes = Buffer.concat(out);
        resolve({ code: code ?? -1, out: bytes.toString('utf8'), err: Buffer.concat(err).toString('utf8'), bytes, timedOut });
      });
    });
  }

  shell(command, options) {
    return this.run(['shell', command], options);
  }
}

// ---------------------------------------------------------------------------------------------
// The run

class DeviceError extends Error {}

function seconds(ms) {
  return (ms / 1000).toFixed(1);
}

/** Checks that the device has booted and is the profile's: its API level and Google Play services. */
async function checkDevice(adb, name, profile, log) {
  const waited = await adb.run(['wait-for-device'], { timeoutMs: 60_000 });
  if (waited.code !== 0 || waited.timedOut) throw new DeviceError(`no device answers adb (${waited.timedOut ? 'after 60 s' : waited.err.trim()}): start it with android/scripts/emulator.sh ${name}`);
  if (adb.dryRun) return;
  const prop = async (key) => (await adb.shell(`getprop ${key}`)).out.trim();
  if ((await prop('sys.boot_completed')) !== '1') throw new DeviceError('the device has not finished booting (sys.boot_completed is not 1)');
  const sdk = await prop('ro.build.version.sdk');
  if (Number(sdk) !== profile.api) throw new DeviceError(`the device runs API ${sdk}, the profile ${name} is API ${profile.api}: start it with android/scripts/emulator.sh ${name}`);
  const gms = (await adb.shell('pm path com.google.android.gms')).out.includes('package:');
  if (gms !== profile.playServices) throw new DeviceError(`the device ${gms ? 'has' : 'has no'} Google Play services, the profile ${name} ${profile.playServices ? 'has' : 'has none'}`);
  log(`device: API ${sdk}, ${gms ? 'with' : 'without'} Google Play services, ${(await prop('ro.product.model')) || 'unknown model'}`);
}

async function install(adb, root, o) {
  const apk = path.resolve(root, o.apk ?? APK);
  const testApk = path.resolve(root, o.testApk ?? TEST_APK);
  for (const file of [apk, testApk]) if (!adb.dryRun && !existsSync(file)) throw new DeviceError(`${file} is missing: node android/scripts/run.mjs build makes it`);
  await adb.run(['uninstall', TEST_APP]);
  await adb.run(['uninstall', APP]);
  for (const file of [apk, testApk]) {
    const r = await adb.run(['install', '-r', '-t', file], { timeoutMs: 300_000 });
    if (!adb.dryRun && !`${r.out}${r.err}`.includes('Success')) throw new DeviceError(`adb install ${path.basename(file)} failed: ${(r.out + r.err).trim()}`);
  }
}

async function push(adb, root, files, deviceRoot, log) {
  const dir = path.join(root, 'android/build/emulator-push');
  const bytes = files.reduce((n, f) => n + statSync(path.join(root, f)).size, 0);
  log(`push: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB, to ${deviceRoot}`);
  const top = adb.dryRun ? [...new Set(files.map((f) => f.split('/')[0]))].sort() : stage(root, files, dir);
  await adb.shell(`rm -rf ${shQuote(deviceRoot)} && mkdir -p ${shQuote(deviceRoot)}`);
  const r = await adb.run(['push', ...top.map((t) => path.join(dir, t)), `${deviceRoot}/`], { timeoutMs: 600_000 });
  if (!adb.dryRun && r.code !== 0) throw new DeviceError(`adb push failed: ${(r.out + r.err).trim()}`);
  await adb.shell(`chmod -R 755 ${shQuote(deviceRoot)}`);
}

/** Resets the app: its data and permissions (`pm clear`), then the profile's settings. */
async function reset(adb, profile, scenario, warn) {
  const cleared = await adb.shell(`pm clear ${APP}`);
  if (!adb.dryRun && !cleared.out.includes('Success')) return `pm clear ${APP} failed: ${(cleared.out + cleared.err).trim()}`;
  const r = await adb.shell(resetCommands(profile, scenario));
  for (const line of r.out.split('\n')) if (line.startsWith('reset failed')) warn(`${scenario.id}: ${line.trim()}`);
  return null;
}

/** Pulls the artifacts of a failed scenario and adds the host's: the log and the instrumentation's output. */
async function keepArtifacts(adb, root, { id, slugName, reportsOnDevice, entry, output, log, screenshot }) {
  const reports = path.join(root, 'android/reports');
  const dir = path.join(reports, 'artifacts', slugName);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.join(reports, 'artifacts'), { recursive: true });
  if (reportsOnDevice) await adb.run(['pull', `${reportsOnDevice}/artifacts/${slugName}`, path.join(reports, 'artifacts')], { timeoutMs: 120_000 });
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'instrumentation.txt'), output);
  writeFileSync(path.join(dir, 'logcat.txt'), log);
  if (screenshot && !existsSync(path.join(dir, 'screenshot.png'))) writeFileSync(path.join(dir, 'screenshot.png'), screenshot);
  const kept = readdirSync(dir)
    .sort()
    .map((n) => `artifacts/${slugName}/${n}`);
  const named = (entry.artifacts ?? []).filter((a) => existsSync(path.join(reports, a)));
  const missing = (entry.artifacts ?? []).filter((a) => !existsSync(path.join(reports, a)));
  if (missing.length) appendFileSync(path.join(dir, 'instrumentation.txt'), `\n[emulator-run] not pulled from the device: ${missing.join(', ')}\n`);
  entry.artifacts = [...new Set([...named, ...kept])].sort();
  return id;
}

/** Runs one instrumentation of one scenario; returns { entry, events, parsed, output, ms }. */
async function runScenario(ctx, scenario, { suite, extra = {} }) {
  const { adb, o, profile, limitS, logFile, root, warn } = ctx;
  const started = Date.now();
  const failedReset = await reset(adb, profile, scenario, warn);
  const command = instrumentCommand({ cls: SCENARIO_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, suite, scenarioId: scenario.id, extra });
  if (failedReset) {
    const entry = { capability: scenario.capability, name: scenario.name, result: 'failed', durationMs: 0, failedStep: { index: 1, text: scenario.steps[0].text, message: `the emulator could not reset the app before the scenario: ${failedReset}` } };
    return { entry, events: [], parsed: parseInstrumentation(''), output: '', ms: Date.now() - started };
  }
  const r = await adb.shell(command, { timeoutMs: limitS * 1000 });
  if (adb.dryRun) return { entry: null, events: [], parsed: null, output: '', ms: 0 };
  let screenshot = null;
  if (r.timedOut) {
    screenshot = (await adb.run(['exec-out', 'screencap', '-p'], { timeoutMs: 30_000 })).bytes;
    await adb.shell(`am force-stop ${APP}`);
  }
  const output = r.out + (r.err ? `\n[stderr]\n${r.err}` : '');
  appendFileSync(logFile, `\n===== ${scenario.id}\n$ adb shell ${command}\n${output}${r.timedOut ? `\n[emulator-run] stopped after ${limitS} s\n` : ''}`);
  const parsed = parseInstrumentation(`${r.out}\n${r.err}`);
  const events = eventsOf(parsed);
  if (parsed.failed && !events.length) throw new DeviceError(`the instrumentation did not start: INSTRUMENTATION_FAILED: ${parsed.failed}\n${r.out.trim()}`);
  const ms = Date.now() - started;
  const before = await adb.run(['logcat', '-d', '-v', 'threadtime'], { timeoutMs: 60_000 });
  const entry = outcomeOf(scenario, parsed, { timedOut: r.timedOut, limitS, elapsedMs: ms, crash: crashOf(before.out) });
  if (entry.result === 'failed') {
    if (!screenshot && !events.some((e) => e.event === 'entry')) screenshot = (await adb.run(['exec-out', 'screencap', '-p'], { timeoutMs: 30_000 })).bytes;
    const startedEvent = events.find((e) => e.event === 'started')?.value;
    await keepArtifacts(adb, root, {
      id: scenario.id,
      slugName: startedEvent?.slug ?? slug(scenario),
      reportsOnDevice: startedEvent?.reports ?? `/sdcard/Android/data/${APP}/files/sunshine-reports`,
      entry,
      output,
      log: before.out,
      screenshot: screenshot?.length ? screenshot : null,
    });
  }
  return { entry, events, parsed, output, ms };
}

async function compile(root, o, log) {
  if (o.compiled) return;
  const { compileAll } = await import('./features.mjs');
  await compileAll({ root, android: path.join(root, 'android'), log });
}

function readCompiled(root, name) {
  const file = path.join(root, 'android/build', name);
  if (!existsSync(file)) throw new UsageError(`${file} is missing: run node android/scripts/features.mjs, or leave out --compiled`);
  return JSON.parse(readFileSync(file, 'utf8'));
}

function summary(log, name, results, startedAt, shardsOf) {
  const failed = results.filter((r) => r.entry.result === 'failed');
  const total = Date.now() - startedAt;
  const mean = results.length ? results.reduce((n, r) => n + r.ms, 0) / results.length : 0;
  log(`\n${name}: ${results.length} scenarios, ${results.length - failed.length} passed, ${failed.length} failed, in ${seconds(total)} s (mean ${seconds(mean)} s a scenario${shardsOf ? `; ${shardsOf(mean)}` : ''})`);
  for (const r of failed) log(`  FAILED ${r.entry.capability}: ${r.entry.name}\n    step ${r.entry.failedStep.index} \`${r.entry.failedStep.text}\`: ${r.entry.failedStep.message.split('\n')[0]}`);
  return failed.length;
}

/** The scenarios of a profile, or a selection (D6.3). */
async function scenariosRun(o, ctx) {
  const { root, config, log } = ctx;
  const reports = path.join(root, 'android/reports');
  const failedIds = o.failed ? lastFailed(reports) : new Set();
  if (o.failed && !failedIds.size) {
    log('no scenario failed in the parts of android/reports/: nothing to run');
    return { code: 0, results: [] };
  }
  await compile(root, o, log);
  const compiled = readCompiled(root, 'scenarios.json');
  const weights = readWeights(path.join(root, 'android/harness/weights.json'));
  const { chosen, elsewhere, cases } = select(compiled.scenarios, o, config, { weights, failed: failedIds });
  const name = partName(o);
  if (selection(o)) {
    for (const s of elsewhere) log(`note: ${s.id} runs on the profile ${profileOf(s, config)} (--profile ${profileOf(s, config)})`);
    if (cases.length) log(`note: ${cases.length} case scenarios of the selection run with their cases: --cases (the job android-device-cases)`);
  } else {
    log(`note: ${elsewhere.length} scenarios run on other profiles, ${cases.length} case scenarios with --cases`);
  }
  if (selection(o) && !chosen.length) throw new UsageError(`no scenario of the selection runs on the profile ${o.profile}`);
  const commit = compiled.commit;
  if (!o.dryRun && !COMMIT.test(commit ?? '')) throw new UsageError(`android/build/scenarios.json names no commit ("${commit}"): the report needs the commit that was tested`);
  log(`emulator: ${chosen.length} scenarios on the profile ${o.profile} into the part ${name}${o.shard ? ` (shard ${o.shard.n} of ${o.shard.m})` : ''}`);
  const sets = setsOf(chosen);
  return runEach(ctx, { name, commit, scenarios: chosen, suite: 'scenarios', files: filesToPush(root, { mode: 'scenarios', sets }) });
}

async function runEach(ctx, { name, commit, scenarios, suite, files, onResult }) {
  const { adb, o, root, config, log } = ctx;
  const profile = config.profiles[o.profile];
  await checkDevice(adb, o.profile, profile, log);
  await install(adb, root, o);
  await push(adb, root, files, o.deviceRoot ?? DEVICE_ROOT, log);
  const emuDir = path.join(root, 'android/reports/emulator');
  const logFile = path.join(emuDir, `${name}.log`);
  if (!adb.dryRun) {
    mkdirSync(emuDir, { recursive: true });
    if (!o.append) writeFileSync(logFile, '');
  }
  const part = adb.dryRun ? null : new Part(path.join(root, 'android/reports', `${name}.json`), name, commit, { append: o.append });
  part?.write();
  const timingsFile = path.join(emuDir, `${name}.timings.json`);
  const timings = o.append && existsSync(timingsFile) ? JSON.parse(readFileSync(timingsFile, 'utf8')) : {};
  const results = [];
  const startedAt = Date.now();
  const run = { ...ctx, profile, logFile, limitS: o.limitS ?? config.scenarioLimitS };
  for (const [i, scenario] of scenarios.entries()) {
    const r = await runScenario(run, scenario, { suite });
    if (adb.dryRun) {
      log(`[dry-run] would run ${scenario.id}`);
      continue;
    }
    part.add(r.entry);
    part.write();
    timings[scenario.id] = r.ms;
    writeJson(timingsFile, timings);
    results.push(r);
    onResult?.(scenario, r);
    log(`[${i + 1}/${scenarios.length}] ${r.entry.result === 'passed' ? 'passed' : 'FAILED'} ${scenario.id} (${seconds(r.ms)} s)`);
  }
  if (adb.dryRun) {
    log(`[dry-run] ${scenarios.length} scenarios would run into android/reports/${name}.json; nothing was written`);
    return { code: 0, results };
  }
  const budgetS = 12 * 60;
  const failed = summary(log, name, results, startedAt, (mean) => `${Math.ceil((mean / 1000) * scenarios.length)} s for this run; at ${budgetS} s of scenarios a job, ${Math.ceil(((mean / 1000) * scenarios.length) / budgetS)} job(s) for these`);
  log(`part: ${path.relative(root, part.file)}; log: ${path.relative(root, logFile)}`);
  return { code: failed ? 1 : 0, results };
}

/** The self-test on the emulator (D7: shard 1 runs it first). */
async function selftestRun(o, ctx) {
  const { root, adb, log } = ctx;
  await compile(root, o, log);
  const compiled = readCompiled(root, 'selftest.json');
  const feature = o.feature;
  const selected = compiled.scenarios.filter((s) => !feature || path.basename(s.file, '.feature') === feature || s.capability === feature);
  if (!selected.length) throw new UsageError(`no self-test scenario of the feature "${feature}"`);
  const name = partName(o);
  const commit = compiled.commit;
  if (!o.dryRun && !COMMIT.test(commit ?? '')) throw new UsageError(`android/build/selftest.json names no commit ("${commit}")`);
  log(`self-test on the emulator: ${selected.length} scenarios`);
  const problems = [];
  const ran = new Set();
  const { results } = await runEach(ctx, {
    name,
    commit,
    scenarios: selected,
    suite: 'selftest',
    files: filesToPush(root, { mode: 'selftest' }),
    onResult: (scenario, r) => {
      const verdict = r.events.find((e) => e.event === 'selftest')?.value;
      if (!verdict) problems.push(`${scenario.id}: no verdict from the device (${r.entry.failedStep?.message.split('\n')[0] ?? 'it passed'})`);
      else {
        if (verdict.verdict) problems.push(`${scenario.id}: ${verdict.verdict}`);
        if (verdict.runId !== compiled.runId) problems.push(`${scenario.id}: the device ran the compile ${verdict.runId}, the host ${compiled.runId}`);
        for (const n of verdict.ran ?? []) ran.add(n);
      }
    },
  });
  if (adb.dryRun) return 0;
  // The checks after the suite, on the device, over the part and the steps that ran.
  const reportsDir = path.join(root, 'android/build/emulator-selftest');
  rmSync(reportsDir, { recursive: true, force: true });
  mkdirSync(reportsDir, { recursive: true });
  writeJson(path.join(reportsDir, 'selftest.json'), partObject('selftest', commit, results.map((r) => r.entry)));
  writeFileSync(path.join(reportsDir, '.selftest.steps'), `${compiled.runId}\n${[...ran].sort((a, b) => a - b).join(' ')}\n`);
  const deviceReports = `${o.deviceRoot ?? DEVICE_ROOT}/android/reports`;
  await adb.shell(`mkdir -p ${shQuote(deviceReports)}`);
  for (const f of ['selftest.json', '.selftest.steps']) await adb.run(['push', path.join(reportsDir, f), `${deviceReports}/${f}`]);
  await adb.shell(`chmod -R 755 ${shQuote(deviceReports)}`);
  await adb.shell(`pm clear ${APP}`);
  const extra = { 'sunshine.afterAll': 'true' };
  if (o.complete) extra['sunshine.complete'] = 'true';
  if (feature) extra['sunshine.feature'] = feature;
  const command = instrumentCommand({ cls: SCENARIO_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, suite: 'selftest', extra });
  const r = await adb.shell(command, { timeoutMs: (o.limitS ?? ctx.config.scenarioLimitS) * 1000 });
  appendFileSync(path.join(root, 'android/reports/emulator', `${name}.log`), `\n===== after the suite\n$ adb shell ${command}\n${r.out}${r.err}`);
  const after = eventsOf(parseInstrumentation(r.out)).find((e) => e.event === 'afterAll');
  if (!after || after.error) problems.push(`the checks after the suite sent no result: ${after?.error ?? deathReason(parseInstrumentation(r.out), null)}`);
  else problems.push(...after.value.problems);
  if (problems.length) {
    log(`\nself-test on the emulator: ${problems.length} problems`);
    for (const p of problems) log(`  ${p}`);
    return 1;
  }
  log(`\nself-test on the emulator: ${selected.length} scenarios as expected, the checks after the suite found nothing`);
  return 0;
}

/** The listing of the case scenarios of Android, for the device (it has no Node). */
function caseListing(root) {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/spec/list.mjs'), '--platform', 'android', '--kind', 'case', '--root', root], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new DeviceError(`tools/spec/list.mjs failed (exit ${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout).map((s) => ({ capability: s.capability, name: s.name, case: s.case }));
}

/** The cases on the emulator (D6.1, D7: android-device-cases). */
async function casesRun(o, ctx) {
  const { root, adb, config, log } = ctx;
  const { headCommit } = await import('./features.mjs');
  const listing = o.compiled && existsSync(path.join(root, 'android/build/case-scenarios.json')) ? JSON.parse(readFileSync(path.join(root, 'android/build/case-scenarios.json'), 'utf8')) : caseListing(root);
  writeJson(path.join(root, 'android/build/case-scenarios.json'), listing);
  const commit = headCommit(root);
  if (!o.dryRun && !COMMIT.test(commit ?? '')) throw new UsageError('the cases need the commit that is tested (git rev-parse HEAD)');
  const name = partName(o);
  const profile = config.profiles[o.profile];
  await checkDevice(adb, o.profile, profile, log);
  await install(adb, root, o);
  await push(adb, root, filesToPush(root, { mode: 'cases' }), o.deviceRoot ?? DEVICE_ROOT, log);
  await adb.shell(`pm clear ${APP} && logcat -c`);
  const extra = o.case ? { 'sunshine.case': o.case } : {};
  const command = instrumentCommand({ cls: CASES_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, extra });
  const limitS = o.limitS ?? config.casesLimitS;
  const started = Date.now();
  const r = await adb.shell(command, { timeoutMs: limitS * 1000 });
  if (adb.dryRun) {
    log(`[dry-run] the cases would run into android/reports/${name}.json; nothing was written`);
    return 0;
  }
  if (r.timedOut) await adb.shell(`am force-stop ${APP}`);
  const emuDir = path.join(root, 'android/reports/emulator');
  mkdirSync(emuDir, { recursive: true });
  writeFileSync(path.join(emuDir, `${name}.log`), `$ adb shell ${command}\n${r.out}${r.err}`);
  const parsed = parseInstrumentation(`${r.out}\n${r.err}`);
  if (parsed.failed && !eventsOf(parsed).length) throw new DeviceError(`the instrumentation did not start: INSTRUMENTATION_FAILED: ${parsed.failed}`);
  const logcat = (await adb.run(['logcat', '-d', '-v', 'threadtime'], { timeoutMs: 60_000 })).out;
  writeFileSync(path.join(emuDir, `${name}.logcat.txt`), logcat);
  const part = new Part(path.join(root, 'android/reports', `${name}.json`), name, commit, { append: o.append });
  let open = null;
  for (const e of eventsOf(parsed)) {
    if (e.error) throw new DeviceError(e.error);
    if (e.event === 'caseStarted') open = e.value.name;
    else if (e.event === 'case') {
      part.addCase(e.value);
      open = null;
    } else if (e.event === 'entry') part.add(e.value);
  }
  const junit = junitOf(parsed);
  const ended = !r.timedOut && junit !== null;
  if (open) {
    // The case that was running when the instrumentation ended: failed, and its case scenarios with it.
    const why = r.timedOut ? `the cases did not end within ${limitS} s of real time` : `the process died: ${deathReason(parsed, crashOf(logcat))}`;
    part.addCase({ name: open, result: 'failed', durationMs: Date.now() - started, message: why });
    for (const s of listing.filter((x) => x.case === open)) part.add({ capability: s.capability, name: s.name, result: 'failed', durationMs: 0, failedStep: { index: 3, text: 'the result of the case is as expected', message: why } });
  }
  part.write();
  const cases = [...part.cases.values()];
  const failed = cases.filter((c) => c.result === 'failed');
  log(`\n${name}: ${cases.length} cases, ${cases.length - failed.length} passed, ${failed.length} failed, ${part.scenarios.size} case scenarios, in ${seconds(Date.now() - started)} s`);
  for (const c of failed) log(`  FAILED ${c.name}: ${c.message ?? (c.values ?? []).map((v) => JSON.stringify(v)).join('; ')}`);
  if (!ended) log(`the instrumentation ended early: ${r.timedOut ? `after ${limitS} s` : deathReason(parsed, crashOf(logcat))}; the cases after it did not run`);
  return failed.length || !ended ? 1 : 0;
}

async function planRun(o, ctx) {
  const { root, config, log } = ctx;
  await compile(root, o, (line) => process.stderr.write(`${line}\n`));
  const compiled = readCompiled(root, 'scenarios.json');
  const p = plan(compiled.scenarios, config);
  log(`count=${p.count}`);
  log(`shards=${JSON.stringify(p.shards)}`);
  log(`devices-part=${p.devicesPart}`);
  log(`device-profiles=${p.deviceProfiles.join(' ')}`);
  process.stderr.write(
    `plan: ${p.jobs.shards} scenarios in ${p.count} shards on default (about ${Math.ceil(p.jobs.shards / p.count)} each), ${p.jobs.timing} timing scenarios, ${p.jobs.devices} on ${p.deviceProfiles.join(', ') || 'no other profile'} (part ${p.devicesPart}), ${p.jobs.cases} case scenarios with the cases\n`,
  );
  if (p.problems.length) {
    process.stderr.write(`plan: ${p.problems.length} problems\n${p.problems.map((x) => `  ${x}`).join('\n')}\n`);
    return 1;
  }
  return 0;
}

export async function main(argv, { env = process.env, log = console.log, warn = (m) => console.error(`warning: ${m}`) } = {}) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`emulator-run.mjs: ${e.message}`);
    return 2;
  }
  const root = path.resolve(o.root ?? ROOT);
  try {
    const config = readConfig(o.config ? path.resolve(o.config) : CONFIG);
    if (!config.profiles[o.profile]) throw new UsageError(`--profile is one of ${Object.keys(config.profiles).join(', ')}, found "${o.profile}"`);
    const ctx = { root, config, log, warn, o };
    if (o.plan) return await planRun(o, ctx);
    ctx.adb = new Adb({ adb: o.dryRun ? 'adb' : findAdb(env), serial: o.serial ?? env.ANDROID_SERIAL, dryRun: o.dryRun, log });
    if (o.selftest) return await selftestRun(o, ctx);
    if (o.cases) return await casesRun(o, ctx);
    return (await scenariosRun(o, ctx)).code;
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`emulator-run.mjs: ${e.message}`);
      return 2;
    }
    if (e instanceof DeviceError || (e && e.problems)) {
      console.error(`emulator-run.mjs: ${e.message}`);
      return 1;
    }
    throw e;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(`emulator-run.mjs: ${e.stack ?? e}`);
      process.exitCode = 1;
    },
  );
}
