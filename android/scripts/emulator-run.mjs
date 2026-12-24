#!/usr/bin/env node
// The scenarios, the self-test and the cases on the emulator (design D6.3, D7, DX-2). Trust-critical
// (QA-8): it joins the device's entries into the report part that counts for Android
// (openspec/STEPS.md 4.8, docs/test-report.md 6.5).
//
//   node android/scripts/emulator-run.mjs [--profile <p>] [--shard n/m] [--timing]
//        [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed]
//        [--part <name>] [--append] [--serial <s>] [--compiled] [--dry-run]
//        [--tier pull-request|main]
//   node android/scripts/emulator-run.mjs --restarts [--selftest] [--compiled]
//   node android/scripts/emulator-run.mjs --selftest [--complete] [--feature <f>] [--shard n/m]
//        [--summary <file>]
//   node android/scripts/emulator-run.mjs --selftest-union [--complete] [--summary <file>]
//   node android/scripts/emulator-run.mjs --cases [--case <name>]
//   node android/scripts/emulator-run.mjs --plan [--tier pull-request|main]
//
// The emulator runs already (android/scripts/emulator.sh <profile>). The script compiles the
// scenarios (android/scripts/features.mjs; `--compiled` uses android/build/ as it is), checks that
// the device is the profile's (its API level, Google Play services or none), installs the app's
// agent build and the driver (change emulator-driver; `run.mjs apks` builds both), pushes the
// compiled files, the self-test's files and the pinned tiles that the selected scenarios name to
// /data/local/tmp/sunshine/, then runs each scenario in an instrumentation of the driver of its own:
//
//   adb shell pm clear com.sunshine.app; the resets of the profile (resetCommands);
//   adb shell am instrument -w -r -e class sunshine.driver.DriverScenario
//       -e sunshine.scenario64 <id, base64url> ... sunshine.driver/sunshine.driver.DriverRunner
//
// The driver is a self-instrumenting APK in a process of its own: it holds the world and the
// scenario, and the app runs in its own process, as the delivered app does. The cases run
// CasesOnDevice in the driver's own process (a case is a pure calculation and needs no app).
//
// The device sends the scenario's entry of the part as an instrumentation status (result code 7,
// `sunshine.event` and `sunshine.json`, see OnDevice.kt); the script only joins the entries,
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
// android-timing), the restarts set (a step 60 or 219, which restart the device; restartsOf) only
// with --restarts (the job android-restarts), and the others in shards (--shard n/m,
// greedy by android/harness/weights.json); another profile runs all of its scenarios. --rule, --name, --capability and --failed (the failed
// scenarios of the parts in android/reports/) select among them, @timing ones included (DX-2).
//
// The tier (change test-tiers, STEPS.md 4.8, DX-4): `--tier main`, the default, is all of the
// above, and its parts are the platform's report. With `--tier pull-request` the shards of
// `default` hold only the device scenarios (`device` in the compiled scenarios, which features.mjs
// copies from the shared listing); the JVM run gives the result of the others, and the report
// check (tools/checks/report-check.mjs --in-process) takes no device scenario's result from it.
// The timing scenarios, the restarts set and the other profiles run as on main: each of their
// scenarios is a timing scenario or uses a step that needs the emulator.
//
// The parts: shard-<n>, timing, restarts, device-<profile>, targeted (a selection), emulator (none of these),
// emulator-selftest (emulator-selftest-<n> for a part of it, emulator-selftest-restarts for the
// self-test's scenarios of the restarts set), device-cases; --part names it,
// --append adds to it (the job android-devices writes the four profiles into `shard-<shards + 1>`).
// Only shard-*, timing and cases make the platform's report (report-android).
//
// --selftest runs android/build/selftest.json on the device, scenario by scenario, and compares each
// with its @fails-at tag (SelfTest.verdict on the device): the log names each scenario "as
// expected" or "NOT AS EXPECTED" with what differs, and only a scenario that is not as expected
// keeps its artifacts (a @fails-at scenario that fails at its step with its sentence is a self-test
// that passes). Then it pushes the part and the run's scenarios and runs the checks after the suite
// there over them (the failing step's name in the part; the steps of STEPS.md 4.8 against the
// definitions marked emulator-only); the device also names every step that has a definition. The
// run's record (emulator/<part>.record.json: each scenario's verdict and the steps it ran, the
// device's checks and its defined steps) is what the union reads. With --shard n/m the run is
// part n of the self-test (greedy by android/harness/weights.json, as the scenarios' shards) without
// the scenarios of the restarts set, and CI runs the parts in parallel (job android-emulator-selftest);
// --selftest --restarts runs those (the job android-restarts's second part, the part
// emulator-selftest-restarts). --selftest-union then reads the
// records of all parts (emulator/emulator-selftest-<n>.record.json and
// emulator-selftest-restarts.record.json, downloaded) and checks them
// once over their union (job android-emulator-selftest-complete): every self-test scenario ran
// in exactly one part and as expected, every part's checks found nothing, and with --complete every
// Android step of the vocabulary has a definition and ran in some part, the emulator's steps
// included (`selftest --complete` on the emulator, design D6.2). --selftest without --shard is the
// whole self-test in one run, followed by the same union over its one record. --summary appends
// the union's result to a Markdown file (CI: $GITHUB_STEP_SUMMARY).
//
// --cases runs CasesOnDevice in one instrumentation over spec/cases/, spec/extra-cases/ and
// spec/testdata/ and writes the part `device-cases` (D6.1), which
// `tools/checks/report-check.mjs --only cases` checks. --plan prints, for $GITHUB_OUTPUT, the
// shards of the job android-emulator (the number is `shards` in emulator-images.json, the one place
// to change it; with --tier pull-request as many as the device scenarios' seconds of
// android/harness/weights.json need at `shardS` seconds a shard, and never more than `shards`),
// the part of the job android-devices and its profiles, the parts of the self-test
// (from its seconds: `selftest` in emulator-images.json), and fails when a scenario would run in no
// job or in two (with --tier pull-request: a device scenario or a timing scenario). --dry-run prints what would run and every adb command, without a device.
//
// adb: $ADB, else `adb` on the PATH, else $ANDROID_HOME/platform-tools/adb.
// Exit codes: 0 every selected test passed; 1 a test failed, or the device is not ready; 2 a usage
// error.

import { spawn, spawnSync } from 'node:child_process';
import { accessSync, appendFileSync, constants, copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assignShards, DEFAULT_MS, parseShard, readWeights } from './shards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');

export const APP = 'com.sunshine.app';
export const SCENARIO_CLASS = 'sunshine.driver.DriverScenario';
export const CASES_CLASS = 'sunshine.emulator.CasesOnDevice';
export const DEVICE_ROOT = '/data/local/tmp/sunshine';
/** The result code of the device's statuses (OnDevice.kt `Status.CODE`). */
export const STATUS_CODE = 7;
/** The device tags of STEPS.md 2.7 that choose a profile; `@window-…` is set by `wm size`. */
export const DEVICE_TAG = /^@(android-\d+|no-play-services)$/;
export const CONFIG = path.join(HERE, 'emulator-images.json');
/** The delivered APK, which app-start.mjs starts alone; the scenarios run on the agent build. */
export const APK = 'android/app/build/outputs/apk/release/app-release.apk';
/**
 * The driver's run (change emulator-driver): the app's agent build in its own process and the
 * self-instrumenting driver, which runs each scenario from outside the app's process.
 */
export const DRIVER = {
  testApp: 'sunshine.driver',
  runner: 'sunshine.driver/sunshine.driver.DriverRunner',
  apk: 'android/app/build/outputs/apk/agent/app-agent.apk',
  testApk: 'android/driver/build/outputs/apk/agent/driver-agent.apk',
  // Step 209 (L10): the agent build with the version code 101, which the driver installs from the
  // device's folder; after a scenario that installed it, the host installs version 100 again.
  updateApk: 'android/app/build/outputs/apk/agent-update/app-agent-update.apk',
  updateOnDevice: 'app-agent-update.apk',
};

/** The version code in the answer of `pm list packages --show-versioncode <app>`, or null. */
export function versionCodeOf(text, app = APP) {
  const m = new RegExp(`^package:${app.replace(/\./g, '\\.')} versionCode:(\\d+)`, 'm').exec(text);
  return m ? m[1] : null;
}
const SELFTEST_ASSETS = 'android/harness/src/main/assets/selftest';
/** The self-test's part on the emulator; a part of it is `emulator-selftest-<n>`. */
export const SELFTEST_PART = 'emulator-selftest';
/** The step `the case {text}` (STEPS.md 6.17): the case folder that a scenario needs on the device. */
const CASE_STEP = 199;
const PART_NAME = /^[a-z0-9._-]+$/;
const COMMIT = /^([0-9a-f]{40}|[0-9a-f]{64})$/;
/** The parts of an emulator run whose failed scenarios --failed selects. */
const EMULATOR_PART = /^(shard-\d+|timing|emulator|restarts|device-[a-z0-9.-]+|targeted|earlier-targeted)\.json$/;

