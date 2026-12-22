// The tests of the APK's checks (apk.mjs): the reading of aapt2's dumps, the permissions of
// ANDROID-2 from the spec's own scenario, the reading of the APK's dex files, the agent build's
// difference from the delivered APK.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

import { agentDifference, check, comparedEntry, contentDifference, dexClasses, EXPECTED, expectedPermissions, lockDifference, parseBadging, parsePermissions, parseResources, parseXmltree, zipEntries } from '../apk.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

// The nine permissions of ANDROID-2, as its scenario lists them (STEPS step 184).
const ANDROID_2 = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
];

const BADGING = `package: name='com.sunshine.app' versionCode='100' versionName='0.1.0' platformBuildVersionName='17' platformBuildVersionCode='37' compileSdkVersion='37' compileSdkVersionCodename='17'
minSdkVersion:'29'
targetSdkVersion:'37'
uses-permission: name='android.permission.INTERNET'
application-label:'Sunshine'
`;

const permissionsDump = (names, own = ['com.sunshine.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION']) =>
  ['package: com.sunshine.app', ...names.map((n) => `uses-permission: name='${n}'`), ...own.flatMap((n) => [`permission: ${n}`, `uses-permission: name='${n}'`])].join('\n');

const DEX = { files: 1, app: true, harness: false, agent: false };

/** A ZIP file of the given entries, the first stored, the others deflated. */
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  entries.forEach(({ name, data }, index) => {
    const method = index === 0 ? 0 : 8;
    const body = method === 0 ? data : deflateRawSync(data);
    const nameBytes = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, body);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + body.length;
  });
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe('the permissions of ANDROID-2', () => {
  it('come from the scenario of the spec', () => {
    const listing = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'tools/spec/list.mjs'), '--platform', 'android', '--rule', 'ANDROID-2'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    assert.deepEqual(expectedPermissions(listing), ANDROID_2);
  });

  it('refuse a listing without the step', () => {
    assert.throws(() => expectedPermissions([{ steps: [{ step: 51, table: [] }] }]), /0 steps 184/);
  });
});

describe('the dumps of aapt2', () => {
  it('give the package, the version, the SDK levels and the label', () => {
    assert.deepEqual(parseBadging(BADGING), EXPECTED);
  });

  it('give the requested permissions and the ones the app defines', () => {
    const p = parsePermissions(permissionsDump(['android.permission.INTERNET']));
    assert.deepEqual(p.requested, ['android.permission.INTERNET', 'com.sunshine.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION']);
    assert.deepEqual(p.defined, ['com.sunshine.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION']);
  });
});

describe('the checks', () => {
  const badging = parseBadging(BADGING);

  it('pass on the permissions of ANDROID-2, the own permission apart', () => {
    assert.deepEqual(check({ badging, permissions: parsePermissions(permissionsDump(ANDROID_2)), expected: ANDROID_2, dex: DEX }), []);
  });

  it('fail on a permission more, also one that another app defines', () => {
    for (const extra of ['android.permission.ACCESS_BACKGROUND_LOCATION', 'com.other.app.PERMISSION']) {
      const findings = check({ badging, permissions: parsePermissions(permissionsDump([...ANDROID_2, extra])), expected: ANDROID_2, dex: DEX });
      assert.deepEqual(findings, [`the APK requests permissions that ANDROID-2 does not give: ${extra}`]);
    }
  });

  it('fail on a permission less', () => {
    const findings = check({ badging, permissions: parsePermissions(permissionsDump(ANDROID_2.slice(1))), expected: ANDROID_2, dex: DEX });
    assert.deepEqual(findings, ['the APK lacks the permissions android.permission.INTERNET (ANDROID-2)']);
  });

  it('fail on another version, SDK level or identity', () => {
    const wrong = { ...badging, versionName: '1.0.0', minSdkVersion: '26', packageName: 'com.example' };
    const findings = check({ badging: wrong, permissions: parsePermissions(permissionsDump(ANDROID_2)), expected: ANDROID_2, dex: DEX });
    assert.equal(findings.length, 3);
    assert.match(findings.join('\n'), /packageName is 'com.example', expected 'com.sunshine.app'/);
    assert.match(findings.join('\n'), /versionName is '1.0.0', expected '0.1.0'/);
    assert.match(findings.join('\n'), /minSdkVersion is '26', expected '29'/);
  });

  it("fail on the harness's classes in the APK and on a missing app", () => {
    const permissions = parsePermissions(permissionsDump(ANDROID_2));
    assert.match(check({ badging, permissions, expected: ANDROID_2, dex: { files: 2, app: true, harness: true } }).join(), /classes of the harness/);
    assert.match(check({ badging, permissions, expected: ANDROID_2, dex: { files: 1, app: false, harness: false } }).join(), /lacks the class/);
    assert.match(check({ badging, permissions, expected: ANDROID_2, dex: { files: 1, app: true, harness: false, agent: true } }).join(), /classes of the agent/);
  });

  it("check the driver's update APK: the agent build with the version code 101 (L10)", () => {
    const permissions = parsePermissions(permissionsDump(ANDROID_2));
    const agentDex = { files: 2, app: true, harness: true, agent: true };
    const update = { ...badging, versionCode: '101' };
    assert.deepEqual(check({ badging: update, permissions, expected: ANDROID_2, dex: agentDex, versionCode: '101', agent: true }), []);
    assert.match(check({ badging, permissions, expected: ANDROID_2, dex: agentDex, versionCode: '101', agent: true }).join(), /versionCode is '100', expected '101'/);
    assert.match(check({ badging: update, permissions, expected: ANDROID_2, dex: DEX, versionCode: '101', agent: true }).join(), /lacks the classes of the agent/);
  });
});

