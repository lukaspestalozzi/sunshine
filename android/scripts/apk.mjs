#!/usr/bin/env node
// The checks of the built APK (ANDROID-1, ANDROID-2, design D1, D5.1), which `run.mjs build` runs
// after Gradle. Trust-critical (QA-8).
//
// - aapt2 dump badging: the application id, the name, the version 0.1.0 (100), Android 10
//   (minSdkVersion 29) and newer, targetSdkVersion 37;
// - aapt2 dump permissions: exactly the permissions of ANDROID-2 (the table of step 184, read
//   with tools/spec/list.mjs), a permission that the app defines for itself apart;
// - the APK holds the app's classes and no class of the harness (sunshine.harness).
//
// The emulator driver's update APK (change emulator-driver, L10) is the agent build with the
// version code 101: `run.mjs apks` checks it with --agent --version-code 101. An agent build holds
// the agent's and the harness's classes and is never delivered; every other check is the same.
//
// --delivered <apk> (with --agent; change emulator-driver 4.8) checks that the agent build, which
// every scenario on the emulator tests, differs from the delivered APK only by the agent:
// - it holds every class of the app's code (sunshine.*) of the delivered APK, and besides only
//   the agent's and the harness's (sunshine.agent, sunshine.harness) and those of libraries;
//   it holds every library class of the delivered APK too, so no library runs in another
//   version than delivered (app/build.gradle.kts resolves the agent's classpath consistently
//   with the release's), and the app's lockfile gives both classpaths the same version of each;
// - every resource, asset, native library and other file of the delivered APK is in it with the
//   same content. Resource ids are compared by name, since the agent's libraries shift them; of the
//   services' files the agent may add lines of kotlinx-coroutines-test (its clock, D3), before
//   the delivered ones. Not compared: the baseline profile, which lists the dex files' methods.
//   The code inside a class is not compared either: both builds compile the same sources, with the
//   same options (`initWith(release)`) and libraries;
// - its manifest (aapt2 dump xmltree) is the delivered APK's but for the application's class and
//   component factory, which are the agent's, and elements the agent adds: `queries`, and the
//   components of sunshine.agent and of AndroidX Test (androidx.test).
//
// Usage: node android/scripts/apk.mjs [--apk <file>] [--agent [--delivered <apk>]] [--version-code <n>]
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

