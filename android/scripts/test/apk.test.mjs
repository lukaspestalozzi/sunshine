// The tests of the APK's checks (apk.mjs): the reading of aapt2's dumps, the permissions of
// ANDROID-2 from the spec's own scenario, the reading of the APK's dex files.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

import { check, EXPECTED, expectedPermissions, parseBadging, parsePermissions, zipEntries } from '../apk.mjs';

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
