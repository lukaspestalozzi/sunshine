#!/usr/bin/env node
// Builds the iPhone app for the simulator, checks the delivered app and packs what the simulator's
// jobs need (design D2, D7.1). macOS only; `node ios/scripts/run.mjs app` starts it. Trust-critical
// (QA-8).
//
//   node ios/scripts/app.mjs [--delivered]
//
//   --delivered  only the delivered app, checked but not packed (`run.mjs run`)
//
// It generates ios/Sunshine.xcodeproj, builds both apps, Hands and the XCTests of ios/Apple with the
// configuration Release, builds the driver for this Mac, and writes to ios/build/products/:
//   Sunshine-simulator.zip   the delivered app, for any Mac's simulator (ios/README.md)
//   test-products.tar        the harness app, Hands with its .xctestrun, the XCTests, the driver;
//                            a tar, because an artifact of GitHub loses the files' modes. With the
//                            job `timing` in ios/harness/ci.json also the test program for the
//                            simulator, which runs the cases there (`sim cases`)
// The whole output of each build is in ios/build/logs/.
//
// Exit codes: 0 fine; 1 a build or a check failed; 2 the command could not run; 3 it needs macOS.

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_ROOT, parseArgs, run } from '../../tools/spec/lib/cli.mjs';
import { readPlan } from './ci-plan.mjs';
import { EXIT, jobs, xcodegen, xcodeVersion } from './run.mjs';

const IOS = path.join(DEFAULT_ROOT, 'ios');
const BUILD = path.join(IOS, 'build');
export const PRODUCTS = path.join(BUILD, 'products');
const DERIVED = path.join(BUILD, 'DerivedData');
export const BUILT = path.join(DERIVED, 'Build', 'Products', 'Release-iphonesimulator');

// --- the checks of the delivered app ---------------------------------------------------------

/** APPLE-2's purpose text. */
const PURPOSE = 'Sunshine shows where you are on the map and can move the map there.';
const ORIENTATIONS = 4;

/** The app's identity as Sources/SunshineData/Identity.swift has it: { name, version, bundleID }. */
export function identity(source) {
  const value = (name) => new RegExp(`static let ${name} = "([^"]*)"`).exec(source)?.[1];
  return { name: value('name'), version: value('version'), bundleID: value('bundleID') };
}

/** What is wrong with the `Info.plist` of an app, as an object; empty when nothing is. */
export function checkInfo(info, wanted) {
  const findings = [];
  const same = (key, value) => {
    if (JSON.stringify(info[key]) !== JSON.stringify(value)) findings.push(`Info.plist: ${key} is ${JSON.stringify(info[key])}, not ${JSON.stringify(value)}`);
  };
  same('CFBundleIdentifier', wanted.bundleID);
  same('CFBundleName', wanted.name);
  same('CFBundleDisplayName', wanted.name);
  same('CFBundleShortVersionString', wanted.version);
  same('CFBundleVersion', '100');
  same('MinimumOSVersion', '26.0');
  same('UIDeviceFamily', [1, 2]);
  same('ITSAppUsesNonExemptEncryption', false);
  same('UIBackgroundModes', ['processing']);
  same('NSLocationWhenInUseUsageDescription', PURPOSE);
  if (info.UIApplicationSceneManifest?.UIApplicationSupportsMultipleScenes !== false) findings.push('Info.plist: multiple scenes are not off');
  for (const key of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) {
    if (info[key]?.length !== ORIENTATIONS) findings.push(`Info.plist: ${key} does not have every orientation (APPLE-1)`);
  }
  for (const key of Object.keys(info)) {
    // Step 204: access while in use alone. No question for anything else (PRIVACY-1).
    if (/UsageDescription$/.test(key) && key !== 'NSLocationWhenInUseUsageDescription') findings.push(`Info.plist: ${key}: the app asks for nothing but the location while in use`);
    if (key === 'UIRequiresFullScreen') findings.push('Info.plist: UIRequiresFullScreen: the iPad has every window');
  }
  return findings;
}

