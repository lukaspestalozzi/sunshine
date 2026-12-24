#!/usr/bin/env node
// The iPhone app on a simulator (design D6, D7). macOS only; `node ios/scripts/run.mjs sim <what>`
// starts it. Trust-critical (QA-8): it decides which scenarios each job runs.
//
//   node ios/scripts/simulator.mjs <what> [--runtime <major>] [options of the test program]
//
//   selftest    ios/Apple's XCTests, then the self-test of the harness against the stub; with
//               --shard i/n a part of it, the first one with the XCTests. It has the scenarios whose
//               steps the simulator's runs use; the self-test on the model has every step
//   journeys    the journeys on an iPhone 17 (openspec/STEPS.md 4.8); with --gallery then the
//               gallery's views there
//   devices     the journeys of the other windows; with --gallery then the views in each
//   scenarios   the scenarios that --only or --failed-in choose, each on the device of its window (DX-2)
//   timing      the timing scenarios
//   cases       the cases, with the code of the simulator's build
//   gallery     a picture of every view of ios/harness/gallery.json, or with --name of those whose name
//               holds the text, in ios/build/gallery/
//   start       the delivered app alone, without the harness, starts twice with no way to the map servers:
//               its process lives and its screen shows something (app-start.mjs)
//   run         builds the delivered app and opens it in a simulator that stays
//
// It takes what `node ios/scripts/run.mjs app` built (ios/build/products/test-products.tar). For
// each device it makes a new simulator, boots it, installs the harness app, starts Hands, runs the
// test program, and deletes the simulator: one at a time, because two on one runner failed. The
// reports are in ios/reports/; the logs of Hands and, after a failure, of the app are in
// ios/build/logs/.
//
// Exit codes: 0 fine; 1 a test failed; 2 the command could not run; 3 it needs macOS.

import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_ROOT, run, UsageError } from '../../tools/spec/lib/cli.mjs';
import { loadVocabulary, matchStep } from '../../tools/spec/lib/steps-doc.mjs';
import { cutOff, isRunning, pidOf, reached, serversOf, SOURCES, watch } from './app-start.mjs';
import { FOLDER, isBehaviour, isJourney, readFeatures } from './features.mjs';
import { EXIT, execute, writeInputs, xcodeVersion } from './run.mjs';

const IOS = path.join(DEFAULT_ROOT, 'ios');
const BUILD = path.join(IOS, 'build');
const LOGS = path.join(BUILD, 'logs');
const BUNDLE = 'com.sunshine.app';
/** Where Hands looks for the driver. */
const HANDS_PORT = 8097;
const GALLERY = 'ios/harness/gallery.json';
const SELFTEST = 'ios/harness/selftest';
/** It analyses the new simulator's photos with one to two of a runner's four cores, for many minutes. */
const MEDIA_ANALYSIS = 'system/com.apple.mediaanalysisd';

const WHAT = ['cases', 'devices', 'gallery', 'journeys', 'run', 'scenarios', 'selftest', 'start', 'timing'];
/** Options that choose scenarios out of every job's. */
const CHOOSING = ['--only', '--failed-in'];
const VALUES = [...CHOOSING, '--runtime', '--seed', '--shard'];

// --- what runs where -------------------------------------------------------------------------

export const table = () => JSON.parse(readFileSync(path.join(IOS, 'harness', 'simulators.json'), 'utf8'));

/** The window of a scenario's device, portrait, such as `820x1180`. */
export function windowOf(scenario, { default: standard } = table()) {
  const m = scenario.tags.map((t) => /^window-(\d+)x(\d+)$/.exec(t)).find(Boolean);
  if (!m) return standard;
  const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
  return `${a}x${b}`;
}

/** The job that runs a scenario of `features.mjs`: `journeys` or `devices`; null for one that is no journey. */
export function jobOf(scenario, devices = table()) {
  if (!isJourney(scenario)) return null;
  return windowOf(scenario, devices) === devices.default ? 'journeys' : 'devices';
}

