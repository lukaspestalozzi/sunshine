#!/usr/bin/env node
// Every command of the Android app (design D2): Gradle is only ever called through this script.
// Trust-critical (QA-8): it decides which tests and checks a command runs.
//
//   node android/scripts/run.mjs setup                  JDK 21 and the SDK checked, android-37.2
//                                                        installed when it is missing, the wrapper
//                                                        and every dependency fetched
//   node android/scripts/run.mjs style [--fix]           the boundary check, then ktlint
//   node android/scripts/run.mjs unit [--modules <m,…>]  every module's unit tests, then
//                                                        node --test android/scripts/ (`scripts`);
//                                                        --modules names some of them (CI's three
//                                                        jobs, design D7)
//   node android/scripts/run.mjs build                   the APKs, Android Lint, Licensee and the
//                                                        notices, then the APK's checks (apk.mjs)
//   node android/scripts/run.mjs apks                    the APKs and the APK's checks: the part of
//                                                        build that the emulator's jobs wait for
//                                                        (the delivered APK, the app's agent build
//                                                        and the driver);
//                                                        build and apks also write the driver's
//                                                        update APK (the agent build, version code
//                                                        101, app/build/outputs/apk/agent-update/)
//                                                        and check the agent build against the
//                                                        delivered APK (apk.mjs --delivered)
//   node android/scripts/run.mjs lint                    Android Lint, Licensee and the notices: the
//                                                        rest of build (CI runs the two in parallel)
//   node android/scripts/run.mjs cases [--case <name>] [--failed]
//   node android/scripts/run.mjs selftest [--complete] [--feature <name>] [--strict] [--side loopback]
//                                         [--seam loopback] [--touch view]
//   node android/scripts/run.mjs scenarios [--rule <ID>] [--name "<scenario>"] [--capability <c>]
//                                          [--failed] [--shard n/m] [--forks n] [--strict]
//                                          [--side loopback] [--seam loopback] [--touch view]
//                                          --strict (also selftest): a node that the harness reads
//                                          again after an action or a frame fails (S2-D2)
//                                          --side loopback (also selftest): the harness reads the
//                                          app through the agent's calls in one process (step 3a)
//                                          --seam loopback (with --side loopback): the app's clock,
//                                          HTTP, hook and storage reach the world by calls (3a.4)
//                                          --touch view (also selftest): the roots from the app's
//                                          views and touches as MotionEvents, as the agent (3a.5)
//   node android/scripts/run.mjs timing
//   node android/scripts/run.mjs app                     the emulator (KVM): install and start
//   node android/scripts/run.mjs emulator [--profile <p>] [--shard n/m] [--rule <ID>]
//                                         [--name "<scenario>"] [--timing]
//   node android/scripts/run.mjs licences                writes applib/src/main/assets/licences.json
//   node android/scripts/run.mjs locks                   writes every gradle.lockfile again
//
// It prints every command it runs. Gradle runs with `--offline` once `setup` has marked Gradle's
// cache complete for the current lock files; when an offline build misses something, the mark is
// removed and the build runs once more online. One Gradle build at a time in a worktree: a second
// command waits for the first (android/.gradle/run.lock).
//
// Exit codes: the command's own (0 passed); 1 a check failed or a suite does not exist yet;
// 2 a usage error.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ANDROID = path.resolve(HERE, '..');
export const ROOT = path.resolve(ANDROID, '..');

export const PLATFORM = 'platforms;android-37.2';
const PLATFORM_DIR = 'android-37.2';
const JDK = 21;

/** The suites of D2: the Gradle property's value, the entry class, and the package that adds it. */
export const SUITES = {
  cases: { className: 'Cases', pkg: '03' },
  selftest: { className: 'SelfTest', pkg: '02' },
  scenarios: { className: 'Scenarios', pkg: '02' },
  timing: { className: 'Timing', pkg: '02' },
};

/** The options of each command: a name, and whether it takes a value. */
const OPTIONS = {
  setup: {},
  style: { fix: false },
  unit: { modules: true },
  build: {},
  apks: {},
  lint: {},
  cases: { case: true, failed: false },
  selftest: { complete: false, feature: true, strict: false, side: true, seam: true, touch: true },
  scenarios: { rule: true, name: true, capability: true, failed: false, shard: true, forks: true, strict: false, side: true, seam: true, touch: true },
  timing: {},
  app: {},
  emulator: { profile: true, shard: true, rule: true, name: true, timing: false },
  licences: {},
  locks: {},
};