/** What only the test build may hold (design D2). */
const TEST_ONLY = ['SunshineAgent', 'SunshineHarness', 'WebPEncode'];

/**
 * What is wrong with the symbols of the delivered binary, `nm`'s output. `control`: those of the
 * harness app, which must hold the agent: else the names are not in the output at all, and their
 * absence in the delivered app says nothing.
 */
export function checkSymbols(delivered, control) {
  const findings = TEST_ONLY.filter((name) => delivered.includes(name)).map((name) => `the delivered binary holds symbols of ${name}`);
  if (!delivered.includes('SunshineCore')) findings.push('the symbols of the delivered binary cannot be read: none of SunshineCore');
  if (!control.includes('SunshineAgent')) findings.push('the check proves nothing: the harness app shows no symbol of SunshineAgent');
  return findings;
}

/** The files of the bundle that the app needs. */
export const checkFiles = (names) => ['licences.json', 'PrivacyInfo.xcprivacy', 'Assets.car'].filter((n) => !names.includes(n)).map((n) => `the bundle has no ${n}`);

/** The lines of an xcodebuild log that say what is wrong, each once. */
export const errorsOf = (log) => [...new Set(log.split('\n').filter((l) => /(?:^|\s)(?:fatal )?error:|^ld: |^Undefined symbol|BUILD FAILED|TEST BUILD FAILED/.test(l)).map((l) => l.trim()))];

// --- running ---------------------------------------------------------------------------------

class Failed extends Error {}