/** The journeys of a job, from the generated features. */
export const journeysOf = (job, features = path.join(DEFAULT_ROOT, FOLDER)) => readFeatures(features).filter((s) => jobOf(s) === job).map((s) => s.id);

/**
 * The self-test's scenarios for the simulator: those whose steps all are steps of its runs, the journeys,
 * the timing scenarios and the case scenarios. `number` gives a step's number, or undefined for one of
 * the harness's own.
 */
export function selftestFor(selftest, scenarios, number) {
  const used = new Set(scenarios.filter((s) => isJourney(s) || !isBehaviour(s)).flatMap((s) => s.steps.map(number)));
  // The pairs of `isolation.feature` prove something only one after the other.
  return selftest.filter((s) => s.capability === 'isolation' || s.steps.map(number).every((n) => n === undefined || used.has(n)));
}

/** The names in a list of scenarios: a line each, without the lines that begin with `#`. */
export const listed = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));

/**
 * The newest usable runtime with a major version, from `simctl list runtimes --json`; a runtime with
 * more in its identifier is for one device alone.
 */
export function chooseRuntime(list, major) {
  const order = (v) => v.split('.').reduce((sum, part, i) => sum + Number(part) / 1000 ** i, 0);
  const all = list.runtimes.filter((r) => r.isAvailable && /SimRuntime\.iOS(-\d+)+$/.test(r.identifier) && r.version.split('.')[0] === String(major));
  if (all.length === 0) throw new UsageError(`no simulator runtime of iOS ${major} here: ${list.runtimes.map((r) => r.name).join(', ') || 'none'}`);
  return all.reduce((a, b) => (order(b.version) > order(a.version) ? b : a));
}

/** Reads the command line: { what, major, chosen, shard, rest }. */
export function readArguments([what, ...rest]) {
  if (!WHAT.includes(what)) throw new UsageError(`${what ?? 'nothing'}: one of ${WHAT.join(', ')}`);
  const out = { what, major: xcodeVersion().split('.')[0], runtime: false, selection: [], rest: [] };
  while (rest.length > 0) {
    const name = rest.shift();
    const words = VALUES.includes(name) ? [name, rest.shift()] : [name];
    if (words.includes(undefined)) throw new UsageError(`${name} needs a value`);
    if (name === '--runtime') {
      out.major = words[1];
      out.runtime = true;
    } else if (CHOOSING.includes(name)) out.selection.push(...words);
    else out.rest.push(...words);
  }
  return out;
}

// --- one simulator ---------------------------------------------------------------------------

class Failed extends Error {}

/** A device type by its name, such as `iPad (A16)`, or by the identifier that has the same words. */
export function deviceType(types, name) {
  const words = name.match(/\w+/g).join('-');
  const found = types.find((t) => t.name === name) ?? types.find((t) => t.identifier.endsWith(`.${words}`));
  if (!found) throw new UsageError(`this Xcode has no simulator ${name}`);
  return found.identifier;
}

/** The programs; a test puts its own in their place. */
export const TOOLS = { xcrun: 'xcrun', xcodebuild: 'xcodebuild', ditto: 'ditto', ps: 'ps', lsof: 'lsof' };