/**
 * What `unit` runs, by the names of `--modules`: each module's unit tests, and `scripts`, the tests
 * of android/scripts/ (node --test). applib's tests are two parts: `applib-ui` those of the package
 * sunshine.app.ui and its packages, `applib-other` all others; one part alone runs its task with the
 * Gradle property `sunshine.unitPart` (applib/build.gradle.kts). CI runs them in three jobs (design
 * D7); `unit` alone runs all.
 */
export const UNIT_MODULES = {
  core: { task: ':core:test', dir: 'core' },
  'applib-ui': { task: ':applib:testReleaseUnitTest', dir: 'applib', part: 'ui' },
  'applib-other': { task: ':applib:testReleaseUnitTest', dir: 'applib', part: 'other' },
  harness: { task: ':harness:testReleaseUnitTest', dir: 'harness' },
  app: { task: ':app:testReleaseUnitTest', dir: 'app' },
  scripts: null,
};
export const UNIT_TASKS = [...new Set(Object.values(UNIT_MODULES).flatMap((m) => (m === null ? [] : [m.task])))];
/** `build` is `apks` and `lint` in one Gradle run; CI runs them in two jobs (design D7). */
// The agent build of the app and the driver (change emulator-driver) are built beside them.
export const APK_TASKS = [':app:assembleRelease', ':app:assembleAgent', ':driver:assembleAgent'];
export const LINT_TASKS = [':app:lintRelease', ':app:checkLicences'];
export const BUILD_TASKS = [...APK_TASKS, ...LINT_TASKS];
/**
 * What `setup` runs online before it marks Gradle's cache complete: every locked dependency, and
 * aapt2, which the Android plugin fetches from Google's Maven only when a task needs it (a detached
 * configuration that resolveDependencies does not see). Without aapt2 the first offline build of
 * a fresh cache failed and ran again online (CI round 5: 22 to 33 s lost in every Gradle job). The
 * task that needs aapt2 runs without the build cache, which would else skip it and its download.
 */
export const SETUP_ARGS = ['--no-build-cache', 'help', 'resolveDependencies', ':applib:compileReleaseLibraryResources'];
// The tasks whose configurations the lock files hold, beside every module's resolveDependencies.
const LOCK_TASKS = ['resolveDependencies', ':app:assembleRelease', ':app:assembleAgent', ':driver:assembleAgent', ':app:lintRelease', ':app:licenseeAndroidRelease'];

export class UsageError extends Error {}

const USAGE = `usage: node android/scripts/run.mjs <command> [options]
commands:
  setup                                   check JDK ${JDK} and the SDK, fetch what the build needs
  style [--fix]                           the boundary check and ktlint (--fix formats)
  unit [--modules <m,…>]                  the unit tests of every module and of android/scripts/;
                                          --modules names some of core, applib-ui, applib-other,
                                          harness, app, scripts
  build                                   the APKs, Android Lint, Licensee and the APK's checks
  apks                                    the APKs and the APK's checks (CI: android-build)
  lint                                    Android Lint, Licensee and the notices (CI: android-lint)
  cases [--case <name>] [--failed]        the cases of spec/cases/ on the JVM
  selftest [--complete] [--feature <f>] [--strict] [--side loopback] [--seam loopback] [--touch view]
                                          the harness against its stub
  scenarios [--rule <ID>] [--name "<scenario>"] [--capability <c>] [--failed] [--shard n/m] [--forks n] [--strict] [--side loopback] [--seam loopback] [--touch view]
  timing                                  the timing scenarios on the JVM (not the report's)
  app                                     start the emulator, install the APK and start it (KVM)
  emulator [--profile <p>] [--shard n/m] [--rule <ID>] [--name "<scenario>"] [--timing]
  licences                                write applib/src/main/assets/licences.json
  locks                                   write every gradle.lockfile again`;