/** Runs a command with its output in ios/build/logs/<log>; throws with its errors when it fails. */
function must(argv, { cwd = DEFAULT_ROOT, log = null } = {}) {
  console.log(`$ ${argv.join(' ')}${log ? `  > ios/build/logs/${log}` : ''}`);
  const start = Date.now();
  const r = spawnSync(argv[0], argv.slice(1), { cwd, encoding: 'utf8', maxBuffer: 1 << 30 });
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? r.error.message : ''}`;
  if (log) {
    mkdirSync(path.join(BUILD, 'logs'), { recursive: true });
    writeFileSync(path.join(BUILD, 'logs', log), output);
  }
  if (r.status !== 0) {
    const errors = errorsOf(output);
    console.log(errors.length > 0 ? errors.slice(0, 200).join('\n') : output.split('\n').slice(-60).join('\n'));
    throw new Failed(`${argv[0]} ended with ${r.status ?? r.signal} after ${Math.round((Date.now() - start) / 1000)} s`);
  }
  console.log(`  ${Math.round((Date.now() - start) / 1000)} s`);
  return r.stdout;
}

/** The simulator runs programs of the Mac's own architecture, so everything is built for that one. */
const ARCH = process.arch === 'x64' ? 'x86_64' : 'arm64';

const xcodebuild = (action, scheme) => must([
  'xcodebuild', action, '-project', 'ios/Sunshine.xcodeproj', '-scheme', scheme, '-configuration', 'Release',
  '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', DERIVED, `ARCHS=${ARCH}`, 'CODE_SIGNING_ALLOWED=NO',
], { log: `xcodebuild-${scheme}.log` });

const infoOf = (app) => JSON.parse(must(['plutil', '-convert', 'json', '-o', '-', path.join(app, 'Info.plist')]));
const symbolsOf = (app) => must(['nm', path.join(app, path.basename(app, '.app'))]);

function checkBundles() {
  const wanted = identity(readFileSync(path.join(IOS, 'Sources', 'SunshineData', 'Identity.swift'), 'utf8'));
  const [delivered, harness] = ['Sunshine.app', 'SunshineHarnessApp.app'].map((n) => path.join(BUILT, n));
  const findings = [
    ...checkInfo(infoOf(delivered), wanted),
    ...checkInfo(infoOf(harness), wanted).map((f) => `harness app: ${f}`),
    ...checkSymbols(symbolsOf(delivered), symbolsOf(harness)),
    ...checkFiles(readdirSync(delivered)),
  ];
  for (const f of findings) console.log(`FAIL ${f}`);
  if (findings.length > 0) throw new Failed(`${findings.length} findings in the delivered app`);
  console.log('ok   the delivered app: its identity and keys, no symbol of the test build, its files');
}

/** Builds the test program for this Mac, or with a triple for the simulator; gives its path. */
function program(extra, log) {
  const argv = ['swift', 'build', '-c', 'release', '--product', 'sunshine-test', ...extra];
  must([...argv, '--jobs', jobs({ SUNSHINE_JOBS: process.env.SUNSHINE_JOBS ?? '3' })], { cwd: IOS, log });
  return path.join(must([...argv, '--show-bin-path'], { cwd: IOS }).trim(), 'sunshine-test');
}

/** For `simctl spawn`, which runs a program in the simulator (design D10). */
function casesProgram() {
  const sdk = must(['xcrun', '--sdk', 'iphonesimulator', '--show-sdk-path']).trim();
  return program(['--triple', `${ARCH}-apple-ios26.0-simulator`, '--sdk', sdk, '--scratch-path', path.join(BUILD, 'simulator')], 'swift-simulator.log');
}

function pack(withCases) {
  const out = path.join(PRODUCTS, 'test');
  rmSync(PRODUCTS, { recursive: true, force: true });
  mkdirSync(path.join(out, 'Release-iphonesimulator'), { recursive: true });
  // Not the delivered app: its bundle identifier is the harness app's.
  for (const name of ['SunshineHarnessApp.app', 'Hands-Runner.app', 'SunshineAppleTests.xctest']) {
    if (!existsSync(path.join(BUILT, name))) throw new Failed(`the build made no ${name}`);
    cpSync(path.join(BUILT, name), path.join(out, 'Release-iphonesimulator', name), { recursive: true, verbatimSymlinks: true });
  }
  const run = readdirSync(path.dirname(BUILT)).find((n) => n.endsWith('.xctestrun'));
  if (!run) throw new Failed('the build made no .xctestrun');
  cpSync(path.join(path.dirname(BUILT), run), path.join(out, 'Harness.xctestrun'));
  cpSync(program([], 'swift-driver.log'), path.join(out, 'sunshine-test'));
  if (withCases) cpSync(casesProgram(), path.join(out, 'sunshine-test-simulator'));
  must(['tar', '-cf', path.join(PRODUCTS, 'test-products.tar'), '-C', PRODUCTS, 'test']);
  must(['ditto', '-c', '-k', '--keepParent', path.join(BUILT, 'Sunshine.app'), path.join(PRODUCTS, 'Sunshine-simulator.zip')]);
}

async function main(argv) {
  const args = parseArgs(argv, { flags: ['delivered'] });
  if (process.platform !== 'darwin') {
    console.error(`needs macOS with Xcode ${xcodeVersion()}`);
    return EXIT.needsMacOS;
  }
  try {
    must([xcodegen(), 'generate', '--spec', 'project.yml'], { cwd: IOS });
    if (args.delivered) {
      xcodebuild('build', 'Sunshine');
      return EXIT.fine;
    }
    // Both before the checks, so that one round shows the errors of both apps.
    const failures = [];
    for (const [action, scheme] of [['build', 'Sunshine'], ['build-for-testing', 'Harness']]) {
      try {
        xcodebuild(action, scheme);
      } catch (e) {
        if (!(e instanceof Failed)) throw e;
        failures.push(`${scheme}: ${e.message}`);
      }
    }
    if (failures.length > 0) throw new Failed(failures.join('; '));
    checkBundles();
    pack(readPlan().includes('timing'));
  } catch (e) {
    if (!(e instanceof Failed)) throw e;
    console.log(`app: FAILED: ${e.message}`);
    return EXIT.failed;
  }
  console.log(`app: complete: ${path.relative(DEFAULT_ROOT, PRODUCTS)}/`);
  return EXIT.fine;
}

run(main, import.meta.url);