function call(argv, { seconds = 60, quiet = false } = {}) {
  if (!quiet) console.log(`$ ${argv.join(' ')}`);
  const r = spawnSync(argv[0], argv.slice(1), { cwd: DEFAULT_ROOT, encoding: 'utf8', timeout: seconds * 1000, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Failed(`${argv.join(' ')}: ${r.error?.code === 'ETIMEDOUT' ? `not done after ${seconds} s` : `ended with ${r.status ?? r.signal ?? r.error?.message}`}\n${r.stdout ?? ''}${r.stderr ?? ''}`);
  return r.stdout;
}

/** Hands that ends so soon has not worked at all; one that ends later went with the simulator (steps 60 and 219). */
const HANDS_FAILS_WITHIN_MS = 60_000;
/** XCTest did not get to the simulator's accessibility. xcodebuild takes minutes more to end after it. */
const HANDS_CANNOT_TOUCH = 'Failed to initialize for UI testing';

/** Hands: a UI test that runs until the driver goes. When it ends before, it is started again. */
class Hands {
  constructor(tools, products, udid, log) {
    Object.assign(this, { tools, products, udid, log, failures: 0, isOver: false });
    this.ended = new Promise((resolve) => {
      this.resolve = resolve;
    });
    this.start();
  }

  start() {
    const since = Date.now();
    const out = createWriteStream(this.log, { flags: 'a' });
    const argv = ['test-without-building', '-xctestrun', path.join(this.products, 'Harness.xctestrun'), '-destination', `platform=iOS Simulator,id=${this.udid}`, '-only-testing:Hands/Hands/testServe'];
    console.log(`$ xcodebuild ${argv.join(' ')}  > ${path.relative(DEFAULT_ROOT, this.log)}`);
    this.child = spawn(this.tools.xcodebuild, argv, { env: { ...process.env, TEST_RUNNER_SUNSHINE_HANDS_PORT: String(HANDS_PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
    this.child.stdout.pipe(out, { end: false });
    this.child.stderr.pipe(out, { end: false });
    const { child } = this;
    for (const stream of [child.stdout, child.stderr]) {
      let end = '';
      stream.on('data', (data) => {
        end = (end + data).slice(-10_000);
        if (end.includes(HANDS_CANNOT_TOUCH)) child.kill('SIGKILL');
      });
    }
    this.child.on('error', (e) => out.write(`${e.message}\n`));
    this.child.on('close', (code) => {
      out.end();
      this.failures = Date.now() - since < HANDS_FAILS_WITHIN_MS ? this.failures + 1 : 0;
      if (this.isOver || this.failures > 3) return this.resolve();
      console.log(`Hands ended with ${code}; it is started again${this.failures > 0 ? ` (failure ${this.failures} of 3)` : ''}`);
      this.again();
    });
  }

  /** After a restart of the simulator Hands waits until it has booted; two that boot it at once disturb each other. */
  again() {
    this.child = spawn(this.tools.xcrun, ['simctl', 'bootstatus', this.udid, '-b'], { stdio: 'ignore', timeout: 900_000 });
    this.child.on('error', () => {});
    this.child.on('close', () => (this.isOver ? this.resolve() : this.start()));
  }

  /** Hands ends by itself when the driver has gone; it gets half a minute for it. */
  async stop() {
    this.isOver = true;
    const timer = setTimeout(() => this.child.kill('SIGKILL'), 30_000);
    await this.ended;
    clearTimeout(timer);
  }
}

/** Makes a simulator of a window, gives it to `use`, and deletes it whatever happens. */
async function withSimulator({ tools, window, major, name = `sunshine-${window}`, keep = false }, use) {
  const type = table().devices[window];
  if (!type) throw new UsageError(`ios/harness/simulators.json has no device of the window ${window}`);
  // Right after the first boot a call can take minutes (the spikes).
  const simctl = (...args) => call([tools.xcrun, 'simctl', ...args], { seconds: 300 });
  const runtime = chooseRuntime(JSON.parse(call([tools.xcrun, 'simctl', 'list', 'runtimes', '--json'], { quiet: true, seconds: 300 })), major);
  const types = JSON.parse(call([tools.xcrun, 'simctl', 'list', 'devicetypes', '--json'], { quiet: true, seconds: 300 })).devicetypes;
  const udid = simctl('create', name, deviceType(types, type), runtime.identifier).trim().split('\n').at(-1);
  console.log(`simulator ${udid}: ${type}, ${runtime.name}`);
  try {
    const start = Date.now();
    // The first boot took up to 8 min on GitHub's runners (the spikes).
    call([tools.xcrun, 'simctl', 'bootstatus', udid, '-b'], { seconds: 900 });
    console.log(`  booted after ${Math.round((Date.now() - start) / 1000)} s`);
    // `disable` holds over a restart of the simulator (steps 60 and 219), `bootout` ends the one that runs.
    for (const verb of ['disable', 'bootout']) {
      const r = spawnSync(tools.xcrun, ['simctl', 'spawn', udid, 'launchctl', verb, MEDIA_ANALYSIS], { encoding: 'utf8', timeout: 120_000 });
      if (r.status !== 0) console.log(`note  launchctl ${verb} ${MEDIA_ANALYSIS}: ${(r.stderr || `ended with ${r.status ?? r.signal}`).trim()}`);
    }
    // Every picture shows the same time in the status bar; the app does not read it. Beside the rest,
    // because right after the boot it took a minute (round 7).
    spawn(tools.xcrun, ['simctl', 'status_bar', udid, 'override', '--time', '09:41'], { stdio: 'ignore', timeout: 120_000 }).on('error', () => {});
    return await use({ udid, type, runtime: runtime.name, window, simctl });
  } finally {
    if (!keep) {
      for (const command of ['shutdown', 'delete']) {
        const r = spawnSync(tools.xcrun, ['simctl', command, udid], { encoding: 'utf8', timeout: 120_000 });
        if (r.status !== 0) console.log(`simctl ${command} ${udid}: ${r.stderr}`);
      }
    }
  }
}

/** What the app and the system said, for whoever reads the failure (DX-5). */
function collect(tools, { udid, window }, since) {
  mkdirSync(LOGS, { recursive: true });
  const attempt = (args, file) => {
    const r = spawnSync(tools.xcrun, ['simctl', ...args], { encoding: 'utf8', timeout: 120_000, maxBuffer: 1 << 30 });
    if (file) writeFileSync(path.join(LOGS, file), `${r.stdout ?? ''}${r.stderr ?? ''}`);
  };
  attempt(['io', udid, 'screenshot', path.join(LOGS, `last-screen-${window}.png`)]);
  const minutes = Math.ceil((Date.now() - since) / 60_000) + 1;
  const log = (predicate, file) => attempt(['spawn', udid, 'log', 'show', '--style', 'compact', '--last', `${minutes}m`, '--predicate', predicate], file);
  log('process BEGINSWITH "Sunshine" OR process BEGINSWITH "Hands"', `app-${window}.log`);
  // Who started and ended the app, and whether its scene was known to the system.
  log('(process == "SpringBoard" OR process == "runningboardd") AND eventMessage CONTAINS "com.sunshine.app"', `system-${window}.log`);
  const crashes = path.join(os.homedir(), 'Library', 'Logs', 'DiagnosticReports');
  if (!existsSync(crashes)) return;
  for (const f of readdirSync(crashes)) {
    if (/^(Sunshine|Hands|sunshine|SpringBoard|backboardd)/.test(f) && statSync(path.join(crashes, f)).mtimeMs >= since) copyFileSync(path.join(crashes, f), path.join(LOGS, f));
  }
}

/** After the end of the job's time the driver may still be in its last scenario, which has a limit of its own. */
const LAST_SCENARIO_MS = 21 * 60_000;

/**
 * What is left of the time of the job, from `SUNSHINE_DEADLINE` in s since 1970, for a program that ends
 * by itself at `minutes` and is killed at `limitMs`: the job then still uploads its report. Without the
 * variable there is no limit.
 */
export function timeLeft(deadline = process.env.SUNSHINE_DEADLINE, now = Date.now()) {
  if (!deadline) return { options: [], limitMs: null };
  const ms = Math.max(0, Number(deadline) * 1000 - now);
  return { options: ['--minutes', (ms / 60_000).toFixed(2)], limitMs: ms + LAST_SCENARIO_MS };
}

/** Runs the test program on a new simulator with Hands, once for each of `runs`; gives the worst exit code. */
async function drive({ tools, products, window, major, isStub = false, before }, ...runs) {
  return withSimulator({ tools, window, major }, async (device) => {
    const since = Date.now();
    mkdirSync(LOGS, { recursive: true });
    const app = path.join(products, 'Release-iphonesimulator', 'SunshineHarnessApp.app');
    // xcodebuild installs the harness app with the tests; a call of our own beside it took 0.5 to 3 min
    // right after the boot (rounds 6 and 7). The driver installs it if it is not there.
    let code = (await before?.(device)) ?? EXIT.fine;
    const [width, height] = window.split('x').map(Number);
    const settings = path.join(BUILD, 'simulator.json');
    writeFileSync(settings, JSON.stringify({ udid: device.udid, runtime: device.runtime, type: device.type, bundle: BUNDLE, width, height, handsPort: HANDS_PORT, isStub, app }));
    const log = path.join(LOGS, `hands-${window}.log`);
    rmSync(log, { force: true });
    const hands = new Hands(tools, products, device.udid, log);
    try {
      for (const argv of runs) {
        const { options, limitMs } = timeLeft();
        const r = await execute([path.join(products, 'sunshine-test'), ...argv, '--device', 'simulator', ...options], { env: { SUNSHINE_SIMULATOR: path.relative(DEFAULT_ROOT, settings) }, limitMs });
        if (r.signal) console.log(`sunshine-test: ended by ${r.signal}`);
        code ||= r.code;
      }
    } finally {
      if (code !== EXIT.fine) collect(tools, device, since);
      await hands.stop();
    }
    return code;
  });
}

// --- the commands ----------------------------------------------------------------------------

/** What `app.mjs` packed, unpacked anew. */
function unpack() {
  const folder = path.join(BUILD, 'products');
  const tar = path.join(folder, 'test-products.tar');
  if (!existsSync(tar)) throw new UsageError('nothing is built: node ios/scripts/run.mjs app');
  rmSync(path.join(folder, 'test'), { recursive: true, force: true });
  call(['tar', '-xf', tar, '-C', folder]);
  return path.join(folder, 'test');
}

/** The scenarios that the test program would run for a selection, as it lists them. */
function chosen(products, argv) {
  return listed(call([path.join(products, 'sunshine-test'), 'scenarios', '--list', '--allow-missing', ...argv]));
}

function writeList(name, about, ids) {
  const file = path.join(BUILD, `${name}.txt`);
  writeFileSync(file, `# ${about}\n${ids.join('\n')}\n`);
  return path.relative(DEFAULT_ROOT, file);
}

/** Runs scenarios on the device of each one's window; gives the worst exit code. */
async function scenarios({ tools, products, what, major, runtime, selection, rest }) {
  const all = readFeatures(path.join(DEFAULT_ROOT, FOLDER)).filter(isBehaviour);
  const devices = table();
  if (what === 'scenarios' && selection.length === 0) throw new UsageError('scenarios needs --rule, --name, --capability or --failed: `sim journeys` and `sim devices` run what counts');
  const ids = selection.length > 0 ? chosen(products, selection) : journeysOf(what);
  const part = selection.length > 0 ? 'targeted' : runtime ? `ios${major}` : what;
  const withGallery = rest.includes('--gallery');
  const options = rest.filter((o) => o !== '--gallery');
  if (ids.length === 0) throw new UsageError('no scenario matches');
  if (options.includes('--list')) {
    for (const id of ids) console.log(id);
    return EXIT.fine;
  }
  const windows = Map.groupBy(all.filter((s) => ids.includes(s.id)), (s) => windowOf(s, devices));
  const views = withGallery ? galleryRuns() : new Map();
  let code = EXIT.fine;
  for (const [window, own] of windows) {
    const name = windows.size > 1 ? `${part}-${window}` : part;
    const list = writeList(name, `the job ${what}, ${window}`, own.map((s) => s.id));
    const pictures = views.has(window) ? [views.get(window)] : [];
    code = Math.max(code, await drive({ tools, products, window, major }, ['scenarios', '--scenarios', list, '--part', name, ...options], ...pictures));
  }
  if (withGallery) galleryPage();
  return code;
}

/** The XCTests run once: with the whole self-test or with its first part. */
const hasAppleTests = ({ rest }) => !rest.includes('--shard') || rest[rest.indexOf('--shard') + 1].startsWith('1/');

/** The options that choose the self-test's scenarios: the caller's, or else what the simulator's runs use. */
function selftestSelection({ selection }) {
  if (selection.length > 0) return selection;
  const vocabulary = loadVocabulary(DEFAULT_ROOT);
  const own = selftestFor(readFeatures(path.join(DEFAULT_ROOT, SELFTEST)), readFeatures(path.join(DEFAULT_ROOT, FOLDER)), (text) => matchStep(vocabulary, text)[0]?.step.number);
  return ['--scenarios', writeList('selftest', 'the self-test of the steps that the simulator\'s runs use', own.map((s) => s.id))];
}

/** ios/Apple's XCTests, in the simulator that the self-test uses. */
async function appleTests(tools, products, { udid }) {
  const r = await execute([tools.xcodebuild, 'test-without-building', '-xctestrun', path.join(products, 'Harness.xctestrun'), '-destination', `platform=iOS Simulator,id=${udid}`, '-only-testing:SunshineAppleTests'], { log: 'apple-tests.log' });
  console.log(r.output.split('\n').filter((l) => /error:|Executed \d+ test/.test(l)).join('\n'));
  console.log(`the XCTests of ios/Apple: ${r.code === 0 ? 'passed' : 'FAILED'}`);
  return r.code === 0 ? EXIT.fine : EXIT.failed;
}

async function cases({ tools, products, window, major, selection, rest }) {
  const program = path.join(products, 'sunshine-test-simulator');
  if (!existsSync(program)) throw new UsageError('no test program for the simulator: `run.mjs app` builds it when ios/harness/ci.json has the job timing');
  const commit = call(['git', 'rev-parse', 'HEAD'], { quiet: true }).trim();
  const out = path.join(IOS, 'reports', 'cases-simulator.json');
  mkdirSync(path.dirname(out), { recursive: true });
  return withSimulator({ tools, window, major }, async ({ udid }) => {
    const r = await execute([tools.xcrun, 'simctl', 'spawn', udid, program, 'cases', '--commit', commit, '--root', DEFAULT_ROOT, '--features', path.join(DEFAULT_ROOT, FOLDER), '--out', out, '--part', 'cases-simulator', ...selection, ...rest]);
    if (selection.length > 0 || r.code === EXIT.cannotRun) return r.code;
    const checked = await execute(['node', 'tools/checks/report-check.mjs', '--platform', 'ios', '--report', out, '--only', 'cases']);
    return r.code || (checked.code === 0 ? EXIT.fine : EXIT.failed);
  });
}

/** The views of the gallery as scenarios of one feature, by device. */
export function galleryFeature(views) {
  return `Feature: gallery\n${views.map((v) => `\n@ios${v.window ? ` @window-${v.window}` : ''}\nScenario: ${v.name}\n${v.steps.map((s) => `Given ${s}`).join('\n')}\n`).join('')}`;
}

const PICTURES = path.join(BUILD, 'gallery');

/** What the test program runs for each window's views whose name holds `text`, into an empty folder. */
function galleryRuns(text = '') {
  const views = JSON.parse(readFileSync(path.join(DEFAULT_ROOT, GALLERY), 'utf8')).views.filter((v) => v.name.includes(text));
  if (views.length === 0) throw new UsageError(`no view of ${GALLERY} has "${text}" in its name`);
  rmSync(PICTURES, { recursive: true, force: true });
  const standard = table().default;
  const runs = new Map();
  for (const [window, own] of Map.groupBy(views, (v) => v.window ?? standard)) {
    const folder = path.join(BUILD, 'gallery-features', window);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, 'gallery.feature'), galleryFeature(own));
    runs.set(window, ['scenarios', '--features', path.relative(DEFAULT_ROOT, folder), '--part', `gallery-${window}`, '--pictures', path.relative(DEFAULT_ROOT, PICTURES)]);
  }
  return runs;
}

/** The text of --name, which `run.mjs` hands on as the driver's `--only scenario=<text>`. */
export function galleryText(selection) {
  const [option, value] = selection;
  if (option === undefined) return undefined;
  if (option !== '--only' || !value.startsWith('scenario=') || selection.length > 2) throw new UsageError('gallery takes only --name');
  return value.slice('scenario='.length);
}

async function gallery({ tools, products, major, selection, rest }) {
  const text = galleryText(selection);
  let code = EXIT.fine;
  for (const [window, run] of galleryRuns(text)) code = Math.max(code, await drive({ tools, products, window, major }, [...run, ...rest]));
  galleryPage();
  return code;
}

/** The page that shows the pictures that there are. */
function galleryPage() {
  const out = PICTURES;
  const images = existsSync(out) ? readdirSync(out).filter((f) => f.endsWith('.png')).sort() : [];
  const page = images.map((f) => `<figure><img src="${f}" alt=""><figcaption>${path.basename(f, '.png')}</figcaption></figure>`).join('\n');
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Sunshine</title><style>body{font:14px system-ui;display:flex;flex-wrap:wrap;gap:24px}figure{margin:0}img{width:300px;border:1px solid #ccc}</style>\n${page}\n`);
  console.log(`gallery: ${images.length} views in ${path.relative(DEFAULT_ROOT, out)}/`);
}

/** What `start` asks of the network, its folders and how long it watches; a test puts its own in their place. */
export const START = { cutOff, reached, products: path.join(BUILD, 'products'), folder: path.join(BUILD, 'start'), times: {}, pause: 5000 };

/** The delivered app of ios-build, on a new simulator that cannot reach the app's servers. */
async function startDelivered({ tools, window, major, start }) {
  const { products, folder, times, pause } = start;
  const zip = path.join(products, 'Sunshine-simulator.zip');
  if (!existsSync(zip)) throw new UsageError('no delivered app: node ios/scripts/run.mjs app');
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const hosts = serversOf(readFileSync(path.join(DEFAULT_ROOT, SOURCES), 'utf8'));
  const { addresses, findings } = await start.cutOff(hosts, { folder });
  const isCutOff = async () => {
    const left = [...findings, ...(await start.reached(hosts, addresses))];
    for (const l of left) console.log(`FAIL ${l}`);
    if (left.length > 0) console.log('the app is not started: a test calls no live server (QA-6)');
    else console.log(`ok   no way to ${hosts.join(', ')}`);
    return left.length === 0;
  };
  // Before the boot, which takes minutes, and again before each start.
  if (!(await isCutOff())) return EXIT.failed;
  call([tools.ditto, '-x', '-k', zip, folder]);
  return withSimulator({ tools, window, major, name: 'sunshine-delivered' }, async ({ udid, simctl }) => {
    const since = Date.now();
    simctl('install', udid, path.join(folder, 'Sunshine.app'));
    const starts = async (name) => {
      if (!(await isCutOff())) return false;
      const pid = pidOf(simctl('launch', '--terminate-running-process', udid, BUNDLE));
      // A simulator's processes are the Mac's own.
      const ask = (argv) => spawnSync(argv[0], argv.slice(1), { encoding: 'utf8', timeout: 60_000 }).stdout ?? '';
      const wrong = await watch({
        isAlive: () => isRunning(ask([tools.ps, '-p', String(pid), '-o', 'stat=', '-o', 'comm='])),
        connections: () => ask([tools.lsof, '-nP', '-a', '-i', '-p', String(pid)]),
        screenshot: () => {
          const file = path.join(folder, `${name}.png`);
          simctl('io', udid, 'screenshot', file);
          return file;
        },
      }, { ...times, refused: addresses });
      console.log(wrong ? `FAIL the ${name}: ${wrong}` : `ok   the ${name}: the delivered app lives and shows its screen`);
      return wrong === null;
    };
    let isFine = false;
    try {
      isFine = await starts('first-start');
      if (isFine) {
        // Another app in front: Sunshine goes to the background and stores what it shows. The second start then
        // finds the settings, the last view and the databases of the first. It does not get the scene's state:
        // iOS gives that back only to a start from the icon (spike S4), which `simctl` cannot make.
        simctl('launch', udid, 'com.apple.Preferences');
        await new Promise((resolve) => setTimeout(resolve, pause));
        simctl('terminate', udid, BUNDLE);
        isFine = await starts('second-start');
      }
    } finally {
      if (!isFine) collect(tools, { udid, window: 'delivered' }, since);
    }
    return isFine ? EXIT.fine : EXIT.failed;
  });
}

/** The delivered app in a simulator that stays, for whoever wants to see it. */
async function open({ tools, window, major }) {
  const built = await execute(['node', 'ios/scripts/app.mjs', '--delivered']);
  if (built.code !== EXIT.fine) return built.code;
  const app = path.join(BUILD, 'DerivedData', 'Build', 'Products', 'Release-iphonesimulator', 'Sunshine.app');
  const devices = Object.values(JSON.parse(call([tools.xcrun, 'simctl', 'list', 'devices', '--json'], { quiet: true, seconds: 300 })).devices).flat();
  const show = ({ udid }) => {
    call(['open', '-a', 'Simulator', '--args', '-CurrentDeviceUDID', udid]);
    call([tools.xcrun, 'simctl', 'install', udid, app], { seconds: 300 });
    call([tools.xcrun, 'simctl', 'launch', '--terminate-running-process', udid, BUNDLE], { seconds: 300 });
    return EXIT.fine;
  };
  const own = devices.find((d) => d.name === 'Sunshine' && d.isAvailable);
  if (!own) return withSimulator({ tools, window, major, name: 'Sunshine', keep: true }, show);
  call([tools.xcrun, 'simctl', 'bootstatus', own.udid, '-b'], { seconds: 900 });
  return show(own);
}

/** Runs one command; `tools` are the programs of Xcode. */
export async function simulate(argv, tools = TOOLS, start = START) {
  const read = { ...readArguments(argv), tools, start, window: table().default };
  try {
    if (read.what === 'run') return await open(read);
    if (read.what === 'start') return await startDelivered(read);
    const inputs = await writeInputs();
    if (inputs !== EXIT.fine) return inputs;
    const products = unpack();
    switch (read.what) {
      case 'selftest':
        return await drive({ ...read, products, isStub: true, before: hasAppleTests(read) ? (device) => appleTests(tools, products, device) : undefined }, ['selftest', ...selftestSelection(read), ...read.rest]);
      case 'timing':
        return await drive({ ...read, products }, ['timing', ...read.selection, ...read.rest]);
      case 'cases':
        return await cases({ ...read, products });
      case 'gallery':
        return await gallery({ ...read, products });
      default:
        return await scenarios({ ...read, products });
    }
  } catch (e) {
    if (!(e instanceof Failed)) throw e;
    console.log(`sim ${read.what}: ${e.message}`);
    return EXIT.cannotRun;
  }
}

async function main(argv) {
  if (process.platform !== 'darwin') {
    console.error(`needs macOS with Xcode ${xcodeVersion()}`);
    return EXIT.needsMacOS;
  }
  return simulate(argv);
}

run(main, import.meta.url);