/** The command and its options from the arguments; throws a UsageError. */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command === undefined || command === '--help' || command === '-h') return { command: 'help', options: {} };
  if (!(command in OPTIONS)) throw new UsageError(`unknown command "${command}"`);
  const known = OPTIONS[command];
  const options = {};
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    const m = arg.match(/^--([a-z]+)(?:=(.*))?$/);
    if (!m || !(m[1] in known)) throw new UsageError(`${command} takes no option "${arg}"`);
    const [, name, inline] = m;
    if (name in options) throw new UsageError(`--${name} given twice`);
    if (known[name]) {
      const value = inline ?? rest[++i];
      if (value === undefined || value === '') throw new UsageError(`--${name} needs a value`);
      options[name] = value;
    } else {
      if (inline !== undefined) throw new UsageError(`--${name} takes no value`);
      options[name] = true;
    }
  }
  if (options.shard !== undefined) {
    const s = options.shard.match(/^(\d+)\/(\d+)$/);
    if (!s || Number(s[1]) < 1 || Number(s[1]) > Number(s[2])) throw new UsageError(`--shard is n/m with 1 <= n <= m, found "${options.shard}"`);
  }
  if (options.forks !== undefined && !/^[1-9]\d*$/.test(options.forks)) throw new UsageError(`--forks is a whole number of 1 or more, found "${options.forks}"`);
  if (options.modules !== undefined) unitModules(options.modules);
  return { command, options };
}

/** The names of `unit --modules a,b` in the order of UNIT_MODULES, every name without it; throws a UsageError. */
export function unitModules(value) {
  const known = Object.keys(UNIT_MODULES);
  if (value === undefined) return known;
  const names = value.split(',');
  for (const name of names) {
    if (!known.includes(name)) throw new UsageError(`--modules names some of ${known.join(', ')}, separated by commas; found "${name}"`);
  }
  if (new Set(names).size !== names.length) throw new UsageError(`--modules names a module twice: "${value}"`);
  return known.filter((name) => names.includes(name));
}

/**
 * The Gradle arguments of `unit` for the names of unitModules: each task once, in the order of
 * UNIT_MODULES, and `-Psunshine.unitPart` when one of applib's two parts is named without the other.
 */
export function unitGradleArgs(names) {
  const selected = names.map((name) => UNIT_MODULES[name]).filter((m) => m !== null);
  const tasks = [...new Set(selected.map((m) => m.task))];
  const parts = selected.filter((m) => m.part !== undefined).map((m) => m.part);
  return parts.length === 1 ? [...tasks, `-Psunshine.unitPart=${parts[0]}`] : tasks;
}

/** The Gradle arguments of a suite: the task and every selection as a `sunshine.*` property. */
export function suiteGradleArgs(suite, options) {
  const args = [':app:testReleaseUnitTest', `-Psunshine.suite=${suite}`];
  for (const [name, value] of Object.entries(options)) args.push(`-Psunshine.${name}=${value === true ? 'true' : value}`);
  return args;
}

/** The file of a suite's entry class, which packages 02 and 03 add. */
export function suiteFile(android, suite) {
  return path.join(android, 'app/src/test/kotlin/sunshine/jvm/suites', `${SUITES[suite].className}.kt`);
}

// --- Gradle's cache and --offline ------------------------------------------------------------------

/** The files whose content decides what Gradle's cache must hold. */
export function pinFiles(android) {
  const files = [path.join(android, 'gradle/libs.versions.toml'), path.join(android, 'gradle/wrapper/gradle-wrapper.properties')];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      if (name === 'build' || name === '.gradle' || name === '.kotlin' || name === 'node_modules' || name === 'src') continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.lockfile')) files.push(full);
    }
  };
  walk(android);
  return files;
}

/** A hash of the pins: the mark of a complete cache holds for these pins only. */
export function cacheKey(android) {
  const hash = createHash('sha256');
  for (const file of pinFiles(android)) {
    hash.update(path.relative(android, file));
    hash.update('\0');
    hash.update(existsSync(file) ? readFileSync(file) : '');
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 32);
}

export function gradleUserHome(env = process.env) {
  return env.GRADLE_USER_HOME || path.join(homedir(), '.gradle');
}

/** The mark that says Gradle's cache holds everything for the pins of `key`. */
export function markFile(key, env = process.env) {
  return path.join(gradleUserHome(env), 'sunshine-android-offline', key);
}

export function isMarked(android, env = process.env) {
  return existsSync(markFile(cacheKey(android), env));
}

export function setMark(android, env = process.env) {
  const file = markFile(cacheKey(android), env);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `Gradle's cache holds every dependency of these pins (${new Date().toISOString()}).\n`);
}