export class UsageError extends Error {}

// ---------------------------------------------------------------------------------------------
// Options and configuration

const VALUE = new Set(['profile', 'shard', 'rule', 'name', 'capability', 'part', 'serial', 'feature', 'case', 'root', 'config', 'device-root', 'limit-s', 'summary', 'tier']);
/** The tiers of a run (STEPS.md 4.8): what a pull request runs on the emulator, and what `main` runs. */
export const TIERS = ['pull-request', 'main'];
const FLAG = new Set(['timing', 'failed', 'append', 'compiled', 'dry-run', 'selftest', 'selftest-union', 'complete', 'cases', 'plan', 'restarts']);

/** The options of the command line; throws UsageError. */
export function parseArgs(argv) {
  const o = { profile: 'default', tier: 'main' };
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
  const modes = ['selftest', 'selftestUnion', 'cases', 'plan', 'timing', 'restarts'].filter((k) => o[k] && !(k === 'restarts' && o.selftest));
  if (modes.length > 1) throw new UsageError(`${modes.map((k) => `--${k === 'selftestUnion' ? 'selftest-union' : k}`).join(' and ')} do not go together`);
  if (o.complete && !o.selftest && !o.selftestUnion) throw new UsageError('--complete goes with --selftest or --selftest-union');
  if (o.summary !== undefined && !o.selftest && !o.selftestUnion) throw new UsageError('--summary goes with --selftest or --selftest-union');
  if (o.feature !== undefined && !o.selftest) throw new UsageError('--feature goes with --selftest');
  if (o.case !== undefined && !o.cases) throw new UsageError('--case goes with --cases');
  if ((o.selftest || o.selftestUnion || o.cases || o.plan) && selection(o)) throw new UsageError('--rule, --name, --capability and --failed select scenarios, not with --selftest, --selftest-union, --cases or --plan');
  if ((o.selftestUnion || o.cases || o.plan) && o.shard) throw new UsageError('--shard goes with the scenarios or --selftest (a part of the self-test)');
  if (o.selftestUnion && (o.part || o.append)) throw new UsageError('--selftest-union reads the parts of the self-test: no --part or --append');
  if (o.selftest && o.shard && o.part) throw new UsageError('a part of the self-test is named by its shard: no --part with --selftest --shard');
  if (o.selftest && o.shard && o.complete) throw new UsageError('the completeness needs every part of the self-test: --selftest-union --complete, not --complete with --shard');
  if (o.append && !o.part) throw new UsageError('--append needs --part');
  if (o.restarts && (selection(o) || o.feature !== undefined || o.shard)) throw new UsageError('--restarts is the whole restarts set: no --rule, --name, --capability, --failed, --feature or --shard');
  if (o.restarts && o.profile !== 'default') throw new UsageError('--restarts runs on the profile default');
  if (!TIERS.includes(o.tier)) throw new UsageError(`--tier is ${TIERS.join(' or ')}, found "${o.tier}"`);
  if (o.tier === 'pull-request' && (o.selftest || o.selftestUnion || o.cases || selection(o))) {
    throw new UsageError("--tier pull-request goes with the scenarios' runs and --plan: not with --selftest, --selftest-union, --cases, --rule, --name, --capability or --failed");
  }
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
  for (const key of ['scenarioLimitS', 'casesLimitS', 'shardS']) if (!Number.isInteger(c[key]) || c[key] < 1) problems.push(`${key} is a whole number of seconds`);
  for (const key of ['scenarioS', 'partS']) if (!Number.isInteger(c.selftest?.[key]) || c.selftest[key] < 1) problems.push(`selftest.${key} is a whole number of seconds`);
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

/** The steps that restart the device (STEPS.md 6.4): 60, a restart, and 219, a loss of power. */
const DEVICE_RESTART_STEPS = new Set([60, 219]);

/**
 * Whether a scenario is in the restarts set (change emulator-driver, stage 5, L12): a step 60 or
 * 219 restarts the device, which only the driver goes on after, in phases (the job android-restarts).
 * It stays out of the shards: a restart in a shard would cost the shard's next scenarios the
 * device's state.
 */
export function restartsOf(scenario) {
  return scenario.steps.some((s) => DEVICE_RESTART_STEPS.has(s.number));
}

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
 * Whether a compiled scenario is a device scenario of STEPS.md 4.8 (`device`, which features.mjs
 * copies from the shared listing). A compiled file without the property is refused: a run that
 * took every scenario for none would run nothing and pass.
 */
export function isDevice(scenario) {
  if (typeof scenario.device !== 'boolean') throw new Error(`${scenario.id}: the compiled scenario does not say whether it is a device scenario (\`device\`): compile again (node android/scripts/features.mjs)`);
  return scenario.device;
}

/**
 * The scenarios to run: `chosen`, in the compiled file's order; `elsewhere`, those of the
 * selection that another profile runs; `cases`, the case scenarios of the selection. With the
 * tier of a pull request the shards of `default` hold only the device scenarios.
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
  else if (o.restarts) chosen = chosen.filter((s) => restartsOf(s) && !s.timing);
  else if (!selection(o) && o.profile === 'default') chosen = chosen.filter((s) => !s.timing && !restartsOf(s) && (o.tier !== 'pull-request' || isDevice(s)));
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
  if (o.selftest && o.restarts) return `${SELFTEST_PART}-restarts`;
  if (o.selftest) return o.shard ? `${SELFTEST_PART}-${o.shard.n}` : SELFTEST_PART;
  if (o.cases) return 'device-cases';
  if (selection(o)) return 'targeted';
  if (o.timing) return 'timing';
  if (o.restarts) return 'restarts';
  if (o.shard) return `shard-${o.shard.n}`;
  if (o.profile !== 'default') return `device-${o.profile}`;
  return 'emulator';
}

/**
 * The jobs of CI (D7): `shards` (the job android-emulator's matrix), the part and the profiles of
 * android-devices, and the problems: a scenario that no job or two jobs would run.
 *
 * With the tier of a pull request (change test-tiers) the shards hold only the device scenarios:
 * `inProcess` counts the scenarios that no job of the emulator holds because the JVM run gives
 * their result, and `count` is the number of shards that the shards' scenarios need at
 * `config.shardS` seconds of scenarios each by their weights (`shardSeconds` in all; a scenario
 * without a weight counts as the mean of the known ones, as assignShards counts it), at least 1
 * and never more than `config.shards`. A device scenario that no job holds is a problem.
 */
export function plan(scenarios, config, { tier = 'main', weights = {} } = {}) {
  const pullRequest = tier === 'pull-request';
  const jobs = { shards: 0, timing: 0, restarts: 0, devices: 0, cases: 0 };
  const profiles = new Set();
  const problems = [];
  const inShards = [];
  let inProcess = 0;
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
    for (const o of [{ profile: 'default' }, { profile: 'default', timing: true }, { profile: 'default', restarts: true }, ...Object.keys(config.profiles).filter((p) => p !== 'default').map((p) => ({ profile: p }))]) {
      if (select([s], { ...o, tier }, config).chosen.length) runs.push(o.timing ? 'timing' : o.restarts ? 'restarts' : o.profile === 'default' ? 'shards' : `devices (${o.profile})`);
    }
    if (runs.length === 0 && pullRequest && !isDevice(s) && !s.timing) inProcess++;
    else if (runs.length !== 1) problems.push(`${s.id}: runs in ${runs.length ? runs.join(' and ') : 'no job'}`);
    else if (runs[0] === 'shards') {
      jobs.shards++;
      inShards.push(s.id);
    } else if (runs[0] === 'timing') jobs.timing++;
    else if (runs[0] === 'restarts') jobs.restarts++;
    else {
      jobs.devices++;
      profiles.add(profile);
    }
  }
  const known = inShards.map((id) => weights[id]).filter((w) => typeof w === 'number');
  const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : DEFAULT_MS;
  const shardSeconds = Math.ceil(inShards.reduce((sum, id) => sum + (typeof weights[id] === 'number' ? weights[id] : fallback), 0) / 1000);
  const count = pullRequest ? Math.min(config.shards, Math.max(1, Math.ceil(shardSeconds / config.shardS))) : config.shards;
  const devicesPart = `shard-${count + 1}`;
  const deviceProfiles = Object.keys(config.profiles).filter((p) => profiles.has(p));
  return { count, shards: Array.from({ length: count }, (_, i) => i + 1), devicesPart, deviceProfiles, jobs, inProcess, shardSeconds, problems };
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

/** The cases that the scenarios' steps name (`the case {text}`, step 199): their folders go to the device. */
export function casesOf(scenarios) {
  const cases = new Set();
  for (const s of scenarios) {
    for (const step of s.steps) {
      if (step.number !== CASE_STEP) continue;
      const m = /^`([^`]+)`$/.exec(step.args?.[0]?.text ?? '');
      if (m) cases.add(m[1]);
    }
  }
  return [...cases].sort();
}

/** Whether a self-test scenario is of the feature (`--feature`: the file's name or the capability), as the device selects. */
function inFeature(scenario, feature) {
  return !feature || path.basename(scenario.file, '.feature') === feature || scenario.capability === feature;
}

/**
 * The self-test's scenarios of a run: those of the feature; with `restarts` only those of the
 * restarts set (the part emulator-selftest-restarts); with a shard the part's among the others,
 * greedy by the weights as the scenarios' shards. The parts and the restarts' part hold every
 * scenario exactly once; a whole run (neither) holds them all.
 */
export function selftestSelection(scenarios, { feature, shard, restarts = false } = {}, weights = {}) {
  let chosen = scenarios.filter((s) => inFeature(s, feature) && (!restarts || restartsOf(s)));
  if (shard) {
    chosen = chosen.filter((s) => !restartsOf(s));
    const assigned = assignShards(
      chosen.map((s) => s.id),
      weights,
      shard.m,
    );
    chosen = chosen.filter((s) => assigned.get(s.id) === shard.n);
  }
  return chosen;
}

/**
 * The parts of the self-test on the emulator (the job android-emulator-selftest): as many as its
 * scenarios outside the restarts set need at `selftest.scenarioS` seconds each to give each part at
 * most `selftest.partS`; `restarts` counts the others (the part emulator-selftest-restarts).
 */
export function selftestPlan(scenarios, config) {
  const restarts = scenarios.filter(restartsOf).length;
  const seconds = (scenarios.length - restarts) * config.selftest.scenarioS;
  const count = Math.max(1, Math.ceil(seconds / config.selftest.partS));
  return { count, parts: Array.from({ length: count }, (_, i) => i + 1), seconds, restarts };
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

/** The `am instrument` command of one run with the driver's runner; `extra` are more `-e` arguments. */
export function instrumentCommand({ cls, deviceRoot = DEVICE_ROOT, suite, scenarioId, extra = {} }) {
  const args = { class: cls, 'sunshine.root': deviceRoot };
  if (suite) args['sunshine.suite'] = suite;
  if (scenarioId !== undefined) args['sunshine.scenario64'] = scenarioArg(scenarioId);
  Object.assign(args, extra);
  const e = Object.entries(args).flatMap(([k, v]) => ['-e', shQuote(k), shQuote(v)]);
  // The hidden-API exemption is the instrumented process's: the harness's own, never the app's agent in its own process.
  return ['am', 'instrument', '-w', '-r', '--no-hidden-api-checks', ...e, DRIVER.runner].join(' ');
}

/**
 * A wait of at most about 5 s until the activity manager holds no task of the app (affinity
 * `A=<uid>:com.sunshine.app`), as one shell command that fails when one is left. Round 11 (self-test
 * 205): `pm clear` removed the app's task while the platform's permission dialog of the scenario
 * before still lay in it; about 1 s later the platform's destroy timeout of that removal killed
 * the app's process that the next instrumentation had just started ("failed to attach").
 */
export const TASK_WAIT = `i=0; while [ $i -lt 25 ] && dumpsys activity activities | grep -q ' A=[0-9]*:${APP.replaceAll('.', '\\.')}[ }]'; do sleep 0.1; i=$((i+1)); done; [ $i -lt 25 ]`;

/**
 * The resets before each scenario (D6.3), one shell command: each reset that fails prints
 * `reset failed: <what>` and the others go on. The window: the profile's display, or the
 * `@window-…` tag's size at the profile's density (`wm size`); the rest as the profile starts;
 * last, before the log is cleared, the wait until no task of the app is left ([TASK_WAIT]).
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
    ["the app's task", TASK_WAIT],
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
    // The app was stopped at the limit, and the driver's own message names what followed from it.
    if (timedOut) return failedAt(entry.failedStep.index, `the scenario did not end within ${limitS} s of real time (D6.3): the app was stopped, then: ${entry.failedStep.message}`);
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

/** The tile sets of a case folder's `dem = [...]` (spec/cases/README.md); none when it cannot be read. */
export function demOf(folder) {
  const file = path.join(folder, 'case.toml');
  if (!existsSync(file)) return [];
  const m = /^dem\s*=\s*\[([^\]]*)\]/m.exec(readFileSync(file, 'utf8'));
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
}

/**
 * The repository's files that a run pushes, relative to the root: the compiled files and the top
 * of spec/testdata/; the self-test's files; the pinned tiles of the sets named; the folders of the
 * cases named (step 199) with the tiles of their `dem` sets; for --cases every case and tile.
 */
export function filesToPush(root, { mode, sets = [], cases = [] }) {
  const files = ['android/build/scenarios.json', 'android/build/selftest.json'];
  const testdata = path.join(root, 'spec/testdata');
  const top = existsSync(testdata) ? readdirSync(testdata).filter((n) => statSync(path.join(testdata, n)).isFile()) : [];
  files.push(...top.map((n) => `spec/testdata/${n}`));
  if (mode === 'selftest') files.push(...walk(path.join(root, SELFTEST_ASSETS), root));
  if (mode === 'cases') {
    files.push('android/build/case-scenarios.json');
    for (const dir of ['spec/cases', 'spec/extra-cases', 'spec/testdata/mapterhorn']) files.push(...walk(path.join(root, dir), root));
  } else {
    const all = new Set(sets);
    for (const name of cases) {
      for (const dir of ['spec/cases', 'spec/extra-cases']) {
        const folder = path.join(root, dir, name);
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || !existsSync(folder)) continue;
        files.push(...walk(folder, root));
        for (const set of demOf(folder)) all.add(set);
      }
    }
    files.push(...tilesOf(root, [...all].sort()));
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

/**
 * The device's network for the driver (change emulator-driver 5g, N1 and N2), as root, in airplane
 * mode so that no network connects before they hold: the platform counts a connected network as
 * validated without a probe (`captive_portal_mode` 0), private DNS is off, and every packet that
 * leaves the guest is rejected, except on loopback (adb does not use the guest's network: probe N-b
 * counted no packet from its port). So the platform's job
 * scheduler judges a network that reaches nothing, and no app of the image reaches a server
 * (QA-6). The rules are added only when the reject is missing, so a second run changes nothing.
 */
export function networkCommands() {
  // First in OUTPUT, before netd's own chains, which accept much of the traffic; loopback above the reject.
  const rules = ['iptables', 'ip6tables'].map(
    (tool) => `${tool} -C OUTPUT -j REJECT 2>/dev/null || { ${tool} -I OUTPUT 1 -j REJECT && ${tool} -I OUTPUT 1 -o lo -j ACCEPT; }`,
  );
  return ['settings put global captive_portal_mode 0', 'settings put global private_dns_mode off', ...rules];
}

/** The airplane mode command of the API level (`cmd connectivity` from API 30; before, the setting, its broadcast and both radios). */
export function airplaneCommand(api, on) {
  if (api >= 30) return `cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`;
  // The driver switches API 29's radios one by one (DriverDevice.mirror), and a radio it left off stays off after airplane mode.
  const radios = on ? 'disable' : 'enable';
  return `settings put global airplane_mode_on ${on ? 1 : 0} && am broadcast -a android.intent.action.AIRPLANE_MODE --ez state ${on} && svc wifi ${radios} && svc data ${radios}`;
}

/** Whether `dumpsys connectivity` names a network agent with VALIDATED. */
export function hasValidatedNetwork(dumpsys) {
  return dumpsys.split('\n').some((l) => /^\s*NetworkAgentInfo/.test(l) && /VALIDATED/.test(l));
}

/**
 * Restarts adbd as root. Right after a boot adbd can close the connection while it restarts
 * ("unable to connect for root: closed", API 37 on CI): then it waits for the device and tries
 * again, three times in all.
 */
export async function rootAdb(adb) {
  let last = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const root = await adb.run(['root'], { timeoutMs: 60_000 });
    await adb.run(['wait-for-device'], { timeoutMs: 60_000 });
    if (adb.dryRun || root.code === 0) return;
    last = `${root.out}${root.err}`.trim();
  }
  throw new DeviceError(`adb root failed three times: ${last}`);
}

/** Airplane mode, then the driver's network rules (networkCommands), which need adb as root. The device stays in airplane mode. */
async function isolateNetwork(adb, api) {
  await rootAdb(adb);
  await adb.shell(airplaneCommand(api, true));
  for (const c of networkCommands()) {
    const r = await adb.shell(c);
    if (!adb.dryRun && r.code !== 0) throw new DeviceError(`the network's setup failed: ${c}: ${(r.out + r.err).trim()}`);
  }
}

