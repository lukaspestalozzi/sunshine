#!/usr/bin/env node
// The one entry to every command of the iPhone app (design D2, DX-1), on Linux and on macOS.
// Trust-critical (QA-8): CI and scripts/verify-local.sh run the app's checks through it.
//
//   node ios/scripts/run.mjs <command> [options]
//
//   setup                         the toolchain is the pinned one (on Linux it is installed when it
//                                 is not), SQLite's header and the vendored sources are there; on
//                                 macOS also Xcode, XcodeGen and the generated project
//   style [--fix]                 the boundary check, swift format, the notices, the vendored
//                                 sources; --fix formats first and writes the notices
//   build [--release]             the portable package with its tests; --release: the test program
//   unit [--module a,b] [--filter t]
//                                 the unit tests: all, those of the modules named (SunshineCore,
//                                 CWebP, ...), those whose name matches the regular expression t
//   cases [--case id]             the case runner; without --case also the report check of the cases
//   selftest [--complete]         the self-test of the scenario harness on the model device
//   scenarios [--rule r | --name n | --capability c | --failed part] [--shard i/n]
//                                 the scenarios on the model device
//   timing                        the timing scenarios on the model device: a reading, no verdict
//   app                           macOS: both apps and Hands, the delivered app checked and zipped
//   sim <what>                    macOS: cases, selftest, journeys, devices (the journeys of the
//                                 other windows), scenarios (chosen ones), timing, gallery or start
//                                 (the delivered app alone, offline) on the simulator; the same
//                                 selectors, --runtime 27; with --gallery journeys and devices make
//                                 their part of the gallery as well
//   run                           macOS: builds the delivered app and opens it in a simulator
//   verify                        every iOS step of scripts/verify-local.sh that this machine can run
//
// cases, selftest, scenarios, timing and sim also take the test program's own options --seed <n>,
// --allow-missing, --fresh-process, --list and --list-missing, and hand them on.
//
// Each command prints what it runs. The compiler's and the unit tests' whole output goes to
// ios/build/logs/; what matters of it is printed.
//
// Environment: SUNSHINE_JOBS, the number of parallel compile jobs (default 2, because several
// builds share the generation's machine); SUNSHINE_XCODE, another Xcode version than
// ios/.xcode-version (CI's job ios27); XDG_CACHE_HOME, the folder that installed tools go under
// (default ~/.cache).
//
// Exit codes: 0 fine; 1 a check or a test failed; 2 the command could not run; 3 it needs macOS.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_ROOT, run, UsageError } from '../../tools/spec/lib/cli.mjs';

export const EXIT = { fine: 0, failed: 1, cannotRun: 2, needsMacOS: 3 };

const ROOT = DEFAULT_ROOT;
const IOS = path.join(ROOT, 'ios');
const LOGS = path.join(IOS, 'build', 'logs');

// --- the command line ------------------------------------------------------------------------

const PASSED_ON = { values: ['seed'], flags: ['allow-missing', 'fresh-process', 'list', 'list-missing'] };
const SELECTORS = ['rule', 'name', 'capability', 'failed', 'shard'];
const SIM = ['cases', 'selftest', 'journeys', 'devices', 'scenarios', 'timing', 'gallery', 'start'];

/** What each command takes. `macOS`: it needs Xcode. */
export const COMMANDS = {
  setup: {},
  style: { flags: ['fix'] },
  build: { flags: ['release'] },
  unit: { values: ['module', 'filter'] },
  cases: { values: ['case', ...PASSED_ON.values], flags: PASSED_ON.flags },
  selftest: { values: [...SELECTORS, ...PASSED_ON.values], flags: ['complete', ...PASSED_ON.flags] },
  scenarios: { values: [...SELECTORS, ...PASSED_ON.values], flags: PASSED_ON.flags },
  timing: { values: [...SELECTORS, ...PASSED_ON.values], flags: PASSED_ON.flags },
  app: { macOS: true },
  sim: { macOS: true, positional: SIM, values: [...SELECTORS, 'case', 'runtime', ...PASSED_ON.values], flags: ['complete', 'gallery', ...PASSED_ON.flags] },
  run: { macOS: true },
  verify: {},
};

