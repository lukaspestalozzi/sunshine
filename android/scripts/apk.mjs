#!/usr/bin/env node
// The checks of the built APK (ANDROID-1, ANDROID-2, design D1, D5.1), which `run.mjs build` runs
// after Gradle. Trust-critical (QA-8).
//
// - aapt2 dump badging: the application id, the name, the version 0.1.0 (100), Android 10
//   (minSdkVersion 29) and newer, targetSdkVersion 37;
// - aapt2 dump permissions: exactly the permissions of the scenario of ANDROID-2 (step 184, read
//   with tools/spec/list.mjs), a permission that the app defines for itself apart;
// - the APK holds the app's classes and no class of the harness (sunshine.harness).
//
// The emulator driver's update APK (change emulator-driver, L10) is the agent build with the
// version code 101: `run.mjs apks` checks it with --agent --version-code 101. An agent build holds
// the agent's and the harness's classes and is never delivered; every other check is the same.
//
// Usage: node android/scripts/apk.mjs [--apk <file>] [--agent] [--version-code <n>]
// Exit codes: 0 every check passed; 1 a check failed; 2 the checks could not run.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ANDROID = path.resolve(HERE, '..');
const ROOT = path.resolve(ANDROID, '..');
export const DEFAULT_APK = path.join(ANDROID, 'app/build/outputs/apk/release/app-release.apk');

/** What ANDROID-1 and design D1 and D8 1 fix for this generation. */
export const EXPECTED = {
  packageName: 'com.sunshine.app',
  label: 'Sunshine',
  versionName: '0.1.0',
  versionCode: '100',
  minSdkVersion: '29',
  targetSdkVersion: '37',
};

/** The newest aapt2 of the SDK's build tools, or null. */
export function aapt2Of(sdk) {
  const dir = path.join(sdk, 'build-tools');
  if (!existsSync(dir)) return null;
  const versions = readdirSync(dir).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  for (const v of versions) {
    const file = path.join(dir, v, 'aapt2');
    if (existsSync(file)) return file;
  }
  return null;
}

/** The permissions of the scenario of ANDROID-2: the table of its step 184. */
export function expectedPermissions(listing) {
  const steps = listing.flatMap((scenario) => scenario.steps.filter((s) => s.step === 184 && Array.isArray(s.table)));
  if (steps.length !== 1) throw new Error(`ANDROID-2 holds ${steps.length} steps 184 with a table; expected one`);
  const [header, ...rows] = steps[0].table;
  if (header.length !== 1 || header[0] !== 'permission') throw new Error(`the table of step 184 has the header ${JSON.stringify(header)}`);
  return rows.map((r) => r[0]);
}

/** From `aapt2 dump permissions`: the requested permissions and the ones the app defines. */
export function parsePermissions(text) {
  const requested = [];
  const defined = [];
  for (const line of text.split('\n')) {
    const use = line.match(/^uses-permission(?:-sdk-23)?: name='([^']+)'/);
    if (use) requested.push(use[1]);
    const own = line.match(/^permission: (\S+)/);
    if (own) defined.push(own[1]);
  }
  return { requested, defined };
}

/** From `aapt2 dump badging`: the package, version, SDK levels and label. */
export function parseBadging(text) {
  const value = (re) => text.match(re)?.[1] ?? null;
  return {
    packageName: value(/^package: name='([^']*)'/m),
    versionCode: value(/^package: .*\bversionCode='([^']*)'/m),
    versionName: value(/^package: .*\bversionName='([^']*)'/m),
    minSdkVersion: value(/^(?:minSdkVersion|sdkVersion):'([^']*)'/m),
    targetSdkVersion: value(/^targetSdkVersion:'([^']*)'/m),
    label: value(/^application-label:'([^']*)'/m),
  };
}

/** The entries of a ZIP file whose names match, inflated: [{ name, data }]. */
export function zipEntries(buffer, match) {
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a ZIP file (no end of central directory)');
  const count = buffer.readUInt16LE(eocd + 10);
  let at = buffer.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buffer.readUInt32LE(at) !== 0x02014b50) throw new Error('a broken central directory');
    const method = buffer.readUInt16LE(at + 10);
    const size = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (!match(name)) continue;
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const raw = buffer.subarray(start, start + size);
    if (method === 0) entries.push({ name, data: raw });
    else if (method === 8) entries.push({ name, data: inflateRawSync(raw) });
    else throw new Error(`${name}: compression method ${method}`);
  }
  return entries;
}