export function clearMark(android, env = process.env) {
  rmSync(markFile(cacheKey(android), env), { force: true });
}

/** Whether Gradle's output says that offline mode missed a dependency. */
export function missedOffline(output) {
  return /No cached version (?:of .+ )?available for offline mode|offline mode.*(?:not|no) cached|Could not (?:resolve|download) .*\(offline\)/i.test(output);
}

// --- One Gradle build at a time in a worktree -----------------------------------------------------

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/**
 * Takes the worktree's lock (android/.gradle/run.lock), waiting while another live command
 * holds it; a lock whose process has ended is taken over. Returns the function that releases it.
 */
export async function acquireLock(android, { label = 'run.mjs', waitMs = 60 * 60 * 1000, pollMs = 2000, log = console.error } = {}) {
  const dir = path.join(android, '.gradle');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'run.lock');
  const started = Date.now();
  let told = false;
  for (;;) {
    if (publishLock(file, `${process.pid} ${label}\n`)) {
      return () => {
        try {
          if (readFileSync(file, 'utf8').startsWith(`${process.pid} `)) rmSync(file, { force: true });
        } catch {
          // already gone
        }
      };
    }
    let holder = '';
    try {
      holder = readFileSync(file, 'utf8').trim();
    } catch {
      continue; // released meanwhile
    }
    const pid = Number(holder.split(' ')[0]);
    if ((!Number.isInteger(pid) || pid <= 0 || !alive(pid)) && reclaimLock(file, holder)) continue;
    if (Date.now() - started > waitMs) throw new Error(`another command holds android/.gradle/run.lock (${holder}) since more than ${Math.round(waitMs / 60000)} min`);
    if (!told) {
      log(`waiting for another Gradle command of this worktree to end (${holder})`);
      told = true;
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

/**
 * Creates the lock whole, or returns false where there is one: the line is written to a file of
 * this process, which becomes the lock by a hard link, made only where no lock is (atomic). So no
 * command reads a lock before its holder is in it.
 */
function publishLock(file, line) {
  const own = `${file}.${process.pid}`;
  writeFileSync(own, line);
  try {
    linkSync(own, file);
    return true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    return false;
  } finally {
    rmSync(own, { force: true });
  }
}

/**
 * Removes the lock of an ended process, under a guard (a directory, made atomically), and only
 * where the lock still holds that [holder]: a lock that another command took meanwhile is never
 * removed. False where another command holds the guard; a guard older than 10 s is one that a
 * command left when it ended inside it, and is removed.
 */
function reclaimLock(file, holder) {
  const guard = `${file}.reclaim`;
  try {
    mkdirSync(guard);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    try {
      if (Date.now() - statSync(guard).mtimeMs > 10_000) rmSync(guard, { recursive: true, force: true });
    } catch {
      // removed meanwhile
    }
    return false;
  }
  try {
    let now = null;
    try {
      now = readFileSync(file, 'utf8').trim();
    } catch {
      // released meanwhile
    }
    if (now === holder) rmSync(file, { force: true });
    return true;
  } finally {
    rmSync(guard, { recursive: true, force: true });
  }
}

// --- Running things ---------------------------------------------------------------------------------

export function sdkDir(env = process.env) {
  return env.ANDROID_HOME || env.ANDROID_SDK_ROOT || '/opt/android-sdk';
}

/**
 * The environment of Gradle and the other tools. Without a UTF-8 locale the JVM cannot name files
 * whose names hold `°`, `ü` or `×` (the test reports of cases and scenarios), so a run without one
 * gets C.UTF-8.
 */
export function childEnv(env = process.env) {
  const utf8 = /utf-?8/i.test(env.LC_ALL || env.LC_CTYPE || env.LANG || '');
  return { ...env, ANDROID_HOME: sdkDir(env), ...(utf8 ? {} : { LC_ALL: 'C.UTF-8' }) };
}

function show(cmd, args, cwd) {
  const quoted = [cmd === process.execPath ? 'node' : cmd, ...args].map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replaceAll("'", "'\\''")}'`)).join(' ');
  console.log(`\n$ ${cwd && cwd !== ROOT ? `(cd ${path.relative(ROOT, cwd) || '.'} && ${quoted})` : quoted}`);
}

/** Runs a command with its output on ours; resolves to { code, tail } (the output's last 64 KB). */
function exec(cmd, args, { cwd = ROOT, env = childEnv() } = {}) {
  show(cmd, args, cwd);
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, stdio: ['inherit', 'pipe', 'pipe'] });
    let tail = '';
    const keep = (chunk) => {
      tail = (tail + chunk.toString()).slice(-65536);
    };
    child.stdout.on('data', (c) => {
      process.stdout.write(c);
      keep(c);
    });
    child.stderr.on('data', (c) => {
      process.stderr.write(c);
      keep(c);
    });
    const forward = (signal) => child.kill(signal);
    process.on('SIGINT', forward);
    process.on('SIGTERM', forward);
    child.on('error', (e) => {
      tail += `\n${e.message}`;
      console.error(`${cmd}: ${e.message}`);
    });
    child.on('close', (code, signal) => {
      process.off('SIGINT', forward);
      process.off('SIGTERM', forward);
      resolve({ code: code ?? (signal ? 1 : 0), tail });
    });
  });
}