describe('the reading of the APK', () => {
  it('finds the dex files, stored or deflated', () => {
    const apk = zip([
      { name: 'classes.dex', data: Buffer.from('dex\n035 Lsunshine/app/SunshineApplication; ') },
      { name: 'AndroidManifest.xml', data: Buffer.from('<manifest/>') },
      { name: 'classes2.dex', data: Buffer.from(`dex\n035 ${'x'.repeat(1000)} Lsunshine/harness/app/SimulatedClock;`) },
    ]);
    const dex = zipEntries(apk, (name) => /^classes\d*\.dex$/.test(name));
    assert.deepEqual(
      dex.map((e) => e.name),
      ['classes.dex', 'classes2.dex'],
    );
    assert.ok(dex[1].data.includes('Lsunshine/harness/'));
  });

  it('refuses a file that is no ZIP', () => {
    assert.throws(() => zipEntries(Buffer.alloc(100), () => true), /not a ZIP file/);
  });
});

/** A dex file that defines [classes]: the header's tables of strings, types and class definitions, as far as dexClasses reads them. */
function dexOfClasses(classes) {
  const header = 0x70;
  const n = classes.length;
  const stringIds = header;
  const typeIds = stringIds + 4 * n;
  const classDefs = typeIds + 4 * n;
  const data = classDefs + 32 * n;
  const strings = classes.map((c) => Buffer.concat([Buffer.from([c.length]), Buffer.from(c, 'utf8'), Buffer.from([0])]));
  const buffer = Buffer.alloc(data + strings.reduce((sum, b) => sum + b.length, 0));
  buffer.write('dex\n035\0', 0, 'latin1');
  buffer.writeUInt32LE(n, 0x38);
  buffer.writeUInt32LE(stringIds, 0x3c);
  buffer.writeUInt32LE(n, 0x40);
  buffer.writeUInt32LE(typeIds, 0x44);
  buffer.writeUInt32LE(n, 0x60);
  buffer.writeUInt32LE(classDefs, 0x64);
  let at = data;
  for (let i = 0; i < n; i++) {
    buffer.writeUInt32LE(at, stringIds + 4 * i);
    buffer.writeUInt32LE(i, typeIds + 4 * i);
    buffer.writeUInt32LE(i, classDefs + 32 * i);
    strings[i].copy(buffer, at);
    at += strings[i].length;
  }
  return buffer;
}