/** The permissions of ANDROID-2: the table of the specs' one step 184 (a journey reads it on the device). */
export function expectedPermissions(listing) {
  const steps = listing.flatMap((scenario) => scenario.steps.filter((s) => s.step === 184 && Array.isArray(s.table)));
  if (steps.length !== 1) throw new Error(`the specs hold ${steps.length} steps 184 with a table; expected one`);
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

/** The classes that the dex files of an APK define, as descriptors (`Lsunshine/app/X;`). */
export function dexClasses(entries) {
  const classes = new Set();
  for (const { data } of entries) {
    const stringOffset = (i) => data.readUInt32LE(data.readUInt32LE(0x3c) + 4 * i);
    const typeString = (t) => data.readUInt32LE(data.readUInt32LE(0x44) + 4 * t);
    const defs = data.readUInt32LE(0x60);
    const defsAt = data.readUInt32LE(0x64);
    for (let n = 0; n < defs; n++) {
      let at = stringOffset(typeString(data.readUInt32LE(defsAt + 32 * n)));
      while (data[at] & 0x80) at++; // the length, ULEB128
      at++;
      const end = data.indexOf(0, at);
      classes.add(data.toString('utf8', at, end));
    }
  }
  return classes;
}

/**
 * The manifest's elements from `aapt2 dump xmltree --file AndroidManifest.xml`: a tree of
 * { tag, attrs: { name: value }, children }, attributes named as `android:name`, without line
 * numbers or the raw values.
 */
export function parseXmltree(text) {
  const root = { tag: '', attrs: {}, children: [], depth: -1 };
  const stack = [root];
  for (const line of text.split('\n')) {
    const m = /^(\s*)([EA]): (.*)$/.exec(line);
    if (!m) continue;
    const depth = m[1].length;
    if (m[2] === 'E') {
      while (stack.at(-1).depth >= depth) stack.pop();
      const element = { tag: m[3].replace(/ \(line=\d+\)$/, ''), attrs: {}, children: [], depth };
      stack.at(-1).children.push(element);
      stack.push(element);
    } else {
      const a = /^(.*?)(?:\(0x[0-9a-f]+\))?=(.*?)(?: \(Raw: .*\))?$/.exec(m[3]);
      if (a) stack.at(-1).attrs[a[1].replace('http://schemas.android.com/apk/res/android:', 'android:')] = a[2];
    }
  }
  return root.children;
}

const unquote = (v) => (v ?? '').replace(/^"(.*)"$/, '$1');
const keyOf = (e) => `${e.tag}${JSON.stringify(Object.entries(e.attrs).sort())}[${e.children.map(keyOf).sort().join(',')}]`;
const labelOf = (e) => `${e.tag}${e.attrs['android:name'] ? ` ${unquote(e.attrs['android:name'])}` : ''}`;
/** Elements that the agent may add to the manifest. */
const agentAdds = (e) => e.tag === 'queries' || /^(sunshine\.agent|androidx\.test)\./.test(unquote(e.attrs['android:name']));
/** The application's attributes that the agent replaces with classes of its own. */
const AGENT_ATTRS = new Set(['android:name', 'android:appComponentFactory']);

function compareElements(delivered, agent, where, findings) {
  for (const name of new Set([...Object.keys(delivered.attrs), ...Object.keys(agent.attrs)])) {
    if (delivered.attrs[name] === agent.attrs[name]) continue;
    if (delivered.tag === 'application' && AGENT_ATTRS.has(name) && unquote(agent.attrs[name]).startsWith('sunshine.agent.')) continue;
    findings.push(`the agent build's manifest has ${where} ${name}=${agent.attrs[name] ?? '(none)'}, the delivered APK's ${delivered.attrs[name] ?? '(none)'}`);
  }
  const left = [...agent.children];
  const unmatched = [];
  for (const d of delivered.children) {
    const i = left.findIndex((a) => keyOf(a) === keyOf(d));
    if (i >= 0) left.splice(i, 1);
    else unmatched.push(d);
  }
  for (const d of unmatched) {
    // The same element: the same tag and name; the application's name is the agent's.
    const i = left.findIndex((a) => a.tag === d.tag && (d.tag === 'application' || a.attrs['android:name'] === d.attrs['android:name']));
    if (i < 0) {
      findings.push(`the agent build's manifest lacks ${where} > ${labelOf(d)}`);
      continue;
    }
    compareElements(d, left[i], `${where} > ${labelOf(d)}`, findings);
    left.splice(i, 1);
  }
  for (const a of left) if (!agentAdds(a)) findings.push(`the agent build's manifest adds ${where} > ${labelOf(a)}, which is not the agent's`);
}

/** The resources of `aapt2 dump resources` by name (`style/AppTheme`), with ids in their values replaced by names, and the names by id. */
export function parseResources(text) {
  const names = new Map([...text.matchAll(/^ *resource (0x[0-9a-f]{8}) (\S+)/gm)].map((m) => [m[1], m[2]]));
  const resources = new Map();
  let values = null;
  for (const line of text.split('\n')) {
    const m = /^ *resource 0x[0-9a-f]{8} (\S+)(.*)$/.exec(line);
    if (m) {
      values = [m[2]];
      resources.set(m[1], values);
    } else if (/^ *(type|Package|Binary)\b/.test(line)) values = null;
    else if (values !== null) values.push(byName(line, names));
  }
  return { names, resources: new Map([...resources].map(([name, lines]) => [name, lines.join('\n')])) };
}

/** [text] with each of the app's resource ids replaced by the resource's name. */
const byName = (text, names) => text.replace(/0x7f[0-9a-f]{6}/g, (id) => names.get(id) ?? id);

/** The entries of an APK whose content [contentDifference] compares: not the code, the manifest and the resource table (compared apart), nor the baseline profile. */
export const comparedEntry = (name) => !/^(classes\d*\.dex|AndroidManifest\.xml|resources\.arsc|assets\/dexopt\/.*)$/.test(name);

/**
 * The findings of the agent build's files and resources against the delivered APK's. Each side has
 * its `entries` (name to content), its `table` ([parseResources]) and `xml(name)`, the dump of a
 * compiled XML file.
 */
export function contentDifference({ delivered, agent }) {
  const findings = [];
  const other = [];
  for (const [name, data] of delivered.entries) {
    const mine = agent.entries.get(name);
    if (mine === undefined) other.push(`${name} (missing)`);
    else if (data.equals(mine)) continue;
    else if (name.startsWith('META-INF/services/')) {
      const lines = (b) => b.toString('utf8').split('\n').filter((l) => l.trim() !== '');
      const kept = lines(mine).filter((l) => !l.startsWith('kotlinx.coroutines.test.'));
      if (kept.join('\n') !== lines(data).join('\n')) other.push(name);
    } else if (/^res\/.*\.xml$/.test(name)) {
      if (byName(delivered.xml(name), delivered.table.names) !== byName(agent.xml(name), agent.table.names)) other.push(name);
    } else other.push(name);
  }
  if (other.length > 0) findings.push(`the agent build lacks or changes ${other.length} files of the delivered APK: ${other.slice(0, 5).join(', ')}`);
  const changed = [...delivered.table.resources].filter(([name, values]) => agent.table.resources.get(name) !== values).map(([name]) => name);
  if (changed.length > 0) findings.push(`the agent build lacks or changes ${changed.length} resources of the delivered APK: ${changed.slice(0, 5).join(', ')}`);
  return findings;
}

/** The findings of the app's lockfile: every library of the delivered app is on the agent's classpath, in that version only. */
export function lockDifference(text) {
  const versions = { agentRuntimeClasspath: new Map(), releaseRuntimeClasspath: new Map() };
  for (const line of text.split('\n')) {
    const m = /^([^#:]+:[^:]+):([^=]+)=(.*)$/.exec(line);
    if (!m) continue;
    for (const [classpath, of] of Object.entries(versions)) if (m[3].split(',').includes(classpath)) of.set(m[1], m[2]);
  }
  const delivered = versions.releaseRuntimeClasspath;
  if (delivered.size === 0) return ["the app's lockfile names no library of releaseRuntimeClasspath"];
  const skew = [...delivered].filter(([name, version]) => versions.agentRuntimeClasspath.get(name) !== version);
  return skew.length === 0 ? [] : [`the agent build has ${skew.length} libraries in another version than delivered: ${skew.slice(0, 5).map(([n, v]) => `${n} ${versions.agentRuntimeClasspath.get(n) ?? 'none'} instead of ${v}`).join(', ')}`];
}

/** The findings of the agent build's classes and manifest against the delivered APK's: [] when they differ only by the agent. */
export function agentDifference({ delivered, agent }) {
  const findings = [];
  const missing = [...delivered.classes].filter((c) => !agent.classes.has(c) && c.startsWith('Lsunshine/'));
  if (missing.length > 0) findings.push(`the agent build lacks ${missing.length} classes of the app's code: ${missing.slice(0, 5).join(', ')}`);
  const foreign = [...agent.classes].filter((c) => !delivered.classes.has(c) && c.startsWith('Lsunshine/') && !/^Lsunshine\/(agent|harness)\//.test(c));
  const libraries = [...delivered.classes].filter((c) => !agent.classes.has(c) && !c.startsWith('Lsunshine/'));
  if (libraries.length > 0) findings.push(`the agent build lacks ${libraries.length} library classes of the delivered APK (a library in another version): ${libraries.slice(0, 5).join(', ')}`);
  if (foreign.length > 0) findings.push(`the agent build holds ${foreign.length} classes of sunshine that are neither the delivered APK's nor the agent's or the harness's: ${foreign.slice(0, 5).join(', ')}`);
  compareElements({ tag: 'manifest file', attrs: {}, children: delivered.manifest }, { tag: 'manifest file', attrs: {}, children: agent.manifest }, 'AndroidManifest.xml', findings);
  return findings;
}

function main(argv) {
  let apk = DEFAULT_APK;
  let versionCode = EXPECTED.versionCode;
  let agent = false;
  let delivered = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--apk' && argv[i + 1]) apk = path.resolve(argv[++i]);
    else if (argv[i] === '--delivered' && argv[i + 1]) delivered = path.resolve(argv[++i]);
    else if (argv[i] === '--version-code' && /^\d+$/.test(argv[i + 1] ?? '')) versionCode = argv[++i];
    else if (argv[i] === '--agent') agent = true;
    else {
      console.error(`usage error: unknown option ${argv[i]}\nusage: node android/scripts/apk.mjs [--apk <file>] [--agent [--delivered <apk>]] [--version-code <n>]`);
      return 2;
    }
  }
  if (delivered !== null && !agent) {
    console.error('usage error: --delivered compares an agent build with the delivered APK: it needs --agent');
    return 2;
  }
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '/opt/android-sdk';
  const aapt2 = aapt2Of(sdk);
  for (const file of delivered === null ? [apk] : [apk, delivered]) {
    if (!existsSync(file)) {
      console.error(`no APK at ${path.relative(ROOT, file)}: run \`node android/scripts/run.mjs build\``);
      return 2;
    }
  }
  if (aapt2 === null) {
    console.error(`no aapt2 in ${sdk}/build-tools/`);
    return 2;
  }
  const badgingText = execFileSync(aapt2, ['dump', 'badging', apk], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const permissionsText = execFileSync(aapt2, ['dump', 'permissions', apk], { encoding: 'utf8' });
  const listing = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'tools/spec/list.mjs'), '--platform', 'android'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  const badging = parseBadging(badgingText);
  const permissions = parsePermissions(permissionsText);
  const findings = check({ badging, permissions, expected: expectedPermissions(listing), dex: dexOf(apk), versionCode, agent });
  if (delivered !== null) {
    const dump = (...args) => execFileSync(aapt2, ['dump', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const read = (file) => ({
      classes: dexClasses(zipEntries(readFileSync(file), (name) => /^classes\d*\.dex$/.test(name))),
      entries: new Map(zipEntries(readFileSync(file), comparedEntry).map((e) => [e.name, e.data])),
      table: parseResources(dump('resources', file)),
      xml: (name) => dump('xmltree', '--file', name, file),
      manifest: parseXmltree(execFileSync(aapt2, ['dump', 'xmltree', '--file', 'AndroidManifest.xml', file], { encoding: 'utf8', maxBuffer: 1 << 26 })),
    });
    const pair = { delivered: read(delivered), agent: read(apk) };
    findings.push(...agentDifference(pair), ...contentDifference(pair), ...lockDifference(readFileSync(path.join(ROOT, 'android/app/gradle.lockfile'), 'utf8')));
  }
  console.log(`${path.relative(ROOT, apk)} (${aapt2})`);
  console.log(`  package ${badging.packageName}, label ${badging.label}, version ${badging.versionName} (${badging.versionCode}), minSdkVersion ${badging.minSdkVersion}, targetSdkVersion ${badging.targetSdkVersion}`);
  console.log(`  permissions: ${permissions.requested.join(', ')}`);
  if (permissions.defined.length > 0) console.log(`  defined by the app: ${permissions.defined.join(', ')}`);
  if (findings.length > 0) {
    for (const f of findings) console.log(`FAIL ${f}`);
    return 1;
  }
  const kind = agent ? (delivered === null ? 'the agent build' : `the agent build, which differs from ${path.relative(ROOT, delivered)} only by the agent`) : 'no harness';
  console.log(`The APK's checks passed: identity, version, Android 10 and newer, the permissions of ANDROID-2, ${kind}.`);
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