/** Runs Gradle in android/ with --offline when the cache is marked complete. */
async function gradle(args) {
  const offline = isMarked(ANDROID);
  const first = await exec('./gradlew', offline ? ['--offline', ...args] : args, { cwd: ANDROID });
  if (first.code === 0 || !offline || !missedOffline(first.tail)) return first.code;
  clearMark(ANDROID);
  console.error("\nGradle's cache misses a dependency of this build: the mark of a complete cache is removed, the build runs once more online.");
  const second = await exec('./gradlew', args, { cwd: ANDROID });
  if (second.code === 0) setMark(ANDROID);
  return second.code;
}

/** The major version of a `java -version` text. */
export function javaMajor(text) {
  const m = text.match(/version "(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return m[1] === '1' ? Number(m[2]) : Number(m[1]);
}

/** sdkmanager's proxy flags for an HTTPS_PROXY address, or none. */
export function proxyArgs(proxy) {
  if (!proxy) return [];
  let url;
  try {
    url = new URL(proxy.includes('://') ? proxy : `http://${proxy}`);
  } catch {
    return [];
  }
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  return ['--proxy=http', `--proxy_host=${url.hostname}`, `--proxy_port=${port}`];
}

/** The sdkmanager of the SDK's command-line tools, or null. */
export function sdkmanagerOf(sdk) {
  const tools = path.join(sdk, 'cmdline-tools');
  if (!existsSync(tools)) return null;
  const versions = readdirSync(tools).sort((a, b) => (a === 'latest' ? -1 : b === 'latest' ? 1 : b.localeCompare(a, 'en', { numeric: true })));
  for (const v of versions) {
    const file = path.join(tools, v, 'bin', 'sdkmanager');
    if (existsSync(file)) return file;
  }
  return null;
}

async function setup() {
  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  const version = spawnSync(java, ['-version'], { encoding: 'utf8' });
  const major = version.error ? null : javaMajor(`${version.stderr}${version.stdout}`);
  if (major !== JDK) {
    console.error(`setup: JDK ${JDK} is needed (JAVA_HOME or java on the PATH); found ${major === null ? 'none' : `JDK ${major}`}.`);
    return 1;
  }
  console.log(`JDK ${major}: ${java}`);
  const sdk = sdkDir();
  if (!existsSync(path.join(sdk, 'platforms'))) {
    console.error(`setup: no Android SDK at ${sdk} (set ANDROID_HOME); android/README.md says how to install one.`);
    return 1;
  }
  console.log(`Android SDK: ${sdk}`);
  if (existsSync(path.join(sdk, 'platforms', PLATFORM_DIR))) {
    console.log(`${PLATFORM} is installed.`);
  } else {
    const sdkmanager = sdkmanagerOf(sdk);
    if (sdkmanager === null) {
      console.error(`setup: ${PLATFORM} is missing and the SDK has no command-line tools (cmdline-tools/*/bin/sdkmanager) to install it.`);
      return 1;
    }
    const args = [...proxyArgs(process.env.HTTPS_PROXY || process.env.https_proxy), '--install', PLATFORM];
    show(sdkmanager, args);
    const install = spawnSync(sdkmanager, args, { input: 'y\n'.repeat(20), stdio: ['pipe', 'inherit', 'inherit'], env: childEnv() });
    if (install.status !== 0 || !existsSync(path.join(sdk, 'platforms', PLATFORM_DIR))) {
      console.error(`setup: sdkmanager could not install ${PLATFORM}.`);
      return 1;
    }
  }
  // The wrapper's Gradle, the plugins, every locked dependency and aapt2, online.
  const code = await exec('./gradlew', SETUP_ARGS, { cwd: ANDROID });
  if (code.code !== 0) return code.code;
  setMark(ANDROID);
  console.log(`\nGradle's cache holds every locked dependency: later commands run Gradle with --offline (${markFile(cacheKey(ANDROID))}).`);
  return 0;
}

/** Sums the JUnit results that the unit tests of the modules wrote: { modules: [{ module, tests, failed, skipped }] }. */
export function unitResults(android, names = ['core', 'applib', 'harness', 'app']) {
  const modules = [];
  for (const module of names) {
    const dir = path.join(android, module, 'build', 'test-results');
    if (!existsSync(dir)) continue;
    const sum = { module, tests: 0, failed: 0, skipped: 0 };
    for (const task of readdirSync(dir)) {
      const taskDir = path.join(dir, task);
      if (!statSync(taskDir).isDirectory()) continue;
      for (const name of readdirSync(taskDir)) {
        if (!name.endsWith('.xml')) continue;
        const head = readFileSync(path.join(taskDir, name), 'utf8').match(/<testsuite\b[^>]*>/);
        if (!head) continue;
        const attr = (a) => Number(head[0].match(new RegExp(`\\b${a}="(\\d+)"`))?.[1] ?? 0);
        sum.tests += attr('tests');
        sum.failed += attr('failures') + attr('errors');
        sum.skipped += attr('skipped');
      }
    }
    modules.push(sum);
  }
  return { modules };
}

async function unit(options) {
  const names = unitModules(options.modules);
  const args = unitGradleArgs(names);
  let gradleCode = 0;
  if (args.length > 0) {
    gradleCode = await gradle(['--continue', ...args]);
    const dirs = [...new Set(names.filter((name) => UNIT_MODULES[name] !== null).map((name) => UNIT_MODULES[name].dir))];
    const { modules } = unitResults(ANDROID, dirs);
    if (modules.length > 0) {
      const total = modules.reduce((a, m) => ({ tests: a.tests + m.tests, failed: a.failed + m.failed, skipped: a.skipped + m.skipped }), { tests: 0, failed: 0, skipped: 0 });
      console.log(
        `\nunit tests: ${total.tests} (${modules.map((m) => `${m.module} ${m.tests}`).join(', ')}), ${total.tests - total.failed - total.skipped} passed, ${total.failed} failed, ${total.skipped} skipped`,
      );
    }
  }
  const nodeCode = names.includes('scripts') ? (await exec(process.execPath, ['--test', 'android/scripts/'])).code : 0;
  return gradleCode || nodeCode;
}

async function style(options) {
  const boundaries = (await exec(process.execPath, ['android/scripts/check-boundaries.mjs'])).code;
  const ktlint = await gradle([options.fix ? 'ktlintFormat' : 'ktlintCheck']);
  return boundaries || ktlint;
}

/** The emulator driver's update APK (change emulator-driver, L10): the agent build with the version code 101. */
export const UPDATE_VERSION_CODE = '101';
export const UPDATE_APK = 'app/build/outputs/apk/agent-update/app-agent-update.apk';

/**
 * The APKs, then the APK's checks. With the agent build, the update APK is built first with
 * -Psunshine.versionCode=101 and copied aside, so that app-agent.apk is version 100 when the build
 * ends.
 */
async function build(tasks = BUILD_TASKS) {
  const agent = path.join(ANDROID, 'app/build/outputs/apk/agent/app-agent.apk');
  const update = path.join(ANDROID, UPDATE_APK);
  const withUpdate = tasks.includes(':app:assembleAgent');
  if (withUpdate) {
    const code = await gradle([':app:assembleAgent', `-Psunshine.versionCode=${UPDATE_VERSION_CODE}`]);
    if (code !== 0) return code;
    mkdirSync(path.dirname(update), { recursive: true });
    copyFileSync(agent, update);
    console.log(`the update APK: ${path.relative(ROOT, update)}`);
  }
  const code = await gradle(tasks);
  if (code !== 0) return code;
  const checked = (await exec(process.execPath, ['android/scripts/apk.mjs'])).code;
  if (!withUpdate || checked !== 0) return checked;
  // The agent build, which the scenarios on the emulator test, differs from the delivered APK only by the agent (4.8).
  const delivered = path.join(ANDROID, 'app/build/outputs/apk/release/app-release.apk');
  const compared = (await exec(process.execPath, ['android/scripts/apk.mjs', '--apk', agent, '--agent', '--delivered', delivered])).code;
  if (compared !== 0) return compared;
  return (await exec(process.execPath, ['android/scripts/apk.mjs', '--apk', update, '--agent', '--version-code', UPDATE_VERSION_CODE])).code;
}

async function suite(name, options) {
  if (!existsSync(suiteFile(ANDROID, name))) {
    console.error(`suite ${name} comes with package ${SUITES[name].pkg}`);
    return 1;
  }
  const features = path.join(HERE, 'features.mjs');
  if (!existsSync(features)) {
    console.error(`suite ${name}: android/scripts/features.mjs, which compiles the scenarios, comes with package 02`);
    return 1;
  }
  const compiled = (await exec(process.execPath, ['android/scripts/features.mjs'])).code;
  if (compiled !== 0) return compiled;
  return gradle(suiteGradleArgs(name, options));
}

/** The commands that need the emulator (D6.3): package 33 writes emulator.sh and emulator-run.mjs. */
async function emulator(command, options) {
  const sh = path.join(HERE, 'emulator.sh');
  const runner = path.join(HERE, 'emulator-run.mjs');
  if (!existsSync(sh) || !existsSync(runner)) {
    console.error(`command ${command} comes with package 33`);
    return 1;
  }
  if (!existsSync('/dev/kvm')) {
    console.error(`command ${command} needs the emulator, and this machine has no KVM (/dev/kvm): the emulator run is CI's (job android-emulator).`);
    return 1;
  }
  if (command === 'emulator') {
    const args = Object.entries(options).flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, v]));
    return (await exec(process.execPath, [runner, ...args])).code;
  }
  // app: the profile default, started when none runs (emulator.sh <profile> returns once it has
  // booted), then the APK installed and started.
  const apk = path.join(ANDROID, 'app/build/outputs/apk/release/app-release.apk');
  if (!existsSync(apk)) {
    const code = await gradle([':app:assembleRelease']);
    if (code !== 0) return code;
  }
  const started = (await exec('bash', [sh, 'default'])).code;
  if (started !== 0) return started;
  const adb = path.join(sdkDir(), 'platform-tools', 'adb');
  const installed = (await exec(adb, ['install', '-r', apk])).code;
  if (installed !== 0) return installed;
  return (await exec(adb, ['shell', 'am', 'start', '-n', 'com.sunshine.app/sunshine.app.ui.MainActivity'])).code;
}