/**
 * Sets the driver's network up (isolateNetwork) and checks it: the default network validates
 * within 60 s (the first switch after a boot took more than 15 s on API 37), and a connection to a
 * literal address fails at once. Fails the run otherwise.
 */
async function prepareNetwork(adb, api, log) {
  await isolateNetwork(adb, api);
  await adb.shell(airplaneCommand(api, false));
  if (adb.dryRun) return;
  const started = Date.now();
  while (!hasValidatedNetwork((await adb.shell('dumpsys connectivity')).out)) {
    if (Date.now() - started > 60_000) throw new DeviceError('the device has no validated network 60 s after airplane mode ended (captive_portal_mode 0)');
    await new Promise((r) => setTimeout(r, 200));
  }
  const reach = await adb.shell('toybox nc -w 3 1.1.1.1 443 </dev/null && echo REACHED || echo REJECTED');
  if (reach.out.includes('REACHED')) throw new DeviceError('a connection from the device to 1.1.1.1:443 went through: the reject rule does not hold');
  log(`network: validated in ${Date.now() - started} ms without a probe, nothing leaves the device`);
}

/**
 * Installs the app's agent build and the driver. The driver is installed queryable (API 30 and
 * newer), since the platform hides other packages from an app that does not declare them.
 */
async function install(adb, root, api) {
  const apk = path.resolve(root, DRIVER.apk);
  const testApk = path.resolve(root, DRIVER.testApk);
  for (const file of [apk, testApk]) if (!adb.dryRun && !existsSync(file)) throw new DeviceError(`${file} is missing: node android/scripts/run.mjs build makes it`);
  await adb.run(['uninstall', DRIVER.testApp]);
  await adb.run(['uninstall', APP]);
  for (const file of [apk, testApk]) {
    const queryable = file === testApk && api >= 30 ? ['--force-queryable'] : [];
    const r = await adb.run(['install', '-r', '-t', ...queryable, file], { timeoutMs: 300_000 });
    if (!adb.dryRun && !`${r.out}${r.err}`.includes('Success')) throw new DeviceError(`adb install ${path.basename(file)} failed: ${(r.out + r.err).trim()}`);
  }
}

