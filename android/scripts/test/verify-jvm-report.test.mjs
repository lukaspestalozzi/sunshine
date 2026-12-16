// The tests of verify-jvm-report.mjs (design D6.2): parts that hold every scenario of the JVM run
// once, passed, give exit 0; a missing scenario, a failed one and an @emulator scenario that the
// JVM does not run each give exit 1 and name the scenario. They list the repository's own specs.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { checkParts, expectedScenarios } from '../verify-jvm-report.mjs';

const SCRIPT = fileURLToPath(new URL('../verify-jvm-report.mjs', import.meta.url));
const ROOT = path.resolve(path.dirname(SCRIPT), '..', '..');
const COMMIT = 'a'.repeat(40);
const temps = [];
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

let listing;
let validateReport;
before(async () => {
  const { list } = await import(pathToFileURL(path.join(ROOT, 'tools/spec/list.mjs')).href);
  ({ validateReport } = await import(pathToFileURL(path.join(ROOT, 'tools/checks/lib/report.mjs')).href));
  listing = list(ROOT, { platform: 'android' }).scenarios;
});

const entry = (s, result = 'passed') => ({ capability: s.capability, name: s.name, result, durationMs: 1200 });
const part = (name, scenarios) => ({ format: 1, platform: 'android', commit: COMMIT, parts: [name], scenarios, cases: [] });

/** Two parts that split the JVM's scenarios between them, all passed. */
function goodParts() {
  const { expected } = expectedScenarios(listing);
  const all = [...expected.values()];
  return [part('jvm-shard-1', all.filter((_, i) => i % 2 === 0).map((s) => entry(s))), part('jvm-shard-2', all.filter((_, i) => i % 2 === 1).map((s) => entry(s)))];
}

function runWith(parts, extra = []) {
  const dir = mkdtempSync(path.join(tmpdir(), 'verify-jvm-'));
  temps.push(dir);
  const files = parts.map((p, i) => {
    const file = path.join(dir, `part-${i + 1}.json`);
    writeFileSync(file, JSON.stringify(p));
    return file;
  });
  return spawnSync(process.execPath, [SCRIPT, ...extra, ...files], { encoding: 'utf8' });
}

describe('verify-jvm-report', () => {
  it('expects the Android scenarios without @emulator, @case and manual checks', () => {
    const set = expectedScenarios(listing);
    assert.ok(set.expected.size > 900);
    assert.ok(set.emulator.size > 0);
    assert.ok(set.cases.size > 0);
    for (const s of set.expected.values()) {
      assert.ok(!s.generatedTags.includes('@emulator') && !s.generatedTags.includes('@timing') && s.kind === 'behaviour', `${s.capability}: ${s.name}`);
    }
    assert.equal(expectedScenarios(listing, { timing: true }).expected.size, set.expected.size + set.timing.size);
  });

  it('exits 0 when every scenario is there once and passed', () => {
    const r = runWith(goodParts());
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /all \d+ scenarios of the JVM run are in the 2 part\(s\) once, and passed/);
  });

  it('exits 1 and names a missing scenario', () => {
    const parts = goodParts();
    const removed = parts[0].scenarios.shift();
    const r = runWith(parts);
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes(`[missing] ${removed.capability}: ${removed.name}`), r.stdout);
  });

  it('exits 1 and names a failed scenario with its step', () => {
    const parts = goodParts();
    const failed = parts[1].scenarios[3];
    failed.result = 'failed';
    failed.failedStep = { index: 2, text: 'the app is launched', message: 'expected `a`, found `b`' };
    const r = runWith(parts);
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes(`[failed] ${failed.capability}: ${failed.name}: step 2 \`the app is launched\`: expected \`a\`, found \`b\``), r.stdout);
  });

  it('exits 1 on an @emulator scenario, which the JVM does not run', () => {
    const parts = goodParts();
    const emulator = listing.find((s) => s.generatedTags.includes('@emulator'));
    parts[0].scenarios.push(entry(emulator));
    const r = runWith(parts);
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes(`[extra] ${emulator.capability}: ${emulator.name}: an @emulator scenario, which the JVM does not run`), r.stdout);
  });

  it('finds a scenario in two parts, a skipped one, parts of two commits and an invalid part', () => {
    const parts = goodParts();
    const twice = parts[0].scenarios[0];
    parts[1].scenarios.push({ ...twice });
    parts[1].scenarios[0].result = 'skipped';
    parts[1].commit = 'b'.repeat(40);
    const findings = checkParts(
      [...parts.map((report, i) => ({ file: `p${i}`, report })), { file: 'bad', report: { format: 2 } }],
      expectedScenarios(listing),
      validateReport,
    );
    assert.ok(findings.some((f) => f.startsWith(`[twice] ${twice.capability}: ${twice.name}`)));
    assert.ok(findings.some((f) => f.startsWith('[skipped] ')));
    assert.ok(findings.some((f) => f.startsWith('[commit] the parts are of 2 commits')));
    assert.ok(findings.some((f) => f.startsWith('[invalid] bad: ')));
  });

  it('exits 1 when a part does not exist, and 2 on an unknown option', () => {
    assert.equal(spawnSync(process.execPath, [SCRIPT, path.join(tmpdir(), 'no-such-part.json')], { encoding: 'utf8' }).status, 1);
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--all'], { encoding: 'utf8' }).status, 2);
  });
});