async function runCommand(command, options) {
  switch (command) {
    case 'setup':
      return setup();
    case 'style':
      return style(options);
    case 'unit':
      return unit(options);
    case 'build':
      return build();
    case 'apks':
      return build(APK_TASKS);
    case 'lint':
      return gradle(LINT_TASKS);
    case 'cases':
    case 'selftest':
    case 'scenarios':
    case 'timing':
      return suite(command, options);
    case 'app':
    case 'emulator':
      return emulator(command, options);
    case 'licences':
      return gradle([':app:writeLicences']);
    case 'locks':
      return gradle(['--write-locks', ...LOCK_TASKS]);
    default:
      throw new UsageError(`unknown command "${command}"`);
  }
}

export async function main(argv) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(`run.mjs: ${e.message}\n${USAGE}`);
    return 2;
  }
  if (parsed.command === 'help') {
    console.log(USAGE);
    return 0;
  }
  const started = Date.now();
  const release = await acquireLock(ANDROID, { label: `run.mjs ${argv.join(' ')}` });
  try {
    const code = await runCommand(parsed.command, parsed.options);
    console.log(`\nrun.mjs ${parsed.command}: ${code === 0 ? 'passed' : `failed (exit ${code})`} in ${Math.round((Date.now() - started) / 1000)} s`);
    return code;
  } finally {
    release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.error(`run.mjs: ${e.stack ?? e}`);
      process.exitCode = 1;
    },
  );
}