/** Pushes the driver's update APK (L10) beside the test data, where step 209 installs it from. */
async function pushUpdate(adb, root, deviceRoot) {
  const file = path.resolve(root, DRIVER.updateApk);
  if (!adb.dryRun && !existsSync(file)) throw new DeviceError(`${file} is missing: node android/scripts/run.mjs apks makes it`);
  const target = `${deviceRoot}/${DRIVER.updateOnDevice}`;
  const r = await adb.run(['push', file, target], { timeoutMs: 300_000 });
  if (!adb.dryRun && r.code !== 0) throw new DeviceError(`adb push ${path.basename(file)} failed: ${(r.out + r.err).trim()}`);
  await adb.shell(`chmod 644 ${shQuote(target)}`);
}

/**
 * After a scenario on the driver: when step 209 left the update (version 101) installed, installs
 * the agent build (100) again over it, so that the next scenario starts from the app under test.
 * The reset clears the data as before every scenario.
 */
async function restoreVersion(adb, root, log) {
  if (adb.dryRun) return;
  const listed = await adb.shell(`pm list packages --show-versioncode ${APP}`);
  const code = versionCodeOf(listed.out);
  if (code === null) throw new DeviceError(`the app is not installed after the scenario: ${(listed.out + listed.err).trim()}`);
  if (code === '100') return;
  const r = await adb.run(['install', '-r', '-d', '-t', path.resolve(root, DRIVER.apk)], { timeoutMs: 300_000 });
  if (!`${r.out}${r.err}`.includes('Success')) throw new DeviceError(`the reinstall of version 100 over version ${code} failed: ${(r.out + r.err).trim()}`);
  log(`  the app's version ${code} replaced by 100 again`);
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
/**
 * The isolation of a timing scenario (STEPS.md 6.16: the repetitions, warm-up and isolation are the
 * definitions'; design D6.3). After the reset the device's broadcasts are let settle
 * (`am wait-for-broadcast-idle`), then its processors are sampled over QUIET.sampleS until at most
 * QUIET.busyMax of them is busy, for at most QUIET.boundMs in all; it never fails. Round 8: the first
 * timing scenario after the install ran while system_server collected for 3.1 s, the package
 * installer started for the install's broadcasts and Play services suspended its threads for
 * 0.67 s, and four of the night overlay's five counted runs (0.86 ms of work) took 24 to 58 ms.
 */
export const QUIET = { boundMs: 15_000, busyMax: 0.25, sampleS: 1 };

/**
 * The wait before the first scenario of a part, whatever its kind: as QUIET, for at most 30 s.
 * A timing scenario that comes first waits once, as long as this. Round 13: the first scenario of
 * shard 2 (a horizon at 85° S, of 3216 tiles) started while the boot's broadcasts were still
 * delivered (BOOT_COMPLETED completed 9 s into it, after 37.7 s), with the processors 99 % busy
 * and Play services not answering (an ANR); its first step was not idle within 60 s.
 */
export const SETTLE = { ...QUIET, boundMs: 30_000 };

/** The share of the processors' time that was busy between two `cpu` lines of /proc/stat, or null. */
export function busyOf(text) {
  const lines = text.split('\n').filter((l) => /^cpu\s/.test(l));
  if (lines.length < 2) return null;
  const [a, b] = lines.slice(0, 2).map((l) => l.trim().split(/\s+/).slice(1).map(Number));
  // user nice system idle iowait irq softirq steal: idle and iowait are the idle ones.
  const total = (v) => v.slice(0, 8).reduce((n, x) => n + (Number.isFinite(x) ? x : 0), 0);
  const idle = (v) => (v[3] ?? 0) + (Number.isFinite(v[4]) ? v[4] : 0);
  const all = total(b) - total(a);
  if (!(all > 0)) return null;
  return Math.min(1, Math.max(0, 1 - (idle(b) - idle(a)) / all));
}

/** Waits until the device is quiet (QUIET); resolves { ms, busy, quiet } for the log. */
export async function quietDevice(adb, { bound = QUIET, now = Date.now } = {}) {
  const started = now();
  await adb.shell('am wait-for-broadcast-idle', { timeoutMs: bound.boundMs });
  let busy = null;
  let quiet = false;
  while (now() - started < bound.boundMs) {
    const r = await adb.shell(`head -n 1 /proc/stat; sleep ${bound.sampleS}; head -n 1 /proc/stat`, { timeoutMs: 30_000 });
    busy = busyOf(r.out);
    if (busy === null) break;
    if (busy <= bound.busyMax) {
      quiet = true;
      break;
    }
  }
  return { ms: now() - started, busy, quiet };
}

async function reset(adb, profile, scenario, warn) {
  const cleared = await adb.shell(`pm clear ${APP}`);
  if (!adb.dryRun && !cleared.out.includes('Success')) return `pm clear ${APP} failed: ${(cleared.out + cleared.err).trim()}`;
  const r = await adb.shell(resetCommands(profile, scenario));
  for (const line of r.out.split('\n')) if (line.startsWith('reset failed')) warn(`${scenario.id}: ${line.trim()}`);
  return null;
}

/** What `am instrument` prints when the platform's system process ended under it. */
const SYSTEM_CRASHED = 'INSTRUMENTATION_ABORTED: System has crashed';

/**
 * Pulls the artifacts of a failed scenario and adds the host's: the log and the instrumentation's
 * output, and after a restart of the device the events buffer since the boot (`bootEvents`), and after
 * the end of the platform's system process its watchdog's traces, which name the thread that hung.
 */
async function keepArtifacts(adb, root, { id, slugName, reportsOnDevice, entry, output, log, screenshot, bootEvents = null }) {
  const reports = path.join(root, 'android/reports');
  const dir = path.join(reports, 'artifacts', slugName);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.join(reports, 'artifacts'), { recursive: true });
  if (reportsOnDevice) await adb.run(['pull', `${reportsOnDevice}/artifacts/${slugName}`, path.join(reports, 'artifacts')], { timeoutMs: 120_000 });
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'instrumentation.txt'), output);
  writeFileSync(path.join(dir, 'logcat.txt'), log);
  if (bootEvents !== null) writeFileSync(path.join(dir, 'logcat-events.txt'), bootEvents);
  if (screenshot && !existsSync(path.join(dir, 'screenshot.png'))) writeFileSync(path.join(dir, 'screenshot.png'), screenshot);
  if (output.includes(SYSTEM_CRASHED)) {
    const traces = (await adb.shell('ls -t /data/anr', { timeoutMs: 10_000 })).out.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3);
    for (const t of traces) await adb.run(['pull', `/data/anr/${t}`, path.join(dir, `${t}.txt`)], { timeoutMs: 60_000 });
  }
  const kept = readdirSync(dir)
    .sort()
    .map((n) => `artifacts/${slugName}/${n}`);
  const named = (entry.artifacts ?? []).filter((a) => existsSync(path.join(reports, a)));
  const missing = (entry.artifacts ?? []).filter((a) => !existsSync(path.join(reports, a)));
  if (missing.length) appendFileSync(path.join(dir, 'instrumentation.txt'), `\n[emulator-run] not pulled from the device: ${missing.join(', ')}\n`);
  entry.artifacts = [...new Set([...named, ...kept])].sort();
  return id;
}