const ANDROID = 'http://schemas.android.com/apk/res/android:';
/** A manifest as `aapt2 dump xmltree` prints it, with the application's name, factory and extra components. */
function xmltree({ app = 'sunshine.app.SunshineApplication', factory = 'androidx.core.app.CoreComponentFactory', versionCode = 100, extra = '', permissions = ['android.permission.INTERNET'] } = {}) {
  const uses = permissions.map((p, i) => `    E: uses-permission (line=${10 + i})\n      A: ${ANDROID}name(0x01010003)="${p}" (Raw: "${p}")\n`).join('');
  return `N: android=http://schemas.android.com/apk/res/android (line=2)
  E: manifest (line=2)
    A: ${ANDROID}versionCode(0x0101021b)=${versionCode}
    A: package="com.sunshine.app" (Raw: "com.sunshine.app")
${uses}    E: application (line=20)
      A: ${ANDROID}name(0x01010003)="${app}" (Raw: "${app}")
      A: ${ANDROID}appComponentFactory(0x0101057a)="${factory}" (Raw: "${factory}")
      E: activity (line=22)
        A: ${ANDROID}theme(0x01010000)=@0x7f0c000b
        A: ${ANDROID}name(0x01010003)="sunshine.app.ui.MainActivity" (Raw: "sunshine.app.ui.MainActivity")
        A: ${ANDROID}exported(0x01010010)=true
${extra}`;
}
const component = (tag, name) => `      E: ${tag} (line=40)\n        A: ${ANDROID}name(0x01010003)="${name}" (Raw: "${name}")\n`;
const QUERIES = `    E: queries (line=8)\n      E: provider (line=9)\n        A: ${ANDROID}authorities(0x01010018)="com.sunshine.driver.world" (Raw: "com.sunshine.driver.world")\n`;