/** The findings of the checks: [] when every check passed. */
export function check({ badging, permissions, expected, dex, versionCode = EXPECTED.versionCode, agent = false }) {
  const findings = [];
  for (const [key, want] of Object.entries({ ...EXPECTED, versionCode })) {
    if (badging[key] !== want) findings.push(`${key} is ${badging[key] === null ? 'missing' : `'${badging[key]}'`}, expected '${want}' (ANDROID-1)`);
  }
  const own = new Set(permissions.defined.filter((p) => p.startsWith(`${EXPECTED.packageName}.`)));
  const requested = permissions.requested.filter((p) => !own.has(p));
  const missing = expected.filter((p) => !requested.includes(p));
  const extra = requested.filter((p) => !expected.includes(p));
  if (missing.length > 0) findings.push(`the APK lacks the permissions ${missing.join(', ')} (ANDROID-2)`);
  if (extra.length > 0) findings.push(`the APK requests permissions that ANDROID-2 does not give: ${extra.join(', ')}`);
  if (new Set(requested).size !== requested.length) findings.push(`the APK requests a permission twice: ${requested.join(', ')}`);
  if (dex !== undefined) {
    if (dex.files === 0) findings.push('the APK holds no classes*.dex');
    if (!dex.app) findings.push('the APK lacks the class sunshine.app.SunshineApplication');
    if (agent) {
      if (!dex.agent) findings.push('the agent build lacks the classes of the agent (sunshine.agent)');
    } else {
      if (dex.harness) findings.push('the APK holds classes of the harness (sunshine.harness): the harness is test code (D5.1)');
      if (dex.agent) findings.push('the APK holds classes of the agent (sunshine.agent): the agent build is never delivered (change emulator-driver)');
    }
  }
  return findings;
}

/** What the dex files of an APK say about the app's and the harness's classes. */
export function dexOf(apk) {
  const entries = zipEntries(readFileSync(apk), (name) => /^classes\d*\.dex$/.test(name));
  const has = (needle) => entries.some((e) => e.data.includes(needle));
  return { files: entries.length, app: has('Lsunshine/app/SunshineApplication;'), harness: has('Lsunshine/harness/'), agent: has('Lsunshine/agent/') };
}

function main(argv) {
  let apk = DEFAULT_APK;
  let versionCode = EXPECTED.versionCode;
  let agent = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--apk' && argv[i + 1]) apk = path.resolve(argv[++i]);
    else if (argv[i] === '--version-code' && /^\d+$/.test(argv[i + 1] ?? '')) versionCode = argv[++i];
    else if (argv[i] === '--agent') agent = true;
    else {
      console.error(`usage error: unknown option ${argv[i]}\nusage: node android/scripts/apk.mjs [--apk <file>] [--agent] [--version-code <n>]`);
      return 2;
    }
  }
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '/opt/android-sdk';
  const aapt2 = aapt2Of(sdk);
  if (!existsSync(apk)) {
    console.error(`no APK at ${path.relative(ROOT, apk)}: run \`node android/scripts/run.mjs build\``);
    return 2;
  }
  if (aapt2 === null) {
    console.error(`no aapt2 in ${sdk}/build-tools/`);
    return 2;
  }
  const badgingText = execFileSync(aapt2, ['dump', 'badging', apk], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const permissionsText = execFileSync(aapt2, ['dump', 'permissions', apk], { encoding: 'utf8' });
  const listing = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'tools/spec/list.mjs'), '--platform', 'android', '--rule', 'ANDROID-2'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  const badging = parseBadging(badgingText);
  const permissions = parsePermissions(permissionsText);
  const findings = check({ badging, permissions, expected: expectedPermissions(listing), dex: dexOf(apk), versionCode, agent });
  console.log(`${path.relative(ROOT, apk)} (${aapt2})`);
  console.log(`  package ${badging.packageName}, label ${badging.label}, version ${badging.versionName} (${badging.versionCode}), minSdkVersion ${badging.minSdkVersion}, targetSdkVersion ${badging.targetSdkVersion}`);
  console.log(`  permissions: ${permissions.requested.join(', ')}`);
  if (permissions.defined.length > 0) console.log(`  defined by the app: ${permissions.defined.join(', ')}`);
  if (findings.length > 0) {
    for (const f of findings) console.log(`FAIL ${f}`);
    return 1;
  }
  console.log(`The APK's checks passed: identity, version, Android 10 and newer, the permissions of ANDROID-2, ${agent ? 'the agent build' : 'no harness'}.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error(`the APK's checks could not run: ${e.message}`);
    process.exitCode = 2;
  }
}