/** How long the driver has, after the real limit, to end by itself and set the device back, in s. */
const DRIVER_END_S = 30;

/**
 * Runs an instrumentation of the driver, at most [limitS] of real time. At the limit the app is
 * stopped, not the driver: the driver finds the app gone, fails its step and sets back what it
 * changed on the device (the free windows, the language, the sensors, ...), which the resets
 * before a scenario do not know. Then the driver is stopped too, so that nothing of it acts on the
 * device beside the next scenario. Resolves the command's result, `timedOut` once the limit
 * passed, with the screenshot of that moment.
 */
async function instrument(adb, command, limitS) {
  let limit = null;
  const timer = setTimeout(() => {
    limit = (async () => {
      const { bytes } = await adb.run(['exec-out', 'screencap', '-p'], { timeoutMs: 10_000 });
      await adb.shell(`am force-stop ${APP}`);
      return bytes;
    })();
  }, limitS * 1000);
  const r = await adb.shell(command, { timeoutMs: (limitS + DRIVER_END_S) * 1000 });
  clearTimeout(timer);
  if (limit === null) return { ...r, screenshot: null };
  const screenshot = await limit;
  await adb.shell(`am force-stop ${DRIVER.testApp}; am force-stop ${APP}`);
  return { ...r, timedOut: true, screenshot };
}

/**
 * Runs one instrumentation of one scenario; returns { entry, events, parsed, output, ms }. A failed
 * scenario keeps its artifacts; `keep(entry, events)` decides instead where it is given.
 */
async function runScenario(ctx, scenario, { suite, extra = {}, first = false, keep = (entry) => entry.result === 'failed' }) {
  const { adb, o, profile, limitS, logFile, root, warn } = ctx;
  const started = Date.now();
  const failedReset = await reset(adb, profile, scenario, warn);
  const resetMs = Date.now() - started;
  const command = instrumentCommand({ cls: SCENARIO_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, suite, scenarioId: scenario.id, extra });
  if (failedReset) {
    const entry = { capability: scenario.capability, name: scenario.name, result: 'failed', durationMs: 0, failedStep: { index: 1, text: scenario.steps[0].text, message: `the emulator could not reset the app before the scenario: ${failedReset}` } };
    return { entry, events: [], parsed: parseInstrumentation(''), output: '', ms: Date.now() - started };
  }
  let isolation = '';
  if ((scenario.timing || first) && !adb.dryRun) {
    const q = await quietDevice(adb, { bound: first ? SETTLE : QUIET });
    isolation = `[emulator-run] ${scenario.timing ? 'isolation' : 'first scenario of the part'}: ${q.quiet ? 'quiet' : 'not quiet'} after ${seconds(q.ms)} s (${q.busy === null ? 'no reading of /proc/stat' : `${Math.round(q.busy * 100)} % busy`})\n`;
  }
  // Stage 5 of change emulator-driver (L12): a phase that ends with a restart of the device sends
  // the status `phase` of kind `reboot`; the host restarts the device and starts the next phase
  // (`sunshine.resume`), which goes on from the driver's checkpoint. Only the last phase sends the entry.
  let r;
  let parsed;
  let output = '';
  const events = [];
  let instrumentMs = 0;
  let rebootMs = 0;
  let next = command;
  let screenshot = null;
  for (let phase = 1; ; phase++) {
    const instrumentStarted = Date.now();
    r = await instrument(adb, next, limitS);
    instrumentMs += Date.now() - instrumentStarted;
    if (adb.dryRun) return { entry: null, events: [], parsed: null, output: '', ms: 0 };
    screenshot = r.screenshot;
    const phaseOutput = r.out + (r.err ? `\n[stderr]\n${r.err}` : '');
    output += phase > 1 ? `\n[emulator-run] phase ${phase}\n${phaseOutput}` : phaseOutput;
    appendFileSync(logFile, `${phase === 1 ? `\n===== ${scenario.id}\n${isolation}` : `\n----- phase ${phase}\n`}$ adb shell ${next}\n${phaseOutput}${r.timedOut ? `\n[emulator-run] stopped after ${limitS} s\n` : ''}`);
    parsed = parseInstrumentation(`${r.out}\n${r.err}`);
    const phaseEvents = eventsOf(parsed);
    events.push(...phaseEvents);
    const reboot = restartOf(phaseEvents);
    if (r.timedOut || !reboot) break;
    if (phase >= MAX_PHASES) {
      appendFileSync(logFile, `[emulator-run] a phase ${phase + 1} is not started: at most ${MAX_PHASES} phases a scenario\n`);
      break;
    }
    const rebootStarted = Date.now();
    const boot = await restartDevice(adb, profile, reboot.power === 'lost');
    rebootMs += Date.now() - rebootStarted;
    appendFileSync(logFile, `[emulator-run] the device restarted before step ${reboot.next}: ${boot}\n`);
    next = instrumentCommand({ cls: SCENARIO_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, suite, scenarioId: scenario.id, extra: { ...extra, 'sunshine.resume': 'true' } });
  }
  if (parsed.failed && !events.length) throw new DeviceError(`the instrumentation did not start: INSTRUMENTATION_FAILED: ${parsed.failed}\n${r.out.trim()}`);
  const ms = Date.now() - started;
  const logcatStarted = Date.now();
  const before = await adb.run(['logcat', '-d', '-v', 'threadtime'], { timeoutMs: 60_000 });
  const logcatMs = Date.now() - logcatStarted;
  const entry = outcomeOf(scenario, parsed, { timedOut: r.timedOut, limitS, elapsedMs: ms, crash: crashOf(before.out) });
  if (keep(entry, events)) {
    if (!screenshot && !events.some((e) => e.event === 'entry')) screenshot = (await adb.run(['exec-out', 'screencap', '-p'], { timeoutMs: 30_000 })).bytes;
    const startedEvent = events.find((e) => e.event === 'started')?.value;
    // After a restart of the device the log holds the boot only (a restart empties it); its events
    // buffer (the activities' and the keyguard's transitions) names what came between the boot and
    // the resumed phase, such as step 60's red of design-stages-4-5.md 5n.1.
    const bootEvents = rebootMs ? (await adb.run(['logcat', '-d', '-b', 'events', '-v', 'threadtime'], { timeoutMs: 60_000 })).out : null;
    await keepArtifacts(adb, root, {
      id: scenario.id,
      slugName: startedEvent?.slug ?? slug(scenario),
      reportsOnDevice: startedEvent?.reports ?? `/sdcard/Android/data/${APP}/files/sunshine-reports`,
      entry,
      output,
      log: before.out,
      screenshot: screenshot?.length ? screenshot : null,
      bootEvents,
    });
  }
  // The overhead's phases (change `emulator-overhead`): the host's reset, the instrumentation's
  // whole command and the log's read, and the phases that the instrumentation measured itself.
  const phases = { reset: resetMs, instrument: instrumentMs, logcat: logcatMs, ...(rebootMs ? { reboot: rebootMs } : {}), ...(events.find((e) => e.event === 'phases')?.value ?? {}) };
  appendFileSync(logFile, `[emulator-run] phases (ms): ${JSON.stringify(phases)}\n`);
  return { entry, events, parsed, output, ms, phases };
}

/** At most this many phases of one scenario: no scenario restarts the device more than once. */
const MAX_PHASES = 3;

/** The restart of the device that a phase asked for (its status `phase` of kind `reboot`), or null. */
export function restartOf(events) {
  if (events.some((e) => e.event === 'entry')) return null;
  const phase = events.find((e) => e.event === 'phase' && !e.error)?.value;
  return phase?.kind === 'reboot' ? phase : null;
}

/**
 * The commands of a restart of the device (L12 with 5g): airplane mode first, so that the boot
 * reaches no network before the reject rule holds again, then the restart. Step 60's restart goes
 * through the platform's shutdown (`svc power reboot`, a shell command), which writes the package
 * manager's pending state, such as the component that WorkManager enabled for the boot, as a
 * user's restart does; step 219's loss of power is `adb reboot` (an adb command), which init makes
 * without that shutdown, so state not yet written is lost, as at a loss of power.
 */
export function rebootCommands(api, powerLost = false) {
  return [airplaneCommand(api, true), powerLost ? 'reboot' : 'svc power reboot'];
}

/**
 * Restarts the device for the next phase (L12): airplane mode, the restart ([rebootCommands]), the wait for the
 * device and `sys.boot_completed` (at most BOOT_S), then the network's rules as at the run's start
 * (isolateNetwork; a boot drops the reject rule). The app's process that
 * the platform starts for the boot is the next phase's arrival: no force stop, no reset, no
 * clearing of the log. The next phase starts at once, since the platform ends a process that waits
 * for the driver longer than 15 s; the driver itself ends airplane mode, waits for the network and for
 * SystemUI and dismisses the keyguard (`DriverDevice.resume`). Returns a line for the log.
 */
