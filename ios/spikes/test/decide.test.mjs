// The rules of design D6.9 over sample lines, as the drivers write them: every rule with both of
// its outcomes, at its limits, and with a measurement missing.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { decide, parse } from '../shared/decide.mjs';

const shared = join(import.meta.dirname, '..', 'shared');
const BOTH = ['xcode-27', 'macos-26'];

/** The sample lines of a spike on its runners; `changes` replaces fields of the lines it names. */
function sample(spike, runners, rows, changes = []) {
  return runners.flatMap((runner) => rows.map(([what, fields]) => {
    const line = { spike, what, ...fields, runner };
    for (const [name, match, fieldsNow] of changes) {
      const hit = name === what && Object.entries(match).every(([key, value]) => line[key] === value);
      if (hit && fieldsNow === null) return null;
      if (hit) Object.assign(line, fieldsNow);
    }
    return line;
  })).filter(Boolean);
}
const says = (spike, lines, ...patterns) => {
  const { decided, text } = decide(spike, lines);
  for (const pattern of patterns) assert.match(text, pattern);
  return decided;
};

// ---- S1 ----

const S1 = [
  ['tap', { n: 200, median_ms: 430.1, p95_ms: 512, max_ms: 700, lost: 0, max_error_pt: 0.4 }],
  ['drag', { n: 200, median_ms: 1100, p95_ms: 1240, max_ms: 1500, lost: 0, max_error_pt: 1 }],
  ['snapshot', { n: 200, median_ms: 210, p95_ms: 260, max_ms: 400, lost: 0, elements: 131 }],
  ['pinch', { n: 50, median_ms: 1500, p95_ms: 1700, max_ms: 1900, lost: 0, centre_error_pt: 2.5, anchor: 'view' }],
  ['type', { n: 50, median_ms: 900, p95_ms: 990, max_ms: 1200, lost: 0, letters: 12 }],
  ['hands-alive', { minutes: 30, wanted: 30, starts: 1, connected: true, last: 'a tap' }],
];
const s1 = (...changes) => sample('S1', ['xcode-27'], S1, changes);

