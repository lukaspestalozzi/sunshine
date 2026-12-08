#!/usr/bin/env node
// Self-tests of the checks (9.3 step 3): each check must fail where TEST-2, TEST-5 and TEST-7 say
// it fails, and pass otherwise. Runs in temporary copies; the repository is not changed.
//
//   node scripts/test-checks.mjs
// Trust-critical (PROJ-3).

import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, appendFileSync, readFileSync, symlinkSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, readCases, casePlatforms } from './lib/specs.mjs';

let failed = 0;
const expectExit = (label, want, cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  const ok = want === 0 ? r.status === 0 : r.status !== 0;
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${label} (exit ${r.status})`);
  if (!ok) {
    failed++;
    console.log((r.stdout + r.stderr).split('\n').slice(-8).join('\n'));
  }
};

const tmp = mkdtempSync(join(tmpdir(), 'sunshine-checks-'));
try {
  // --- The lock (TEST-5), in a clone with its own commits. ---
  const repo = join(tmp, 'repo');
  execFileSync('git', ['clone', '-q', '--no-local', '--depth', '1', `file://${ROOT}`, repo]);
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' });
  git('config', 'user.email', 'checks@example.invalid');
  git('config', 'user.name', 'checks');
  mkdirSync(join(repo, 'scripts'), { recursive: true });
  const runLock = (label, want, base) => {
    // The lock reads the repository it lives in; run a copy inside the clone.
    cpSync(join(ROOT, 'scripts/check-lock.mjs'), join(repo, 'scripts/check-lock.mjs'));
    cpSync(join(ROOT, 'scripts/lib'), join(repo, 'scripts/lib'), { recursive: true });
    try { symlinkSync(join(ROOT, 'scripts/node_modules'), join(repo, 'scripts/node_modules')); } catch { /* exists */ }
    expectExit(`lock: ${label}`, want, 'node', [join(repo, 'scripts/check-lock.mjs'), base], repo);
  };
  const commit = (msg) => { git('add', '-A', 'spec'); git('commit', '-q', '--allow-empty', '-m', msg); return git('rev-parse', 'HEAD').trim(); };
  const base = git('rev-parse', 'HEAD').trim();
  runLock('no change passes', 0, base);
  mkdirSync(join(repo, 'spec/extra-cases/extra-1-x'), { recursive: true });
  writeFileSync(join(repo, 'spec/extra-cases/extra-1-x/case.toml'), 'ref = ""\n');
  const withExtra = commit('add an extra case');
  runLock('a new extra case passes', 0, base);
  appendFileSync(join(repo, 'spec/extra-cases/extra-1-x/case.toml'), '# changed\n');
  commit('change it');
  runLock('a changed extra case fails', 1, withExtra);
  git('reset', '-q', '--hard', withExtra);
  git('mv', 'spec/extra-cases/extra-1-x', 'spec/cases/extra-1-x');
  commit('move it');
  runLock('a case moved unchanged to spec/cases passes', 0, withExtra);
  git('reset', '-q', '--hard', withExtra);
  appendFileSync(join(repo, 'spec/cases/ref-1/case.toml'), '# changed\n');
  commit('change an approved case');
  runLock('a changed value in spec/cases fails', 1, withExtra);
  git('reset', '-q', '--hard', withExtra);
  appendFileSync(join(repo, 'spec/SPEC.md'), '\n');
  commit('change the spec');
  runLock('a changed spec fails', 1, withExtra);
  git('reset', '-q', '--hard', withExtra);
  rmSync(join(repo, 'spec/testdata/manifest.csv'));
  commit('delete test data');
  runLock('deleted test data fails', 1, withExtra);
  git('reset', '-q', '--hard', withExtra);
  writeFileSync(join(repo, 'spec/extra-cases/extra-1-x/NOTES.md'), 'x\n');
  commit('add a file to an extra case');
  runLock('a file added to an existing extra case fails', 1, withExtra);

  // --- The report check (TEST-7). ---
  const gen = spawnSync('node', [join(ROOT, 'scripts/generate-features.mjs'), '--check'], { encoding: 'utf8' });
  const featureIds = [];
  if (gen.status === 0 && existsSync(join(ROOT, 'openspec/features'))) {
    const dir = join(ROOT, 'openspec/features');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.feature'))) {
      const text = readFileSync(join(dir, f), 'utf8');
      const feature = /^Feature: (.+)$/m.exec(text)[1];
      const lines = text.split('\n');
      lines.forEach((l, i) => {
        const m = /^\s+Scenario: (.+)$/.exec(l);
        if (m && /@web\b/.test(lines[i - 1])) featureIds.push(`${feature}: ${m[1]}`);
      });
    }
  }
  const caseIds = readCases().filter((c) => casePlatforms(c).includes('web')).map((c) => c.name);
  const entries = [
    ...featureIds.map((id) => ({ kind: 'scenario', id, status: 'passed' })),
    ...caseIds.map((id) => ({ kind: 'case', id, status: 'passed' })),
  ];
  const report = (label, want, list) => {
    const file = join(tmp, `report-${label.replace(/\W+/g, '-')}.json`);
    writeFileSync(file, JSON.stringify({ platform: 'web', entries: list }));
    expectExit(`report check: ${label}`, want, 'node', [join(ROOT, 'scripts/check-report.mjs'), 'web', file]);
  };
  report('a complete report passes', 0, entries);
  report('a case missing from the report fails', 1, entries.filter((e) => e.id !== caseIds[0]));
  if (featureIds.length) report('a scenario missing from the report fails', 1, entries.filter((e) => e.id !== featureIds[0]));
  report('an extra entry fails', 1, [...entries, { kind: 'scenario', id: 'nowhere: nothing', status: 'passed' }]);
  report('a duplicated entry fails', 1, [...entries, entries[0]]);
  report('a skipped entry fails', 1, entries.map((e, i) => (i === 0 ? { ...e, status: 'skipped' } : e)));
  report('a pending entry fails', 1, entries.map((e, i) => (i === 0 ? { ...e, status: 'pending' } : e)));
  report('an entry expected to fail fails', 1, entries.map((e, i) => (i === 0 ? { ...e, status: 'expected-to-fail' } : e)));

  // --- The rule check (TEST-2). ---
  const emptySpecs = join(tmp, 'empty-specs');
  mkdirSync(join(emptySpecs, 'x'), { recursive: true });
  writeFileSync(join(emptySpecs, 'x/spec.md'), '# x Specification\n\n## Purpose\nx\n\n## Requirements\n\n### Requirement: XYZ-1 Not a rule\nIt MUST.\n');
  expectExit('rule check: specs without the rules fail', 1, 'node', [join(ROOT, 'scripts/check-rules.mjs'), '--specs', emptySpecs]);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) {
  console.error(`[FAIL] ${failed} self-tests of the checks failed`);
  process.exit(1);
}
console.log('[PASS] the checks behave as TEST-2, TEST-5 and TEST-7 say');