async function restartDevice(adb, profile, powerLost) {
  const started = Date.now();
  const [airplane, restart] = rebootCommands(profile.api, powerLost);
  await adb.shell(airplane);
  if (powerLost) {
    await adb.run([restart], { timeoutMs: 60_000 });
  } else {
    // The shutdown returns once the device goes; the wait for the device below must not find the old boot.
    await adb.shell(restart, { timeoutMs: 60_000 });
    while ((await adb.run(['get-state'], { timeoutMs: 10_000 })).out.trim() === 'device') {
      if (Date.now() - started > 60_000) throw new DeviceError('the device did not go down within 60 s of svc power reboot');
      await new Promise((res) => setTimeout(res, 500));
    }
  }
  await adb.run(['wait-for-device'], { timeoutMs: BOOT_S * 1000 });
  while ((await adb.shell('getprop sys.boot_completed')).out.trim() !== '1') {
    if (Date.now() - started > BOOT_S * 1000) throw new DeviceError(`the device did not complete its boot within ${BOOT_S} s of ${powerLost ? 'adb reboot' : 'svc power reboot'}`);
    await new Promise((res) => setTimeout(res, 500));
  }
  const booted = Date.now() - started;
  await isolateNetwork(adb, profile.api);
  return `boot completed ${seconds(booted)} s after ${powerLost ? 'adb reboot' : 'svc power reboot'}, the driver's next phase starts ${seconds(Date.now() - started)} s after it`;
}

/** How long a restart of the device may take until `sys.boot_completed`, in s (P6: 22 to 28 s on CI). */
const BOOT_S = 180;

/** The phases whose names begin with `prefix`: [name, total ms, results that carry it], the largest total first. */
export function totalPhases(results, prefix) {
  const t = {};
  const n = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r.phases ?? {})) {
      if (!k.startsWith(prefix) || typeof v !== 'number') continue;
      t[k] = (t[k] ?? 0) + v;
      n[k] = (n[k] ?? 0) + 1;
    }
  }
  return Object.keys(t)
    .map((k) => [k, t[k], n[k]])
    .sort((a, b) => b[1] - a[1]);
}

/** The mean of each phase over the results that carry phases, in ms, for the summary. */
export function meanPhases(results) {
  const sums = {};
  const counts = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r.phases ?? {})) {
      if (typeof v !== 'number') continue;
      sums[k] = (sums[k] ?? 0) + v;
      counts[k] = (counts[k] ?? 0) + 1;
    }
  }
  return Object.fromEntries(Object.keys(sums).map((k) => [k, Math.round(sums[k] / counts[k])]));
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

/** A result's scenario id, `<capability>: <name>`. */
const idOf = (r) => `${r.entry.capability}: ${r.entry.name}`;

/** Logs the run's summary. Returns the exit code: 1 when a scenario failed (or was not as expected). */
function summary(log, name, results, startedAt, byResult, shardsOf) {
  const failed = results.filter((r) => !r.judged.ok);
  const total = Date.now() - startedAt;
  const mean = results.length ? results.reduce((n, r) => n + r.ms, 0) / results.length : 0;
  const [good, bad] = byResult ? ['passed', 'failed'] : ['as expected', 'not as expected'];
  log(`\n${name}: ${results.length} scenarios, ${results.length - failed.length} ${good}, ${failed.length} ${bad}, in ${seconds(total)} s (mean ${seconds(mean)} s a scenario${shardsOf ? `; ${shardsOf(mean)}` : ''})`);
  for (const r of failed) log(`  ${r.judged.word} ${idOf(r)}\n    ${(r.judged.why ?? '').split('\n')[0]}`);
  return failed.length ? 1 : 0;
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
    if (cases.length) log(`note: ${cases.length} case scenarios of the selection run with their cases: --cases (the job android-timing)`);
  } else {
    log(`note: ${elsewhere.length} scenarios run on other profiles, ${cases.length} case scenarios with --cases`);
  }
  if (selection(o) && !chosen.length) throw new UsageError(`no scenario of the selection runs on the profile ${o.profile}`);
  const commit = compiled.commit;
  if (!o.dryRun && !COMMIT.test(commit ?? '')) throw new UsageError(`android/build/scenarios.json names no commit ("${commit}"): the report needs the commit that was tested`);
  log(`emulator: ${chosen.length} scenarios on the profile ${o.profile} into the part ${name}${o.shard ? ` (shard ${o.shard.n} of ${o.shard.m})` : ''}`);
  const sets = setsOf(chosen);
  return runEach(ctx, { name, commit, scenarios: chosen, suite: 'scenarios', files: filesToPush(root, { mode: 'scenarios', sets, cases: casesOf(chosen) }) });
}

/**
 * Runs the scenarios one by one into the part `name`. `judge(scenario, r)` names each result in the
 * log ({ ok, word, why }; by default the entry's result) and `keep` which keep their artifacts.
 */
async function runEach(ctx, { name, commit, scenarios, suite, files, onResult, judge = judgeEntry, keep }) {
  const { adb, o, root, config, log } = ctx;
  const profile = config.profiles[o.profile];
  await checkDevice(adb, o.profile, profile, log);
  await prepareNetwork(adb, profile.api, log);
  await install(adb, root, profile.api);
  await push(adb, root, files, o.deviceRoot ?? DEVICE_ROOT, log);
  await pushUpdate(adb, root, o.deviceRoot ?? DEVICE_ROOT);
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
    const r = await runScenario(run, scenario, { suite, first: i === 0, ...(keep ? { keep } : {}) });
    await restoreVersion(adb, root, log);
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
    const judged = judge(scenario, r);
    r.judged = judged;
    log(`[${i + 1}/${scenarios.length}] ${judged.word} ${scenario.id} (${seconds(r.ms)} s)${judged.ok || !judged.why ? '' : `\n    ${judged.why.split('\n')[0]}`}`);
  }
  if (adb.dryRun) {
    log(`[dry-run] ${scenarios.length} scenarios would run into android/reports/${name}.json; nothing was written`);
    return { code: 0, results };
  }
  const budgetS = suite === 'selftest' ? config.selftest.partS : 12 * 60;
  const code = summary(log, name, results, startedAt, judge === judgeEntry, (mean) => `${Math.ceil((mean / 1000) * scenarios.length)} s for this run; at ${budgetS} s of scenarios a job, ${Math.ceil(((mean / 1000) * scenarios.length) / budgetS)} job(s) for these`);
  const phases = meanPhases(results);
  const main = Object.entries(phases).filter(([k]) => !k.startsWith('step ') && !k.includes('.'));
  if (main.length) log(`mean phases a scenario (ms): ${main.map(([k, v]) => `${k} ${v}`).join(', ')}`);
  for (const group of ['finish', 'launch', 'rpc']) {
    const parts = Object.entries(phases).filter(([k]) => k.startsWith(`${group}.`));
    if (parts.length) log(`mean parts of ${group} (ms): ${parts.map(([k, v]) => `${k.slice(group.length + 1)} ${v}`).join(', ')}`);
  }
  const steps = totalPhases(results, 'step ').slice(0, 15);
  if (steps.length) log(`steps by total time (s, total / runs / mean ms): ${steps.map(([k, t, n]) => `${k}: ${Math.round(t / 1000)} / ${n} / ${Math.round(t / n)}`).join('; ')}`);
  log(`part: ${path.relative(root, part.file)}; log: ${path.relative(root, logFile)}`);
  return { code, results };
}

/** The log's word for a scenario: its entry's result. */
function judgeEntry(_scenario, r) {
  const ok = r.entry.result === 'passed';
  return { ok, word: ok ? 'passed' : 'FAILED', why: ok ? null : `step ${r.entry.failedStep.index} \`${r.entry.failedStep.text}\`: ${r.entry.failedStep.message}` };
}

// ---------------------------------------------------------------------------------------------
// The self-test on the emulator: its runs (whole, or a part) and the union of their records

/** The file of a run's record, in the logs' folder (CI uploads it with the part). */
export function recordFile(root, name) {
  return path.join(root, 'android/reports/emulator', `${name}.record.json`);
}