test('S1: A when every action is within its limit', () => {
  assert.ok(says('S1', s1(), /^A, real events for every action \(tap 430\.1 ms, .*nothing lost\)$/));
  const limits = s1(['tap', {}, { median_ms: 600 }], ['drag', {}, { median_ms: 1500 }], ['snapshot', {}, { median_ms: 500 }], ['pinch', {}, { centre_error_pt: 4 }]);
  assert.ok(says('S1', limits, /^A, real events for every action/));
});
test('S1: B for an action over its limit or lost, and only for that one', () => {
  assert.ok(says('S1', s1(['tap', {}, { median_ms: 600.1 }]), /^A \(drag/, /but B for tap \(median 600\.1 ms over 600 ms\)$/));
  assert.ok(says('S1', s1(['drag', {}, { median_ms: 1501 }]), /but B for drag \(median 1501 ms over 1500 ms\)$/));
  assert.ok(says('S1', s1(['type', {}, { lost: 1 }]), /but B for type \(1 of 50 lost\)$/));
  assert.ok(says('S1', s1(['tap', {}, { lost: 1 }]), /but B for tap \(1 of 200 lost\)$/));
});
test('S1: a slow snapshot and a pinch off its centre have fall-backs of their own', () => {
  assert.ok(says('S1', s1(['snapshot', {}, { median_ms: 501 }]), /but snapshots only when a step reads the tree, bounds from the hook’s layout report \(median 501 ms/));
  assert.ok(says('S1', s1(['pinch', {}, { centre_error_pt: 4.1 }]), /but pinches as touch samples \(centre off by 4\.1 pt, over 4 pt\)$/));
});
test('S1: B for every action when Hands does not stay', () => {
  assert.ok(says('S1', s1(['hands-alive', {}, { minutes: 12, connected: false }]), /^B for every action: Hands did not stay connected/));
  assert.ok(says('S1', s1(['hands-alive', {}, { starts: 2 }]), /^B for every action/));
});
test('S1: undecided without a measurement, with too few tries, or with less than 30 min', () => {
  assert.equal(says('S1', s1(['drag', {}, null]), /^none: drag was not measured; so far A/), false);
  assert.equal(says('S1', s1(['tap', {}, { n: 150 }]), /^none: only 150 of 200 of tap/), false);
  assert.equal(says('S1', s1(['hands-alive', {}, { minutes: 29.9 }]), /^none: Hands was watched for only 29\.9 of 30 min/), false);
  assert.equal(says('S1', s1(['hands-alive', {}, null]), /^none: Hands was not watched/), false);
  assert.equal(says('S1', [], /^none: no measurement$/), false);
});

// ---- S2 ----

const S2 = ['iPhone-17', 'iPad-A16'].flatMap((device) => [
  ...['context', 'renderer', 'layer'].map((method) => ['in-process', { device, method, samples: 40, exact: 40, max_diff: 0, map_in_image: true, n: 20, median_ms: 80, p95_ms: 95, max_ms: 99, area_ms: 6 }]),
  ['host-raw', { device, samples: 40, exact: 10, max_diff: 14 }],
  ['host-screenshot', { device, samples: 40, exact: 40, max_diff: 0, map_in_image: true, n: 10, median_ms: 700, p95_ms: 800, max_ms: 900 }],
]);
const s2 = (...changes) => sample('S2', ['xcode-27'], S2, changes);

test('S2: in-process when every colour is exact and the map is in the image', () => {
  assert.ok(says('S2', s2(), /^in-process, drawHierarchy into an sRGB context \(exact, 80 ms a screen\)$/));
  assert.ok(says('S2', s2(['in-process', { method: 'context' }, { max_diff: 1 }]), /^in-process, drawHierarchy into UIGraphicsImageRenderer/));
});
test('S2: a read over 300 ms means one area, not the screen', () => {
  assert.ok(says('S2', s2(['in-process', { device: 'iPad-A16' }, { median_ms: 300 }]), /\(exact, 300 ms a screen\)$/));
  assert.ok(says('S2', s2(['in-process', { device: 'iPad-A16' }, { median_ms: 301 }]), /\(exact, 301 ms a screen: a pixel step reads one area\)$/));
});
test('S2: the host’s screenshot when in-process is off on one device or lacks the map', () => {
  const off = ['in-process', { device: 'iPad-A16' }, { max_diff: 1 }];
  assert.ok(says('S2', s2(off), /^host screenshot converted to sRGB \(differs by 0 on iPhone-17, 0 on iPad-A16, 700 ms a screen: a pixel step reads one area; in-process by 0 on iPhone-17, 1 on iPad-A16\)$/));
  assert.ok(says('S2', s2(['in-process', {}, { map_in_image: false }]), /^host screenshot/));
  assert.ok(says('S2', s2(off, ['host-screenshot', {}, { max_diff: 1 }]), /^host screenshot/));
});
test('S2: CALayer.render when both are off, with the difference', () => {
  const lines = s2(['in-process', {}, { max_diff: 3 }], ['host-screenshot', { device: 'iPhone-17' }, { max_diff: 2 }]);
  assert.ok(says('S2', lines, /^in-process CALayer\.render for the map \(differs by 3 on iPhone-17, 3 on iPad-A16; drawHierarchy by 3.*; the host by 2 on iPhone-17, 0 on iPad-A16\)$/));
});
test('S2: undecided without one of the devices', () => {
  assert.equal(says('S2', s2(['in-process', { device: 'iPad-A16', method: 'context' }, null]), /^none: context was not read on iPad-A16/), false);
  assert.equal(says('S2', s2(['host-screenshot', { device: 'iPad-A16' }, null]), /^none: host-screenshot was not read on iPad-A16/), false);
});

// ---- S3 ----

const S3 = [
  ['dialog', { tries: 20, worked: 20 }],
  ['precise-in-alert', { tries: 20, worked: 20, place: [200, 300] }],
  ['precise-in-settings', { tries: 5, worked: 5, n: 5, median_ms: 9000, p95_ms: 11000, max_ms: 11000 }],
  ['privacy-running', { command: 'grant', tries: 5, ended: 0, told: 5 }],
  ['privacy-running', { command: 'revoke', tries: 5, ended: 0, told: 5 }],
  ['allow-once', { tries: 3, asked_again: 3 }],
];
const s3 = (...changes) => sample('S3', BOTH, S3, changes);
const NO_TOGGLE = ['precise-in-alert', {}, { tries: 3, worked: 0, place: null }];

test('S3: the dialog is real with 20 of 20 on both runners, else seam', () => {
  assert.ok(says('S3', s3(), /^dialog real \(20 of 20 on xcode-27, 20 of 20 on macos-26\)/));
  assert.ok(says('S3', s3(['dialog', { runner: 'macos-26' }, { worked: 19 }]), /^dialog seam \(20 of 20 on xcode-27, 19 of 20 on macos-26\)/));
  assert.equal(says('S3', s3(['dialog', {}, { tries: 12, worked: 12 }]), /^none: fewer than 20 tries of the dialog/), false);
});
test('S3: approximate access by the alert’s toggle, else through Settings, else seam', () => {
  assert.ok(says('S3', s3(), /approximate access real, by the alert’s toggle/));
  assert.ok(says('S3', s3(NO_TOGGLE), /approximate access real, through Settings \(at most 11000 ms\)/));
  assert.ok(says('S3', s3(['precise-in-alert', { runner: 'macos-26' }, { worked: 19 }]), /through Settings/));
  assert.ok(says('S3', s3(NO_TOGGLE, ['precise-in-settings', {}, { max_ms: 15000 }]), /through Settings/));
  assert.ok(says('S3', s3(NO_TOGGLE, ['precise-in-settings', { runner: 'xcode-27' }, { max_ms: 15001 }]), /approximate access seam/));
  assert.ok(says('S3', s3(NO_TOGGLE, ['precise-in-settings', {}, { worked: 4 }]), /approximate access seam \(alert 0 of 3 on xcode-27, .*; Settings 4 of 5/));
});
test('S3: a revoke that ends the process, or keeps it', () => {
  assert.ok(says('S3', s3(), /a revoke keeps the process/));
  assert.ok(says('S3', s3(['privacy-running', { command: 'revoke', runner: 'macos-26' }, { ended: 5 }]), /a revoke ends the process \(0 of 5 on xcode-27, 5 of 5 on macos-26\): .* restarts the app and the step says so/));
});
test('S3: what "Allow Once" does, and a missing measurement', () => {
  assert.ok(says('S3', s3(), /"Allow Once" is asked again at the next launch in 3 of 3 on xcode-27, 3 of 3 on macos-26$/));
  assert.equal(says('S3', s3(['allow-once', { runner: 'macos-26' }, null]), /^none: Allow Once was not measured on macos-26/), false);
});

// ---- S4 ----

const S4 = ['activity', 'storage'].flatMap((app) => [
  ['background-kill', { app, tries: 10, returned: 10, same_session: 10 }],
  ['destruction', { app, tries: 10, gone: 10, refusal: '' }],
  ['discard-flag', { app, tries: 5, gone: 5 }],
  ['switcher', { app, tries: 5, closed: 5, survived: 0, way: 'swipe' }],
]);
const s4 = (...changes) => sample('S4', BOTH, S4, changes);

test('S4: the scene activity when the counter returns 10 of 10 on both runners', () => {
  assert.ok(says('S4', s4(), /^restoration by the scene activity \(10 of 10 on xcode-27, 10 of 10 on macos-26\)/));
});
test('S4: @SceneStorage when the activity fails on one runner, the app’s own file when both do', () => {
  const activity = ['background-kill', { app: 'activity', runner: 'macos-26' }, { returned: 9 }];
  assert.ok(says('S4', s4(activity), /^restoration by @SceneStorage \(10 of 10 .*; the activity 10 of 10 on xcode-27, 9 of 10 on macos-26\)/));
  assert.ok(says('S4', s4(activity, ['background-kill', { app: 'storage', runner: 'xcode-27' }, { returned: 0 }]), /^restoration by the app’s own file/));
});
test('S4: step 54 by scene destruction, else by the launch flag', () => {
  assert.ok(says('S4', s4(), /step 54 by scene destruction \(gone 10 of 10/));
  assert.ok(says('S4', s4(['destruction', { app: 'activity', runner: 'xcode-27' }, { gone: 9 }]), /step 54 by the launch flag \(destruction 9 of 10 on xcode-27, 10 of 10 on macos-26; the flag 5 of 5/));
  // The destruction of the way that restores is the one that counts.
  const byStorage = ['background-kill', { app: 'activity' }, { returned: 0 }];
  assert.ok(says('S4', s4(byStorage, ['destruction', { app: 'activity' }, { gone: 0 }]), /@SceneStorage.*step 54 by scene destruction/));
});
test('S4: a destruction that the system refused is none, although the counter is gone', () => {
  // As the first run printed it on macos-26 (run 51054875075), before the lines counted refusals.
  const refusal = 'Error Domain=UISceneErrorDomain Code=0 "The current device does not support multiple scenes."';
  const flag = /step 54 by the launch flag \(destruction 0 of 10 on xcode-27, 0 of 10 on macos-26, refused 10 of 10 on xcode-27, 10 of 10 on macos-26; the flag/;
  assert.ok(says('S4', s4(['destruction', { app: 'activity' }, { refusal }]), flag));
  assert.ok(says('S4', s4(['destruction', { app: 'activity' }, { refused: 10, refusal }]), flag));
  // An app that ended before it could answer was not refused.
  assert.ok(says('S4', s4(['destruction', { app: 'activity' }, { refused: 0, refusal: 'no answer: the app is not connected' }]), /step 54 by scene destruction/));
});
test('S4: a state that survives the user’s close is for the product owner', () => {
  assert.ok(says('S4', s4(), /the state was gone after 5 of 5 closes by the user on macos-26$/));
  assert.ok(says('S4', s4(['switcher', { runner: 'macos-26' }, { survived: 1 }]), /gone after 5 of 5 closes by the user on xcode-27; G1, for the product owner: the state survived 1 of 5 closes by the user on macos-26$/));
  assert.ok(says('S4', s4(['switcher', { runner: 'xcode-27' }, { closed: 0 }]), /the swipe in the app switcher cannot be performed on xcode-27/));
});
test('S4: undecided with too few kills or without a runner’s lines', () => {
  assert.equal(says('S4', s4(['background-kill', { app: 'activity' }, { tries: 6, returned: 6 }]), /^none: fewer than 10 kills of activity/), false);
  assert.equal(says('S4', s4(['switcher', { runner: 'macos-26' }, null]), /^none: the app switcher of activity was not measured on macos-26/), false);
});

// ---- S5 ----

const S5 = [
  ['versions', { xcode: '27.1', build: '27A9275', swift: '6.4.1', macos: '27.0.1' }],
  ['device', { window: '402x874', type: 'iPhone-17', available: true }],
  ['device', { window: '375x667', type: 'iPhone-SE-3rd-generation', available: true }],
  ['build', { of: 'an empty app', cold_ms: 30000, cached_ms: 9000 }],
  ['build', { of: 'the package with libwebp', cold_ms: 90000, cached_ms: 12000 }],
  ['setting', { name: 'text size', way: 'simctl ui', tries: 12, worked: 12 }],
  ...['reduce motion', 'bold text', 'increase contrast'].map((name) => ['setting', { name, way: 'defaults', tries: 10, worked: 10 }]),
  ...['410x1180', '820x1180', '590x820', '1180x820'].map((window) => ['ipad-window', { window, tries: 10, worked: 10 }]),
  ...['wheels', 'calendar'].map((kind) => ['picker', { kind, n: 20, median_ms: 1500, p95_ms: 1900, max_ms: 2100, tries: 20, worked: 20, in_time: 20 }]),
  ['hardware-keys', { rounds: 10, keys: 13, lost_keys: [], lost: {} }],
];
const s5 = (...changes) => sample('S5', BOTH, S5, changes);

test('S5: a setting is host with 10 of 10 on both runners, else seam', () => {
  assert.ok(says('S5', s5(), /^text size host \(12 of 12.*reduce motion host \(.*bold text host \(.*increase contrast host \(/));
  assert.ok(says('S5', s5(['setting', { name: 'bold text', runner: 'xcode-27' }, { worked: 9 }]), /reduce motion host .*bold text seam \(9 of 10 on xcode-27, 10 of 10 on macos-26\); increase contrast host/));
  assert.equal(says('S5', s5(['setting', { name: 'text size' }, { tries: 5, worked: 5 }]), /^none: fewer than 10 tries of text size/), false);
});
test('S5: the iPad’s windows by Hands, else seam', () => {
  assert.ok(says('S5', s5(), /iPad window 410x1180 by Hands .*iPad window 590x820 by Hands/));
  assert.ok(says('S5', s5(['ipad-window', { window: '590x820', runner: 'macos-26' }, { tries: 3, worked: 0 }]), /410x1180 by Hands .*590x820 seam \(10 of 10 on xcode-27, 0 of 3 on macos-26\)/));
});
test('S5: a window without a device is not run on that runner', () => {
  assert.ok(says('S5', s5(), /375x667 has a device on every runtime/));
  assert.ok(says('S5', s5(['device', { window: '375x667', runner: 'xcode-27' }, { available: false }]), /375x667 has no device on xcode-27: not run there, run on macos-26/));
  assert.ok(says('S5', s5(['device', { window: '375x667' }, { available: false }]), /375x667 has no device on xcode-27, macos-26: not run there;/));
});
test('S5: a picker is by Hands with 20 of 20 within 3 s, else by the in-process value', () => {
  assert.ok(says('S5', s5(), /wheels by Hands \(within 3 s 20 of 20.*calendar by Hands/));
  assert.ok(says('S5', s5(['picker', { kind: 'calendar', runner: 'macos-26' }, { in_time: 19, max_ms: 3400 }]), /wheels by Hands .*calendar by the in-process value \(within 3 s 20 of 20 on xcode-27, 19 of 20 on macos-26, at most 3400 ms\)/));
  assert.equal(says('S5', s5(['picker', { kind: 'wheels' }, { tries: 7, in_time: 7 }]), /^none: fewer than 20 picks of the wheels/), false);
});
test('S5: keys that do not arrive are named', () => {
  assert.ok(says('S5', s5(), /keys by typeKey;/));
  assert.ok(says('S5', s5(['hardware-keys', { runner: 'macos-26' }, { lost_keys: ['Escape'] }]), /keys by typeKey but Escape: those as input to the app/));
});
test('S5: the lowest Swift, of the runners’ and the Linux container’s', () => {
  assert.ok(says('S5', s5(), /Swift 6\.4\.1 \(the lowest of 6\.4\.1, 6\.4\.1, 6\.4\.4\)/));
  assert.ok(says('S5', s5(['versions', {}, { swift: '6.10' }]), /Swift 6\.4\.4 \(/));
});
test('S5: DerivedData is cached when a cold build takes over 6 min', () => {
  assert.ok(says('S5', s5(['build', {}, { cold_ms: 360000 }]), /ios-build without a cache \(cold 360 s\)$/));
  assert.ok(says('S5', s5(['build', { runner: 'macos-26' }, { cold_ms: 361000 }]), /ios-build caches DerivedData \(cold 361 s\)$/));
  assert.equal(says('S5', s5(['build', {}, null]), /^none: the build with libwebp was not measured on xcode-27/), false);
});

// ---- S6 ----

const S6 = [
  ['altitude', { runs: 10, median_ms: 0.0001, min_ms: 0.0001, max_ms: 0.00012, spread: 1.2, bound_ms: 0.1, linux_ms: 0.0001 }],
  ['horizon', { runs: 10, median_ms: 40, min_ms: 38, max_ms: 47, spread: 1.24, bound_ms: 300, linux_ms: 24 }],
  ['overlay day', { runs: 10, median_ms: 5200, min_ms: 5000, max_ms: 6100, spread: 1.22, bound_ms: 110000, linux_ms: 4200 }],
];
const s6 = (...changes) => ['1', '2', '3'].flatMap((copy) => sample('S6', ['xcode-27'], S6.map(([what, fields]) => [what, { ...fields, copy }]), changes));

test('S6: the median of 3 up to a spread of 1.5 on every runner, else of 5', () => {
  assert.ok(says('S6', s6(['horizon', { copy: '2' }, { spread: 1.5 }]), /^a timing scenario takes the median of 3 \(the largest spread on one runner is 1\.5, of horizon\)/));
  assert.ok(says('S6', s6(['horizon', { copy: '2' }, { spread: 1.51 }]), /^a timing scenario takes the median of 5 \(/));
});
test('S6: the spread of an altitude, which takes nanoseconds, does not count', () => {
  assert.ok(says('S6', s6(['altitude', {}, { spread: 6.6 }]), /^a timing scenario takes the median of 3 \(the largest spread on one runner is 1\.24, of horizon\)/));
  assert.equal(says('S6', s6(['horizon', {}, null]), /^none: the horizon was not measured/), false);
});
test('S6: a work over a bound that Linux meets twice over is for package 20', () => {
  assert.ok(says('S6', s6(), /no work is over a bound that Linux meets twice over$/));
  assert.ok(says('S6', s6(['horizon', { copy: '3' }, { median_ms: 301, linux_ms: 150 }]), /for package 20 before it starts: horizon 301 ms on the simulator, 150 ms on Linux, bound 300 ms$/));
  assert.ok(says('S6', s6(['horizon', {}, { median_ms: 301, linux_ms: 151 }]), /no work is over a bound/));
});
test('S6: undecided on fewer than 3 runners or with fewer than 10 runs', () => {
  assert.equal(says('S6', s6().filter((line) => line.copy !== '3'), /^none: measured on 2 of 3 runners; so far a timing scenario/), false);
  assert.equal(says('S6', s6(['overlay day', { copy: '1' }, { runs: 7 }]), /^none: fewer than 10 runs of a work/), false);
});

// ---- One runner, several runs, and the commands ----

test('with one of two runners the decision is only its own and says so', () => {
  const { decided, text } = decide('S3', s3().filter((line) => line.runner === 'xcode-27'));
  assert.ok(decided);
  assert.match(text, / \[xcode-27 only; macos-26 is missing\]$/);
  assert.doesNotMatch(decide('S3', s3()).text, /missing\]$/);
});
test('of two runs on the same runner the later line counts', () => {
  assert.ok(says('S1', [...s1(['tap', {}, { lost: 3 }]), ...s1()], /^A, real events for every action/));
  assert.ok(says('S6', [...s6(['horizon', {}, { spread: 3 }]), ...s6()], /^a timing scenario takes the median of 3 /));
});
test('rows of a log that are no measurement are passed over', () => {
  assert.deepEqual(parse('$ xcrun simctl\n{"spike":"S1","what":"tap"}\n{"other":1}\n'), [{ spike: 'S1', what: 'tap' }]);
});

const text = (lines) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');

test('decide.mjs prints the decision last and exits with 1 when there is none', () => {
  const folder = mkdtempSync(join(tmpdir(), 'decide-'));
  try {
    const file = join(folder, 'lines.jsonl');
    const command = (spike) => spawnSync(process.execPath, [join(shared, 'decide.mjs'), spike, file], { encoding: 'utf8' });
    writeFileSync(file, text([...s1(), { spike: 'S1', what: 'error', part: 'typing', message: 'no field', runner: 'xcode-27' }]));
    const good = command('S1');
    assert.equal(good.status, 0);
    assert.match(good.stdout, /^error on xcode-27, typing: no field\nDECISION S1: A, real events for every action .*\n$/);
    const none = command('S2');
    assert.equal(none.status, 1);
    assert.equal(none.stdout, 'DECISION S2: none: no measurement\n');
    assert.equal(command('S7').status, 2);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('decide-all.sh decides over the artifacts of every job', () => {
  const folder = mkdtempSync(join(tmpdir(), 'decide-all-'));
  try {
    for (const runner of BOTH) {
      mkdirSync(join(folder, `spike-s3-${runner}`, 'ios', 'out'), { recursive: true });
      writeFileSync(join(folder, `spike-s3-${runner}`, 'ios', 'out', 'lines.jsonl'), text(s3().filter((line) => line.runner === runner)));
    }
    const summary = join(folder, 'summary.md');
    const run = (spikes) => execFileSync(join(shared, 'decide-all.sh'), [folder], { encoding: 'utf8', env: { ...process.env, SPIKES: spikes, GITHUB_STEP_SUMMARY: summary } });
    const out = run('S3');
    assert.match(out, /^2 files of lines\n== S3\nDECISION S3: dialog real \(20 of 20 on xcode-27, 20 of 20 on macos-26\).*[^\]]\n$/);
    assert.throws(() => run('S3 S4'), (error) => error.status === 1 && /== S4\nDECISION S4: none: no measurement/.test(error.stdout));
    assert.throws(() => execFileSync(join(shared, 'decide-all.sh'), [join(folder, 'nothing')], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, SPIKES: 'S1' } }));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
