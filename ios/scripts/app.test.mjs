// The tests of app.mjs: its checks of the delivered app, and that ios/project.yml gives the app the
// identity of the code.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { beside, checkFiles, checkInfo, checkSymbols, errorsOf, identity } from './app.mjs';

const read = (name) => readFileSync(path.join(DEFAULT_ROOT, 'ios', name), 'utf8');
const wanted = { name: 'Sunshine', version: '0.1.0', bundleID: 'com.sunshine.app' };
const every = ['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight'].map((o) => `UIInterfaceOrientation${o}`);
const good = {
  CFBundleIdentifier: 'com.sunshine.app',
  CFBundleName: 'Sunshine',
  CFBundleDisplayName: 'Sunshine',
  CFBundleShortVersionString: '0.1.0',
  CFBundleVersion: '100',
  MinimumOSVersion: '26.0',
  UIDeviceFamily: [1, 2],
  ITSAppUsesNonExemptEncryption: false,
  UIBackgroundModes: ['processing'],
  BGTaskSchedulerPermittedIdentifiers: ['com.sunshine.app.download.*'],
  NSUserActivityTypes: ['com.sunshine.app.state'],
  NSLocationWhenInUseUsageDescription: 'Sunshine shows where you are on the map and can move the map there.',
  UIApplicationSceneManifest: { UIApplicationSupportsMultipleScenes: false },
  UISupportedInterfaceOrientations: every,
  'UISupportedInterfaceOrientations~ipad': every,
};

test('the project has the identity of the code', () => {
  const code = identity(read('Sources/SunshineData/Identity.swift'));
  assert.deepEqual(code, wanted);
  const project = read('project.yml');
  const line = (l) => assert.ok(project.split('\n').some((x) => x.trim() === l), `ios/project.yml has no line "${l}"`);
  line(`name: ${code.name}`);
  line(`CFBundleName: ${code.name}`);
  line(`CFBundleDisplayName: ${code.name}`);
  line(`MARKETING_VERSION: ${code.version}`);
  line(`PRODUCT_BUNDLE_IDENTIFIER: ${code.bundleID}`);
  line(`NSLocationWhenInUseUsageDescription: ${good.NSLocationWhenInUseUsageDescription}`);
});

// APPLE-1 lets the product owner name another bundle identifier, and the system refuses a task whose name
// does not begin with it.
test('the names of the background task and of the saved state follow the bundle identifier', () => {
  const project = read('project.yml').split('\n').map((x) => x.trim());
  assert.ok(project.includes('BGTaskSchedulerPermittedIdentifiers: ["$(PRODUCT_BUNDLE_IDENTIFIER).download.*"]'));
  assert.ok(project.includes('NSUserActivityTypes: ["$(PRODUCT_BUNDLE_IDENTIFIER).state"]'));
  assert.equal(project.filter((x) => /com\.sunshine\.app(?!le)/.test(x)).join(), 'PRODUCT_BUNDLE_IDENTIFIER: com.sunshine.app');
  const code = (name) => read(`Apple/Sources/SunshineApple/${name}.swift`);
  assert.match(code('BundleName'), /Bundle\.main\.bundleIdentifier/);
  assert.match(code('DeviceBackgroundWork'), / = bundleName\("download\."\)\n/);
  assert.match(code('SceneActivity'), / = bundleName\("state"\)\n/);
  for (const name of ['DeviceBackgroundWork', 'SceneActivity']) assert.doesNotMatch(code(name), /com\.sunshine/);
  // Another identifier takes both along.
  const other = { ...good, CFBundleIdentifier: 'org.example.sun' };
  assert.equal(checkInfo(other, { ...wanted, bundleID: 'org.example.sun' }).length, 2);
});