/** A scenario's self-test verdict from its run: null when it is as expected, else what differs. */
export function selftestVerdict(scenario, r, runId) {
  const sent = r.events.find((e) => e.event === 'selftest');
  if (!sent) return `no verdict from the device: ${r.entry.failedStep ? `step ${r.entry.failedStep.index} \`${r.entry.failedStep.text}\`: ${r.entry.failedStep.message.split('\n')[0]}` : 'it passed without one'}`;
  if (sent.error) return sent.error;
  if (sent.value.runId !== runId) return `the device ran the compile ${sent.value.runId}, the host ${runId}`;
  return sent.value.verdict ?? null;
}

/**
 * The self-test on the emulator (design D6.2, D7): the whole self-test, or with --shard n/m its part
 * n (the job android-emulator-selftest runs the parts in parallel). Each scenario is judged by its
 * verdict; then the checks after the suite run on the device over this run's scenarios; the
 * run's record is written for the union. A whole run then checks the union of its one record
 * (with --complete the completeness); a part leaves that to --selftest-union.
 */
async function selftestRun(o, ctx) {
  const { root, adb, log } = ctx;
  await compile(root, o, log);
  const compiled = readCompiled(root, 'selftest.json');
  const feature = o.feature;
  const weights = readWeights(path.join(root, 'android/harness/weights.json'));
  if (!selftestSelection(compiled.scenarios, { feature, restarts: o.restarts }).length) throw new UsageError(`no self-test scenario of the feature "${feature}"`);
  const selected = selftestSelection(compiled.scenarios, { feature, shard: o.shard, restarts: o.restarts }, weights);
  const name = partName(o);
  const commit = compiled.commit;
  if (!o.dryRun && !COMMIT.test(commit ?? '')) throw new UsageError(`android/build/selftest.json names no commit ("${commit}")`);
  log(`self-test on the emulator: ${selected.length} scenarios${o.shard ? `, part ${o.shard.n} of ${o.shard.m}` : ''} into the part ${name}`);
  // The record grows with each scenario, so that a run that ends early (a job's limit, a dead
  // emulator) still shows the union what it ran.
  const record = {
    format: 1,
    part: name,
    commit,
    runId: compiled.runId,
    vocabulary: compiled.vocabulary?.version ?? null,
    feature: feature ?? null,
    shard: o.shard ?? null,
    restarts: Boolean(o.restarts),
    scenarios: [],
    afterAll: { error: 'the run ended before the checks after the suite' },
  };
  if (!o.dryRun) rmSync(recordFile(root, name), { force: true });
  const ranOf = (r) => r.events.find((e) => e.event === 'selftest' && !e.error)?.value.ran ?? [];
  const verdicts = new Map();
  const judge = (scenario, r) => {
    const verdict = verdicts.get(scenario.id);
    return { ok: verdict === null, word: verdict === null ? 'as expected' : 'NOT AS EXPECTED', why: verdict };
  };
  const { results } = await runEach(ctx, {
    name,
    commit,
    scenarios: selected,
    suite: 'selftest',
    files: filesToPush(root, { mode: 'selftest', sets: setsOf(selected), cases: casesOf(selected) }),
    // The verdict is known before the artifacts are pulled: a scenario as expected keeps none.
    keep: (entry, events) => {
      const scenario = selected.find((s) => s.id === `${entry.capability}: ${entry.name}`);
      const verdict = scenario ? selftestVerdict(scenario, { entry, events }, compiled.runId) : 'unknown';
      return verdict !== null;
    },
    onResult: (scenario, r) => {
      verdicts.set(scenario.id, selftestVerdict(scenario, r, compiled.runId));
      record.scenarios.push({ id: scenario.id, verdict: verdicts.get(scenario.id), ran: ranOf(r) });
      writeJson(recordFile(root, name), record);
    },
    judge,
  });
  if (adb.dryRun) return 0;
  const ran = new Set(results.flatMap(ranOf));

  // The checks after the suite, on the device, over this run's part and scenarios.
  const reportsDir = path.join(root, 'android/build/emulator-selftest');
  rmSync(reportsDir, { recursive: true, force: true });
  mkdirSync(reportsDir, { recursive: true });
  writeJson(path.join(reportsDir, 'selftest.json'), partObject('selftest', commit, results.map((r) => r.entry)));
  writeFileSync(path.join(reportsDir, '.selftest.steps'), `${compiled.runId}\n${[...ran].sort((a, b) => a - b).join(' ')}\n`);
  writeFileSync(path.join(reportsDir, 'selftest.selected'), `${selected.map((s) => s.id).join('\n')}\n`);
  const deviceReports = `${o.deviceRoot ?? DEVICE_ROOT}/android/reports`;
  await adb.shell(`mkdir -p ${shQuote(deviceReports)}`);
  for (const f of ['selftest.json', '.selftest.steps', 'selftest.selected']) await adb.run(['push', path.join(reportsDir, f), `${deviceReports}/${f}`]);
  await adb.shell(`chmod -R 755 ${shQuote(deviceReports)}`);
  await adb.shell(`pm clear ${APP}`);
  const extra = { 'sunshine.afterAll': 'true', 'sunshine.selected': 'android/reports/selftest.selected' };
  if (feature) extra['sunshine.feature'] = feature;
  const command = instrumentCommand({ cls: SCENARIO_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, suite: 'selftest', extra });
  const r = await adb.shell(command, { timeoutMs: (o.limitS ?? ctx.config.scenarioLimitS) * 1000 });
  appendFileSync(path.join(root, 'android/reports/emulator', `${name}.log`), `\n===== after the suite\n$ adb shell ${command}\n${r.out}${r.err}`);
  const parsedAfter = parseInstrumentation(r.out);
  const after = eventsOf(parsedAfter).find((e) => e.event === 'afterAll');
  const afterAll =
    !after || after.error
      ? { error: after?.error ?? (r.timedOut ? `did not end within ${o.limitS ?? ctx.config.scenarioLimitS} s` : deathReason(parsedAfter, null)) }
      : { problems: after.value.problems ?? [], defined: after.value.defined ?? null };
  record.afterAll = afterAll;
  writeJson(recordFile(root, name), record);
  log(`record: ${path.relative(root, recordFile(root, name))}`);

  if (o.shard || o.restarts) {
    // A part (or the self-tests of the restarts set): its own scenarios and checks; the completeness needs every part (--selftest-union).
    const label = o.shard ? `part ${o.shard.n} of ${o.shard.m}` : 'the self-tests of steps 60 and 219';
    const problems = [
      ...record.scenarios.filter((x) => x.verdict).map((x) => `${x.id}: ${x.verdict}`),
      ...(afterAll.error ? [`the checks after the suite sent no result: ${afterAll.error}`] : afterAll.problems),
    ];
    if (problems.length) {
      log(`\nself-test on the emulator, ${label}: ${problems.length} problems`);
      for (const p of problems) log(`  ${p}`);
    } else {
      log(`\nself-test on the emulator, ${label}: ${selected.length} scenarios as expected, the checks after the suite found nothing`);
    }
    if (o.shard) log('the union of all parts (every scenario once, the completeness of every step): node android/scripts/emulator-run.mjs --selftest-union --complete');
    return problems.length ? 1 : 0;
  }
  return reportUnion(selftestUnion(compiled, [record], { complete: Boolean(o.complete) }), { log, summaryFile: o.summary });
}

/**
 * The union of the self-test's records on the emulator: one whole run, or the parts n of m of one
 * run with the part of the restarts set's self-test scenarios. Every self-test scenario (of the records' feature) ran in exactly one record and as
 * expected; every record's checks after the suite found nothing (the same problem from several
 * parts counts once); with `complete`, every Android step of the vocabulary has a definition (as
 * the device's registry names them) and ran in some part: on the emulator every step can run, the
 * emulator's included (SelfTest.afterAll's `--complete` with Device.Kind.EMULATOR, over the union).
 * A record's scenario that the self-test does not hold is a problem. Returns { problems, counts }.
 */
export function selftestUnion(compiled, records, { complete = false } = {}) {
  const problems = [];
  const steps = compiled.vocabulary?.steps ?? [];
  const counts = { parts: records.length, scenarios: compiled.scenarios.length, ran: 0, asExpected: 0, steps: steps.length, defined: null, stepsRan: null };
  if (!records.length) {
    problems.push('no run of the self-test on the emulator left a record (android/reports/emulator/emulator-selftest*.record.json): none of its scenarios ran');
    return { problems, counts };
  }
  for (const r of records) {
    if (r.commit !== compiled.commit) problems.push(`${r.part}: ran the commit ${r.commit}, the self-test here is the commit ${compiled.commit}`);
    if (r.vocabulary !== (compiled.vocabulary?.version ?? null)) problems.push(`${r.part}: ran the vocabulary ${r.vocabulary}, here it is ${compiled.vocabulary?.version}`);
  }
  const features = [...new Set(records.map((r) => r.feature ?? null))];
  if (features.length > 1) problems.push(`the records are of different features: ${features.map((f) => f ?? 'all').join(', ')}`);
  // The self-test's scenarios of the restarts set run in a part of their own (--selftest
  // --restarts), next to the parts n of m, or alone.
  const restartsParts = records.filter((r) => r.restarts);
  if (restartsParts.length > 1) problems.push(`${restartsParts.length} records of the restarts set's self-test: take the one of one run`);
  const parts = records.filter((r) => r.shard);
  const wholes = records.filter((r) => !r.shard && !r.restarts);
  if (wholes.length && wholes.length !== records.length) problems.push('the records mix a whole run with parts: take the parts of one run');
  else if (parts.length) {
    const ms = [...new Set(parts.map((r) => r.shard.m))];
    if (ms.length > 1) problems.push(`the parts are of different splits: of ${ms.join(' and of ')}`);
    const m = Math.max(...ms);
    for (let n = 1; n <= m; n++) {
      const found = parts.filter((r) => r.shard.n === n).length;
      if (found === 0) problems.push(`part ${n} of ${m} left no record: its scenarios did not run`);
      if (found > 1) problems.push(`part ${n} of ${m} left ${found} records`);
    }
  } else if (wholes.length > 1) problems.push(`${wholes.length} records of whole runs: take one whole run, or the parts of one run`);

  const expected = selftestSelection(compiled.scenarios, { feature: features[0] ?? undefined }).map((s) => s.id);
  const inSelftest = new Set(expected);
  const runs = new Map();
  for (const r of records) for (const x of r.scenarios ?? []) runs.set(x.id, [...(runs.get(x.id) ?? []), { part: r.part, ...x }]);
  counts.scenarios = expected.length;
  for (const id of expected) {
    const of = runs.get(id) ?? [];
    if (!of.length) problems.push(`${id}: ran in no part`);
    if (of.length > 1) problems.push(`${id}: ran ${of.length} times (${of.map((x) => x.part).join(', ')}): a scenario runs once (QA-3)`);
    if (of.length) counts.ran++;
    for (const x of of) {
      if (x.verdict) problems.push(`${id}: ${x.verdict}`);
      else counts.asExpected++;
    }
  }
  for (const id of runs.keys()) if (!inSelftest.has(id)) problems.push(`${id}: is no self-test scenario of this commit`);

  const seen = new Set();
  for (const r of records) {
    if (!r.afterAll || r.afterAll.error) {
      problems.push(`${r.part}: the checks after the suite sent no result: ${r.afterAll?.error ?? 'none was recorded'}`);
      continue;
    }
    for (const p of r.afterAll.problems ?? []) {
      if (seen.has(p)) continue;
      seen.add(p);
      problems.push(p);
    }
  }

  const ran = new Set(records.flatMap((r) => (r.scenarios ?? []).flatMap((x) => x.ran ?? [])));
  const lists = records.filter((r) => Array.isArray(r.afterAll?.defined)).map((r) => [...r.afterAll.defined].sort((a, b) => a - b).join(' '));
  if ([...new Set(lists)].length > 1) problems.push('the parts name different steps with a definition: they ran different test APKs');
  const defined = new Set(records.flatMap((r) => (Array.isArray(r.afterAll?.defined) ? r.afterAll.defined : [])));
  if (complete) {
    if (!lists.length) problems.push('no run sent the steps that have a definition (the checks after the suite did not end): the completeness cannot be checked');
    else {
      counts.defined = 0;
      counts.stepsRan = 0;
      for (const step of steps) {
        if (!defined.has(step.number)) {
          problems.push(`step ${step.number} \`${step.pattern}\` has no definition`);
          continue;
        }
        counts.defined++;
        if (!ran.has(step.number)) problems.push(`step ${step.number} \`${step.pattern}\` ran in no self-test scenario`);
        else counts.stepsRan++;
      }
    }
  }
  return { problems, counts, complete };
}