/** Reads `<command> [what] [options]`: { command, what, options }. */
export function parseCommand(argv) {
  const [command, ...rest] = argv;
  const spec = Object.hasOwn(COMMANDS, command ?? '') ? COMMANDS[command] : null;
  if (!spec) throw new UsageError(`${command ? `unknown command ${command}` : 'no command'}: one of ${Object.keys(COMMANDS).join(', ')}`);
  const out = { command, what: null, options: {} };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const name = a.startsWith('--') ? a.slice(2) : null;
    if (name === null) {
      if (!spec.positional || out.what !== null) throw new UsageError(`unexpected argument ${a}`);
      if (!spec.positional.includes(a)) throw new UsageError(`${command} ${a}: one of ${spec.positional.join(', ')}`);
      out.what = a;
    } else if (spec.flags?.includes(name)) out.options[name] = true;
    else if (spec.values?.includes(name)) {
      if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) throw new UsageError(`--${name} needs a value`);
      out.options[name] = rest[++i];
    } else throw new UsageError(`${command} takes no option ${a}`);
  }
  if (spec.positional && out.what === null) throw new UsageError(`${command} needs one of ${spec.positional.join(', ')}`);
  const chosen = ['rule', 'name', 'capability', 'case', 'failed'].filter((k) => out.options[k] !== undefined);
  if (chosen.length > 1) throw new UsageError(`only one of ${chosen.map((k) => `--${k}`).join(' and ')}`);
  if (out.options.shard !== undefined) {
    const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(out.options.shard);
    if (!m || Number(m[1]) > Number(m[2])) throw new UsageError(`--shard ${out.options.shard}: i/n with 1 <= i <= n`);
  }
  return out;
}

/** The options of the test program (design D6.8) for a command's options. */
export function programOptions(options) {
  const out = [];
  const only = { rule: 'rule', name: 'scenario', capability: 'capability', case: 'case' };
  for (const [name, value] of Object.entries(options)) {
    if (only[name]) out.push('--only', `${only[name]}=${value}`);
    else if (name === 'failed') out.push('--failed-in', /[/\\]|\.json$/.test(value) ? value : `ios/reports/${value}.json`);
    else if (value === true) out.push(`--${name}`);
    else out.push(`--${name}`, value);
  }
  return out;
}

/** The regular expression of `swift test --filter` for modules and a test's name, or null for all. */
export function testFilter({ module, filter } = {}, suites = testTargets()) {
  if (module === undefined && filter === undefined) return null;
  let targets = suites;
  if (module !== undefined) {
    targets = module.split(',').map((name) => {
      if (!suites.includes(`${name}Tests`)) throw new UsageError(`--module ${name}: one of ${suites.map((s) => s.replace(/Tests$/, '')).join(', ')}`);
      return `${name}Tests`;
    });
  }
  if (filter !== undefined) {
    try {
      new RegExp(filter);
    } catch {
      throw new UsageError(`--filter ${filter}: not a regular expression`);
    }
  }
  return `^(${targets.join('|')})\\..*${filter === undefined ? '' : `(${filter})`}`;
}

/** The test targets of the portable package: the folders of ios/Tests/. */
export function testTargets(root = ROOT) {
  return readdirSync(path.join(root, 'ios', 'Tests')).filter((n) => n.endsWith('Tests')).sort();
}

export function jobs(env = process.env) {
  const n = env.SUNSHINE_JOBS ?? '2';
  if (!/^[1-9]\d*$/.test(n)) throw new UsageError(`SUNSHINE_JOBS=${n}: a number from 1`);
  return n;
}