test('accepts the wanted Info.plist and finds each thing that is wrong', () => {
  assert.deepEqual(checkInfo(good, wanted), []);
  const finds = (change, pattern) => {
    const findings = checkInfo({ ...good, ...change }, wanted);
    assert.equal(findings.length, 1, findings.join('\n'));
    assert.match(findings[0], pattern);
  };
  finds({ CFBundleIdentifier: 'com.example' }, /CFBundleIdentifier is "com.example", not "com.sunshine.app"/);
  finds({ CFBundleShortVersionString: undefined }, /CFBundleShortVersionString is undefined/);
  finds({ MinimumOSVersion: '27.0' }, /MinimumOSVersion/);
  finds({ UIDeviceFamily: [1] }, /UIDeviceFamily/);
  finds({ UIBackgroundModes: ['processing', 'location'] }, /UIBackgroundModes/);
  finds({ BGTaskSchedulerPermittedIdentifiers: ['org.example.download.*'] }, /BGTaskSchedulerPermittedIdentifiers/);
  finds({ NSUserActivityTypes: undefined }, /NSUserActivityTypes/);
  finds({ NSLocationAlwaysAndWhenInUseUsageDescription: 'x' }, /asks for nothing but/);
  finds({ NSCameraUsageDescription: 'x' }, /NSCameraUsageDescription/);
  finds({ UISupportedInterfaceOrientations: every.slice(1) }, /every orientation/);
  finds({ UIRequiresFullScreen: true }, /UIRequiresFullScreen/);
  finds({ UIApplicationSceneManifest: { UIApplicationSupportsMultipleScenes: true } }, /multiple scenes/);
});

test('finds the test build in the delivered binary, and a check that proves nothing', () => {
  const app = '0001 T _$s12SunshineCore3Sun\n';
  const harness = `${app}0002 T _$s13SunshineAgent4Side\n`;
  assert.deepEqual(checkSymbols(app, harness), []);
  assert.match(checkSymbols(harness, harness)[0], /symbols of SunshineAgent/);
  assert.match(checkSymbols(`${app} _WebPEncodeRGBA`, harness)[0], /WebPEncode/);
  assert.match(checkSymbols('', harness)[0], /cannot be read/);
  assert.match(checkSymbols(app, app)[0], /proves nothing/);
});

test('finds a missing file of the bundle', () => {
  assert.deepEqual(checkFiles(['Assets.car', 'PrivacyInfo.xcprivacy', 'Sunshine', 'licences.json']), []);
  assert.deepEqual(checkFiles(['Assets.car', 'PrivacyInfo.xcprivacy']), ['the bundle has no licences.json']);
});

test('gives the errors of a build once each', () => {
  const log = [
    'CompileSwift normal arm64',
    '/a/B.swift:3:4: error: cannot find x in scope',
    '/a/B.swift:3:4: error: cannot find x in scope',
    '/a/B.swift:9:1: warning: unused',
    'ld: framework not found X',
    '** BUILD FAILED **',
  ].join('\n');
  assert.deepEqual(errorsOf(log), ['/a/B.swift:3:4: error: cannot find x in scope', 'ld: framework not found X', '** BUILD FAILED **']);
});

test('a build beside the others keeps its log and tells its failure when it is waited for', async (t) => {
  const logs = mkdtempSync(path.join(tmpdir(), 'app-test-'));
  t.after(() => rmSync(logs, { recursive: true, force: true }));
  const start = (code, log) => beside([process.execPath, '-e', code], { cwd: logs, log, logs });
  const fine = start('console.log("built")', 'fine.log');
  const failed = start('console.error("/a/B.swift:3:4: error: no x"); process.exit(1)', 'failed.log');
  const missing = beside([path.join(logs, 'no-such-program')], { cwd: logs, log: 'missing.log', logs });
  await fine();
  assert.equal(readFileSync(path.join(logs, 'fine.log'), 'utf8'), 'built\n');
  await assert.rejects(failed(), /ended with 1 after/);
  assert.equal(readFileSync(path.join(logs, 'failed.log'), 'utf8'), '/a/B.swift:3:4: error: no x\n');
  await assert.rejects(missing(), /ENOENT/);
});