/** Prints the union's result, appends it to the summary file, and returns the exit code. */
export function reportUnion(union, { log, summaryFile } = {}) {
  const { problems, counts, complete } = union;
  const parts = counts.parts > 1 ? ` in ${counts.parts} parts` : '';
  const head = `self-test on the emulator${parts}: ${counts.asExpected} of ${counts.scenarios} scenarios as expected`;
  const steps = !complete
    ? 'the completeness of the steps was not checked (--complete)'
    : counts.defined === null
      ? `selftest --complete: not checked, ${counts.steps} Android steps`
      : `selftest --complete: ${counts.defined} of ${counts.steps} Android steps have a definition, ${counts.stepsRan} of ${counts.steps} ran on the emulator`;
  const verdict = problems.length ? `FAILED, ${problems.length} problems` : 'passed';
  log(`\n${head}; ${steps}: ${verdict}`);
  for (const p of problems) log(`  ${p}`);
  if (summaryFile) {
    const passed = '**Passed:** every scenario as expected, the checks after the suite found nothing.';
    const lines = [`## Android: self-test on the emulator`, '', `${head}.`, '', `${steps}.`, '', problems.length ? `**${problems.length} problems:**` : passed, ''];
    for (const p of problems) lines.push(`- ${p.replaceAll('\n', ' ')}`);
    appendFileSync(summaryFile, `${lines.join('\n')}\n`);
  }
  return problems.length ? 1 : 0;
}

/** The records that the parts left in android/reports/emulator/ (CI downloads them there). */
export function readRecords(root) {
  const dir = path.join(root, 'android/reports/emulator');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => /^emulator-selftest(-\d+|-restarts)?\.record\.json$/.test(n))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((n) => JSON.parse(readFileSync(path.join(dir, n), 'utf8')));
}

/** --selftest-union: the checks over the union of the parts' records, once, in one place. */
async function selftestUnionRun(o, ctx) {
  const { root, log } = ctx;
  await compile(root, o, log);
  const compiled = readCompiled(root, 'selftest.json');
  const records = readRecords(root);
  log(`self-test on the emulator: ${records.length} records (${records.map((r) => r.part).join(', ') || 'none'}) of ${compiled.scenarios.length} scenarios`);
  // The union's part: the parts' entries together, as one whole run writes it.
  const entries = [];
  for (const r of records) {
    const file = path.join(root, 'android/reports', `${r.part}.json`);
    if (existsSync(file)) entries.push(...(JSON.parse(readFileSync(file, 'utf8')).scenarios ?? []));
  }
  if (records.some((r) => r.shard)) {
    const ids = new Set();
    const unique = entries.filter((e) => {
      const id = `${e.capability}: ${e.name}`;
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    });
    writeJson(path.join(root, 'android/reports', `${SELFTEST_PART}.json`), partObject(SELFTEST_PART, compiled.commit, unique));
  }
  return reportUnion(selftestUnion(compiled, records, { complete: Boolean(o.complete) }), { log, summaryFile: o.summary });
}

/** The listing of the case scenarios of Android, for the device (it has no Node). */
function caseListing(root) {
  const r = spawnSync(process.execPath, [path.join(root, 'tools/spec/list.mjs'), '--platform', 'android', '--kind', 'case', '--root', root], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new DeviceError(`tools/spec/list.mjs failed (exit ${r.status}): ${r.stderr}`);
  return JSON.parse(r.stdout).map((s) => ({ capability: s.capability, name: s.name, case: s.case }));
}

/** The cases on the emulator (D6.1, D7: the job android-timing, after the timing scenarios). */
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
  await install(adb, root, profile.api);
  await push(adb, root, filesToPush(root, { mode: 'cases' }), o.deviceRoot ?? DEVICE_ROOT, log);
  await adb.shell(`pm clear ${APP} && logcat -c`);
  const extra = o.case ? { 'sunshine.case': o.case } : {};
  const command = instrumentCommand({ cls: CASES_CLASS, deviceRoot: o.deviceRoot ?? DEVICE_ROOT, extra });
  const limitS = o.limitS ?? config.casesLimitS;
  const started = Date.now();
  const r = await instrument(adb, command, limitS);
  if (adb.dryRun) {
    log(`[dry-run] the cases would run into android/reports/${name}.json; nothing was written`);
    return 0;
  }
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
  const p = plan(compiled.scenarios, config, { tier: o.tier, weights: readWeights(path.join(root, 'android/harness/weights.json')) });
  const selftest = readCompiled(root, 'selftest.json').scenarios;
  const st = selftestPlan(selftest, config);
  log(`count=${p.count}`);
  log(`shards=${JSON.stringify(p.shards)}`);
  log(`devices-part=${p.devicesPart}`);
  log(`device-profiles=${p.deviceProfiles.join(' ')}`);
  log(`selftest-count=${st.count}`);
  log(`selftest-parts=${JSON.stringify(st.parts)}`);
  if (o.tier === 'pull-request') {
    process.stderr.write(
      `plan: a pull request: ${p.jobs.shards} device scenarios in ${p.count} shards on default (about ${Math.ceil(p.shardSeconds / 60)} min of scenarios, at most ${config.shardS} s a shard), ${p.inProcess} scenarios that are no device scenarios with the JVM run alone (STEPS.md 4.8)\n`,
    );
  }
  process.stderr.write(
    `plan: ${p.jobs.shards} scenarios in ${p.count} shards on default (about ${Math.ceil(p.jobs.shards / p.count)} each), ${p.jobs.timing} timing scenarios, ${p.jobs.restarts} of the restarts set (part restarts), ${p.jobs.devices} on ${p.deviceProfiles.join(', ') || 'no other profile'} (part ${p.devicesPart}), ${p.jobs.cases} case scenarios with the cases\n` +
      `plan: the self-test's ${selftest.length - st.restarts} scenarios outside the restarts set at ${config.selftest.scenarioS} s each, about ${Math.ceil(st.seconds / 60)} min, in ${st.count} parts of at most ${config.selftest.partS} s (about ${Math.ceil((selftest.length - st.restarts) / st.count)} scenarios each), and its ${st.restarts} scenarios of the restarts set in the part emulator-selftest-restarts\n`,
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
    if (o.selftestUnion) return await selftestUnionRun(o, ctx);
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