/** What the unit tests' output says: the number of tests that ran, and the lines of failures. */
export function testResult(output) {
  let tests = 0;
  let bundles = 0;
  const failures = [];
  for (const line of output.split('\n')) {
    const m = /Test run with (\d+) tests?\b/.exec(line);
    if (m) {
      tests += Number(m[1]);
      if (Number(m[1]) > 0) bundles++;
    } else if (/^\s*✘/.test(line) || /\b(error|fatal error):/i.test(line)) failures.push(line);
  }
  return { tests, bundles, failures };
}

/** The iOS steps of scripts/verify-local.sh, in its order, each once. */
export function verifySteps(script) {
  const steps = [];
  for (const line of script.split('\n')) {
    const m = /^\s+(["'])(.*)\1$/.exec(line);
    if (!m) continue;
    const step = m[1] === '"' ? m[2].replace(/\\(["$`\\])/g, '$1') : m[2];
    if (/(^|[\s;&])ios\/(scripts|reports)\//.test(step) && !/run\.mjs verify\b/.test(step) && !steps.includes(step)) steps.push(step);
  }
  return steps;
}

/** Whether a step of the verify script needs macOS: a simulator, or the report of its runs. */
export const needsMacOS = (step) => /\bios-test-report\.json\b/.test(step) || Object.keys(COMMANDS).some((c) => COMMANDS[c].macOS && new RegExp(`run\\.mjs ${c}\\b`).test(step));

// --- running programs ------------------------------------------------------------------------

const shown = (argv) => argv.map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replaceAll("'", "'\\''")}'`)).join(' ');
const relative = (file) => path.relative(ROOT, file) || '.';

/**
 * Runs a program from the repository's root and gives { code, output, seconds }. With `log`, its
 * output goes to that file under ios/build/logs/ and not to the screen.
 */
export function execute(argv, { cwd = ROOT, log = null, env = {}, limitMs = null } = {}) {
  console.log(`$ ${cwd === ROOT ? '' : `cd ${relative(cwd)} && `}${shown(argv)}${log ? `  > ${relative(path.join(LOGS, log))}` : ''}`);
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(argv[0], argv.slice(1), { cwd, env: { ...process.env, ...env }, stdio: ['ignore', log ? 'pipe' : 'inherit', log ? 'pipe' : 'inherit'] });
    const chunks = [];
    let file = null;
    const timer = limitMs === null ? null : setTimeout(() => child.kill('SIGKILL'), limitMs);
    if (log) {
      mkdirSync(LOGS, { recursive: true });
      file = createWriteStream(path.join(LOGS, log));
      for (const stream of [child.stdout, child.stderr]) {
        stream.on('data', (d) => {
          chunks.push(d);
          file.write(d);
        });
      }
    }
    child.on('error', (e) => reject(new Error(`${argv[0]}: ${e.message}`)));
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const done = () => resolve({ code: code ?? 1, signal, output: Buffer.concat(chunks).toString('utf8'), seconds: (Date.now() - start) / 1000 });
      if (file) file.end(done);
      else done();
    });
  });
}

const seconds = (s) => `${s.toFixed(s < 10 ? 1 : 0)} s`;
const plain = (text) => text.replace(/\u001b\[[0-9;]*m/g, '');

/** Prints the end of a log whose command failed. */
function showTail(output, lines = 40) {
  console.log(plain(output).trimEnd().split('\n').slice(-lines).join('\n'));
}

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

const text = (file) => readFileSync(path.join(IOS, file), 'utf8').trim();
const tools = () => JSON.parse(text('tools.json'));
const cache = () => path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'sunshine');

/**
 * Downloads a pinned archive, checks its SHA-256, unpacks it and gives its folder in the cache.
 * The folder appears only when it is whole, so an interrupted run leaves nothing half done.
 */
export async function install({ name, url, sha256: wanted }, unpack) {
  const dir = path.join(cache(), name);
  if (existsSync(dir)) return dir;
  mkdirSync(cache(), { recursive: true });
  const temporary = mkdtempSync(path.join(cache(), `${name}-`));
  try {
    const archive = path.join(temporary, 'archive');
    const got = await execute(['curl', '--fail', '--location', '--silent', '--show-error', '--retry', '3', '--output', archive, url]);
    if (got.code !== 0) throw new Error(`${url}: the download failed`);
    const sum = await sha256(archive);
    if (sum !== wanted) throw new Error(`${url}: its SHA-256 is ${sum}, ios/tools.json has ${wanted}`);
    const out = path.join(temporary, 'unpacked');
    mkdirSync(out);
    const unpacked = await execute(unpack(archive, out));
    if (unpacked.code !== 0) throw new Error(`${url}: could not be unpacked`);
    renameSync(out, dir);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  return dir;
}

// --- the toolchain ---------------------------------------------------------------------------

/** The version in the first line of `swift --version`, or null. */
export const swiftVersion = (output) => /Swift version (\d+(?:\.\d+)+)/.exec(output)?.[1] ?? null;

function versionOf(swift) {
  const r = spawnSync(swift, ['--version'], { encoding: 'utf8' });
  return r.status === 0 ? swiftVersion(`${r.stdout}${r.stderr}`) : null;
}

/** XcodeGen as `setup` installed it (macOS). */
export const xcodegen = () => path.join(cache(), `xcodegen-${tools().xcodegen.version}`, tools().xcodegen.binary);

const installedSwift = (version) => path.join(cache(), `swift-${version}`, 'usr', 'bin', 'swift');

/** The version of Xcode that this run expects. */
export const xcodeVersion = () => process.env.SUNSHINE_XCODE || text('.xcode-version');

/**
 * The program `swift` of the pinned version: the one on the PATH, or the one that `setup`
 * installed; null when there is neither. On macOS it is the Swift of the pinned Xcode.
 */
function findSwift() {
  if (process.platform === 'darwin') return 'swift';
  const version = text('.swift-version');
  return ['swift', installedSwift(version)].find((s) => versionOf(s) === version) ?? null;
}

function swift() {
  const found = findSwift();
  if (!found) throw new UsageError(`no Swift ${text('.swift-version')} here (the PATH has ${versionOf('swift') ?? 'none'}): run node ios/scripts/run.mjs setup`);
  return found;
}

// --- the commands ----------------------------------------------------------------------------

async function setup() {
  let failed = false;
  const say = (ok, line) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`);
    if (!ok) failed = true;
  };
  if (process.platform === 'darwin') {
    const wanted = xcodeVersion();
    const r = spawnSync('xcodebuild', ['-version'], { encoding: 'utf8' });
    const found = /^Xcode (\S+)/.exec(r.stdout ?? '')?.[1] ?? 'none';
    say(found === wanted, `Xcode ${found}${found === wanted ? '' : `, the app is built with Xcode ${wanted} (ios/.xcode-version)`}`);
    say(true, `Swift ${versionOf('swift') ?? 'none'}, the one of this Xcode`);
  } else {
    const version = text('.swift-version');
    let found = findSwift();
    if (!found) {
      const pin = tools().swift[`${process.platform}-${process.arch}`];
      console.log(`     Swift ${versionOf('swift') ?? 'none'} on the PATH, the app needs ${version} (ios/.swift-version)`);
      if (pin && tools().swift.version === version) {
        await install({ name: `swift-${version}`, ...pin }, (archive, out) => ['tar', '-xzf', archive, '-C', out, '--strip-components=1']);
        found = findSwift();
      }
    }
    say(Boolean(found), found ? `Swift ${version}: ${found}` : `no Swift ${version} for ${process.platform} on ${process.arch} that works here: install it from https://www.swift.org/install/ and put it on the PATH`);
    const sqlite = spawnSync('pkg-config', ['--modversion', 'sqlite3'], { encoding: 'utf8' });
    say(sqlite.status === 0, sqlite.status === 0 ? `SQLite ${sqlite.stdout.trim()} with its header` : 'no SQLite header: install libsqlite3-dev and pkg-config (apt-get install libsqlite3-dev pkg-config)');
  }
  say((await execute(['node', 'ios/scripts/vendor-libwebp.mjs', '--check'])).code === 0, 'the vendored sources');
  if (process.platform === 'darwin') {
    const pin = tools().xcodegen;
    await install({ name: `xcodegen-${pin.version}`, ...pin }, (archive, out) => ['unzip', '-q', archive, '-d', out]);
    say(existsSync(xcodegen()), `XcodeGen ${pin.version}: ${xcodegen()}`);
    if (existsSync(path.join(IOS, 'project.yml'))) say((await execute([xcodegen(), 'generate', '--spec', 'project.yml'], { cwd: IOS })).code === 0, 'the project ios/Sunshine.xcodeproj');
  }
  return failed ? EXIT.failed : EXIT.fine;
}

/** The folders and files that swift format reads: every Swift file of the app and its tests. */
const formatted = () => ['Package.swift', 'Sources', 'Tests', 'Apple', 'App', 'Hands'].map((p) => `ios/${p}`).filter((p) => existsSync(path.join(ROOT, p)));

async function style({ fix }) {
  const failed = [];
  const step = async (name, argv) => {
    if ((await execute(argv)).code !== 0) failed.push(name);
  };
  // One version of the formatter decides, the pinned one, which Linux has (design D1).
  const formats = process.platform !== 'darwin';
  if (fix && formats) await step('format', [swift(), 'format', 'format', '--in-place', '--configuration', 'ios/.swift-format', '--recursive', ...formatted()]);
  await step('boundaries', ['node', 'ios/scripts/check-boundaries.mjs']);
  if (formats) await step('swift format', [swift(), 'format', 'lint', '--strict', '--configuration', 'ios/.swift-format', '--recursive', ...formatted()]);
  else console.log('     swift format is not run on macOS: the pinned toolchain on Linux decides on the format');
  await step('notices', ['node', 'ios/scripts/notices.mjs', ...(fix ? [] : ['--check'])]);
  await step('vendored sources', ['node', 'ios/scripts/vendor-libwebp.mjs', '--check']);
  console.log(failed.length ? `style: failed: ${failed.join(', ')}` : 'style: fine');
  return failed.length ? EXIT.failed : EXIT.fine;
}

/** Compiles; prints the warnings and errors and gives the exit code. */
async function compile(args, log) {
  const r = await execute([swift(), 'build', ...args, '--jobs', jobs()], { cwd: IOS, log });
  const lines = new Set(plain(r.output).split('\n').filter((l) => /^\S.*\b(warning|error):/.test(l)));
  for (const line of lines) console.log(line);
  if (r.code !== 0 && lines.size === 0) showTail(r.output);
  console.log(`build: ${r.code === 0 ? 'complete' : 'FAILED'} in ${seconds(r.seconds)}`);
  return r.code === 0 ? EXIT.fine : EXIT.failed;
}

const PROGRAM = 'sunshine-test';
const buildProgram = () => compile(['-c', 'release', '--product', PROGRAM], 'build-release.log');

async function unit(options) {
  const filter = testFilter(options);
  const name = (options.module ?? 'all').replaceAll(',', '-');
  const r = await execute([swift(), 'test', '--disable-xctest', '--jobs', jobs(), ...(filter ? ['--filter', filter] : [])], { cwd: IOS, log: `unit-${name}.log` });
  const { tests, bundles, failures } = testResult(plain(r.output));
  if (r.code !== 0) {
    for (const line of failures) console.log(line);
    if (failures.length === 0) showTail(r.output);
  }
  // A filter that matches nothing must not look like a pass.
  const none = r.code === 0 && tests === 0;
  if (none) console.log('unit: no test ran: nothing matches');
  console.log(`unit: ${r.code === 0 && !none ? 'passed' : 'FAILED'}: ${tests} tests in ${bundles} test targets, ${seconds(r.seconds)} with the build`);
  return r.code === 0 && !none ? EXIT.fine : EXIT.failed;
}

/** What the test program reads beside the repository: the scenarios of the app and the steps. */
export async function writeInputs() {
  const generated = await execute(['node', 'tools/spec/generate.mjs', '--platform', 'ios', '--out', 'ios/build/features']);
  if (generated.code !== 0) return EXIT.failed;
  const vocabulary = spawnSync('node', ['tools/spec/vocabulary.mjs', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (vocabulary.status !== 0) {
    console.log(vocabulary.stderr);
    return EXIT.cannotRun;
  }
  writeFileSync(path.join(IOS, 'build', 'vocabulary.json'), vocabulary.stdout);
  return EXIT.fine;
}

/** Builds the test program for speed and runs one of its commands from the repository's root. */
async function program(command, options) {
  const built = await buildProgram();
  if (built !== EXIT.fine) return built;
  const inputs = await writeInputs();
  if (inputs !== EXIT.fine) return inputs;
  const bin = spawnSync(swift(), ['build', '-c', 'release', '--show-bin-path'], { cwd: IOS, encoding: 'utf8' }).stdout.trim();
  const r = await execute([path.join(bin, PROGRAM), command, ...programOptions(options)]);
  if (r.signal) console.log(`${PROGRAM} ${command}: ended by ${r.signal}`);
  return r.code;
}

async function cases(options) {
  const code = await program('cases', options);
  if (code === EXIT.cannotRun || Object.keys(options).length > 0) return code;
  const checked = await execute(['node', 'tools/checks/report-check.mjs', '--platform', 'ios', '--report', 'ios/reports/cases.json', '--only', 'cases']);
  return code || (checked.code === 0 ? EXIT.fine : EXIT.failed);
}

async function verify() {
  const all = verifySteps(readFileSync(path.join(ROOT, 'scripts', 'verify-local.sh'), 'utf8'));
  const here = all.filter((s) => process.platform === 'darwin' || !needsMacOS(s));
  const failed = [];
  for (const step of here) {
    console.log(`\n=== ${step} ===`);
    if ((await execute(['bash', '-c', step])).code !== 0) failed.push(step);
  }
  console.log();
  for (const s of all) if (!here.includes(s)) console.log(`not run, needs macOS with Xcode ${xcodeVersion()}: ${s}`);
  for (const s of failed) console.log(`failed: ${s}`);
  console.log(`verify: ${here.length - failed.length} of ${here.length} steps passed`);
  return failed.length ? EXIT.failed : EXIT.fine;
}

/** The commands of macOS live in simulator.mjs and app.mjs. */
async function onMac(script, args) {
  if (process.platform !== 'darwin') {
    console.error(`needs macOS with Xcode ${xcodeVersion()}`);
    return EXIT.needsMacOS;
  }
  if (!existsSync(path.join(IOS, 'scripts', script))) {
    console.error(`ios/scripts/${script}: not built yet`);
    return EXIT.cannotRun;
  }
  return (await execute(['node', `ios/scripts/${script}`, ...args])).code;
}

async function main(argv) {
  const { command, what, options } = parseCommand(argv);
  switch (command) {
    case 'setup':
      return setup();
    case 'style':
      return style(options);
    case 'build':
      return options.release ? buildProgram() : compile(['--build-tests'], 'build.log');
    case 'unit':
      return unit(options);
    case 'cases':
      return cases(options);
    case 'selftest':
    case 'scenarios':
    case 'timing':
      return program(command, options);
    case 'app':
      return onMac('app.mjs', []);
    case 'sim':
      return onMac('simulator.mjs', [what, ...programOptions(options)]);
    case 'run':
      return onMac('simulator.mjs', ['run']);
    case 'verify':
      return verify();
  }
}

run(main, import.meta.url);