describe("the agent build's difference from the delivered APK (change emulator-driver 4.8)", () => {
  const APP_CLASSES = ['Lsunshine/app/SunshineApplication;', 'Lsunshine/core/Sun;', 'Landroidx/core/app/CoreComponentFactory;'];
  const delivered = { classes: new Set(APP_CLASSES), manifest: parseXmltree(xmltree()) };
  const agentManifest = (options = {}) =>
    parseXmltree(xmltree({ app: 'sunshine.agent.AgentApplication', factory: 'sunshine.agent.AgentComponentFactory', ...options }).replace('    E: application', `${QUERIES}    E: application`));
  const agentClasses = [...APP_CLASSES, 'Lsunshine/agent/AgentApplication;', 'Lsunshine/harness/run/Scenario;', 'Landroidx/test/core/app/ActivityScenario;'];

  it('reads the classes of a dex file and the elements of a manifest', () => {
    assert.deepEqual([...dexClasses([{ data: dexOfClasses(APP_CLASSES) }])], APP_CLASSES);
    const [manifest] = parseXmltree(xmltree());
    assert.equal(manifest.tag, 'manifest');
    assert.equal(manifest.attrs['android:versionCode'], '100');
    const application = manifest.children.find((e) => e.tag === 'application');
    assert.equal(application.attrs['android:name'], '"sunshine.app.SunshineApplication"');
    assert.deepEqual(application.children.map((e) => e.tag), ['activity']);
  });

  it("passes the agent's classes, application, queries and components, and AndroidX Test's", () => {
    const extra = component('provider', 'sunshine.agent.StoreProvider') + component('service', 'sunshine.agent.AgentHost') + component('activity', 'androidx.test.core.app.InstrumentationActivityInvoker$EmptyActivity');
    const agent = { classes: new Set(agentClasses), manifest: agentManifest({ extra }) };
    assert.deepEqual(agentDifference({ delivered, agent }), []);
  });

  it('fails on any other difference of the code or the manifest', () => {
    const of = (classes, manifest) => agentDifference({ delivered, agent: { classes: new Set(classes), manifest } });
    assert.match(of(agentClasses.filter((c) => c !== 'Lsunshine/core/Sun;'), agentManifest()).join(), /lacks 1 classes of the app's code: Lsunshine\/core\/Sun;/);
    assert.match(of([...agentClasses, 'Lsunshine/app/Extra;'], agentManifest()).join(), /holds 1 classes of sunshine .*Lsunshine\/app\/Extra;/);
    assert.match(of(agentClasses, agentManifest({ versionCode: 101 })).join(), /android:versionCode=101, the delivered APK's 100/);
    assert.match(of(agentClasses, agentManifest({ permissions: ['android.permission.INTERNET', 'android.permission.CAMERA'] })).join(), /adds AndroidManifest.xml > manifest > uses-permission android.permission.CAMERA/);
    assert.match(of(agentClasses, agentManifest({ permissions: [] })).join(), /lacks AndroidManifest.xml > manifest > uses-permission android.permission.INTERNET/);
    assert.match(of(agentClasses, agentManifest({ extra: component('service', 'sunshine.app.work.Other') })).join(), /adds AndroidManifest.xml > manifest > application sunshine.app.SunshineApplication > service sunshine.app.work.Other, which is not the agent's/);
    assert.match(of(agentClasses, agentManifest({ app: 'sunshine.app.Other' })).join(), /application sunshine.app.SunshineApplication android:name="sunshine.app.Other", the delivered APK.s "sunshine.app.SunshineApplication"/);
    assert.match(of(agentClasses.filter((c) => !c.startsWith('Landroidx/core/')), agentManifest()).join(), /lacks 1 library classes of the delivered APK \(a library in another version\): Landroidx\/core\/app\/CoreComponentFactory;/);
  });

  const table = (first, color = '#ff000000') => `Binary APK
Package name=com.sunshine.app id=7f
  type style id=0c entryCount=2
    resource ${first} style/AppTheme
      () (style) size=1
        0x01010054=@${first.replace(/.$/, '1')}
    resource ${first.replace(/.$/, '1')} style/Other
      () ${color}
`;
  const side = ({ first = '0x7f0c0000', color, entries = {} } = {}) => ({
    entries: new Map(Object.entries({ 'assets/dem.bin': 'dem', 'res/a.xml': first, 'META-INF/services/x': 'a.Factory\n', ...entries }).filter(([, v]) => v !== null).map(([k, v]) => [k, Buffer.from(v)])),
    table: parseResources(table(first, color)),
    xml: () => `E: vector\n  A: style=@${entries['res/a.xml'] ?? first}`,
  });
  const contents = (agent) => contentDifference({ delivered: side(), agent: side(agent) });

  it("passes the same files and resources under shifted ids, the agent's own files and its clock's services", () => {
    assert.deepEqual(contents({ first: '0x7f0c0010', entries: { 'assets/selftest/base.feature': 'x', 'META-INF/services/x': 'kotlinx.coroutines.test.Factory\na.Factory\n' } }), []);
    assert.deepEqual(['classes2.dex', 'AndroidManifest.xml', 'resources.arsc', 'assets/dexopt/baseline.prof', 'lib/x86_64/a.so', 'res/xml/backup.xml'].filter(comparedEntry), ['lib/x86_64/a.so', 'res/xml/backup.xml']);
  });

  it('fails on a file or a resource that is missing or another', () => {
    assert.match(contents({ entries: { 'assets/dem.bin': 'other' } }).join(), /lacks or changes 1 files of the delivered APK: assets\/dem\.bin$/);
    assert.match(contents({ entries: { 'assets/dem.bin': null } }).join(), /assets\/dem\.bin \(missing\)/);
    assert.match(contents({ entries: { 'res/a.xml': '0x7f0c0001' } }).join(), /1 files of the delivered APK: res\/a\.xml/);
    assert.match(contents({ entries: { 'META-INF/services/x': 'b.Factory\na.Factory\n' } }).join(), /META-INF\/services\/x/);
    assert.match(contents({ color: '#ffffffff' }).join(), /lacks or changes 1 resources of the delivered APK: style\/Other/);
  });

  it('fails on a library in another version, or none, on the agent\'s classpath', () => {
    const both = 'a:b:1.0=agentRuntimeClasspath,releaseRuntimeClasspath';
    assert.deepEqual(lockDifference(`# x\n${both}\nc:d:2.0=agentRuntimeClasspath`), []);
    assert.match(lockDifference(`${both}\nc:d:2.0=agentRuntimeClasspath\nc:d:1.0=releaseRuntimeClasspath`).join(), /1 libraries in another version than delivered: c:d 2\.0 instead of 1\.0/);
    assert.match(lockDifference(`${both}\nc:d:1.0=releaseRuntimeClasspath`).join(), /c:d none instead of 1\.0/);
    assert.match(lockDifference('').join(), /names no library/);
  });
});
