// Self-tests of the report check (tools/report-check.mjs, TEST-7), including spec 9.3's self-test
// 2: a scenario missing from a report fails the report check.
//
// Run with: node --test "tools/test/*.test.mjs"

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caseIdsOf, platformsOf } from '../lib/cases.mjs';
import { expectedEntries } from '../report-check.mjs';
import { fixture, run, write } from './helpers.mjs';

// What the fixture's web platform must run: its web scenarios (no manual checks) and the case
// ref-1 (x-1 runs on Android only).
const WEB_SCENARIOS = [
  'basics/The map is shown at launch',
  'basics/Stored settings are read at launch',
  'basics/Interlaken at noon on 21 December',
  'basics/No search is sent at launch',
  'platforms/The page is not indexed',
  'platforms/The altitude at a tile corner is ready in under 0.1 ms',
  'platforms/Map tiles come from OpenTopoMap',
];
const entry = (kind, id, status = 'passed') => ({ kind, id, status, details: null });
const report = (suite, entries, platform = 'web') => ({ platform, suite, entries });
const cases = () => report('cases', [entry('case', 'ref-1')]);
const scenarios = () =>
  report(
    'scenarios',
    WEB_SCENARIOS.map((id) => entry('scenario', id)),
  );

/** Writes the reports into a fixture and runs the check on them. */
function check(reports, args = []) {
  const dir = fixture();
  const files = reports.map((r, i) => {
    const path = `reports/r${i}.json`;
    write(dir, path, typeof r === 'string' ? r : JSON.stringify(r));
    return path;
  });
  return run('report-check.mjs', ['--root', dir, ...args, 'web', ...files]);
}

test('what the web runs: its scenarios by tag without manual checks, and its cases by platforms', () => {
  const keys = [...expectedEntries(fixture(), 'web')];
  assert.deepEqual(keys, [...WEB_SCENARIOS.map((id) => `scenario:${id}`), 'case:ref-1']);
  const android = [...expectedEntries(fixture(), 'android')];
  assert.ok(android.includes('case:x-1') && android.includes('scenario:platforms/A browsed map tile is kept'));
  assert.ok(!android.some((k) => k.includes('Manual check')));
});

test('complete reports in which every entry passed pass', () => {
  const r = check([cases(), scenarios()]);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /PASS, the report is complete and all 8 entries passed/);
});

test('9.3 self-test 2: a scenario missing from a report fails the report check', () => {
  const s = scenarios();
  s.entries = s.entries.filter((e) => e.id !== 'basics/No search is sent at launch');
  const r = check([cases(), s]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /missing: scenario basics\/No search is sent at launch/);
  assert.match(r.out, /FAIL, the report is incomplete/);
});

test('a missing case, an extra entry and an entry there twice fail as incomplete', () => {
  const s = scenarios();
  s.entries.push(
    entry('scenario', 'basics/Manual check: the sun is seen on a device'),
    entry('case', 'x-1'),
    entry('scenario', WEB_SCENARIOS[0]),
  );
  const r = check([report('cases', []), s]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /missing: case ref-1/);
  assert.match(r.out, /extra: scenario basics\/Manual check: the sun is seen on a device/);
  assert.match(r.out, /extra: case x-1/);
  assert.match(r.out, /there twice: scenario basics\/The map is shown at launch/);
});

test('skipped, pending and expected-failure entries fail as incomplete', () => {
  for (const status of ['skipped', 'pending', 'expected-failure']) {
    const s = scenarios();
    s.entries[2].status = status;
    const r = check([cases(), s]);
    assert.equal(r.status, 1, `${status}\n${r.out}`);
    assert.match(r.out, new RegExp(`${status}: scenario basics/Interlaken at noon on 21 December`));
  }
});

test('failed entries in a complete report fail with their own exit status', () => {
  const c = report('cases', [entry('case', 'ref-1', 'failed')]);
  const r = check([c, scenarios()]);
  assert.equal(r.status, 3, r.out);
  assert.match(r.out, /failed: case ref-1/);
  assert.match(r.out, /FAIL, the report is complete, but 1 of 8 entries failed/);
});

test('an incomplete report with failed entries is reported as incomplete', () => {
  const c = report('cases', [entry('case', 'ref-1', 'failed')]);
  const r = check([c]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /incomplete .* and 1 entries failed/);
});

test('a report not in the format fails: another platform, no entries, an unknown status, no JSON', () => {
  let r = check([report('cases', [entry('case', 'ref-1')], 'android'), scenarios()]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /the platform is "android", not "web"/);
  r = check([{ platform: 'web', suite: 'cases' }, scenarios()]);
  assert.match(r.out, /not a report: no "entries" array/);
  r = check([report('cases', [entry('case', 'ref-1', 'ok')]), scenarios()]);
  assert.match(r.out, /the status "ok" is not one of/);
  r = check(['{ not json', scenarios()]);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /not a report/);
});

test('--kind checks one kind only and says so', () => {
  const r = check([cases()], ['--kind', 'case']);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /cases only \(--kind case; the complete check is without --kind\)/);
});

test('a report file that is not there: the check cannot run', () => {
  const r = run('report-check.mjs', ['--root', fixture(), 'web', 'nothing.json']);
  assert.equal(r.status, 2, r.out);
});

test('the platforms of a case, as the case runners read them', () => {
  assert.equal(platformsOf('kind = "x"\n'), null);
  assert.deepEqual(platformsOf('platforms = ["android", "ios"] # apps\n'), ['android', 'ios']);
  assert.deepEqual(platformsOf("platforms = [\n  'web',\n]\n"), ['web']);
  assert.equal(platformsOf('platforms = []\n'), null); // runs everywhere and fails there
  assert.equal(platformsOf('platforms = ["windows"]\n'), null);
  assert.equal(platformsOf('[input]\nplatforms = ["web"]\n'), null); // not a top-level key
  const all = [
    { name: 'a', area: 'cases', platforms: null },
    { name: 'b', area: 'cases', platforms: ['android'] },
    { name: 'a', area: 'extra-cases', platforms: null },
    { name: 'b', area: 'extra-cases', platforms: ['web'] },
  ];
  // An added case that takes the name of an approved case of the platform runs as extra-cases/<name>.
  assert.deepEqual(caseIdsOf(all, 'web'), ['a', 'extra-cases/a', 'b']);
  assert.deepEqual(caseIdsOf(all, 'android'), ['a', 'b', 'extra-cases/a']);
});
