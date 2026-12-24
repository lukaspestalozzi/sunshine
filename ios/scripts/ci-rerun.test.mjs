// The tests of ci-rerun.mjs, with jobs as GitHub's API gave them for the run 51054875075 of the spikes
// (22 December 2026), cut to the fields that are read, and with a program in place of `gh`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hadNoRunner, judge, REPORT, times } from './ci-rerun.mjs';

const recorded = [
  {"name": "s4-macos-26", "status": "completed", "conclusion": "success", "runner_id": 1000013834, "runner_name": "GitHub Actions 1000013834", "steps": [{"name": "Set up job", "status": "completed", "conclusion": "success", "started_at": "2026-12-22T12:16:27Z"}, {"name": "Run the spike", "status": "completed", "conclusion": "success", "started_at": "2026-12-22T12:16:50Z"}]},
  {"name": "s2-xcode-27", "status": "completed", "conclusion": "cancelled", "runner_id": 0, "runner_name": "", "steps": []},
  {"name": "s1-xcode-27", "status": "in_progress", "conclusion": null, "runner_id": 1000013916, "runner_name": "GitHub Actions 1000013916", "steps": [{"name": "Set up job", "status": "completed", "conclusion": "success", "started_at": "2026-12-22T13:02:09Z"}, {"name": "Run the spike", "status": "in_progress", "conclusion": null, "started_at": "2026-12-22T13:02:31Z"}]},
  {"name": "s3-macos-26", "status": "completed", "conclusion": "cancelled", "runner_id": 0, "runner_name": "", "steps": []},
  {"name": "s6-xcode-27-2", "status": "completed", "conclusion": "failure", "runner_id": 1000013915, "runner_name": "GitHub Actions 1000013915", "steps": [{"name": "Set up job", "status": "completed", "conclusion": "success", "started_at": "2026-12-22T13:00:09Z"}, {"name": "Run the spike", "status": "completed", "conclusion": "failure", "started_at": "2026-12-22T13:00:32Z"}]}
];
const job = (name) => recorded.find((j) => j.name === name);
const skipped = { name: 'after it', status: 'completed', conclusion: 'skipped', runner_name: '', steps: [] };

test('tells a job without a runner from one that failed', () => {
  assert.deepEqual(recorded.filter(hadNoRunner).map((j) => j.name).sort(), ['s2-xcode-27', 's3-macos-26']);
  assert.deepEqual(judge(recorded), { lost: ['s2-xcode-27', 's3-macos-26'], failed: ['s6-xcode-27-2'] });
  // Cancelled while it ran: no job of these.
  assert.deepEqual(judge([{ ...job('s6-xcode-27-2'), conclusion: 'cancelled' }]).failed, ['s6-xcode-27-2']);
  assert.deepEqual(judge([skipped, job('s4-macos-26')]), { lost: [], failed: [] });
});

test('the report that lacks the part of a dropped job is made again with it, and hides no other failure', () => {
  const report = { ...job('s6-xcode-27-2'), name: REPORT };
  const workflow = readFileSync(fileURLToPath(new URL('../../.github/workflows/ci.yml', import.meta.url)), 'utf8');
  assert.ok(workflow.includes(`    name: ${REPORT}\n`));
  assert.deepEqual(judge([job('s2-xcode-27'), report]), { lost: ['s2-xcode-27'], failed: [] });
  assert.deepEqual(judge([job('s2-xcode-27'), report, job('s6-xcode-27-2')]).failed, ['s6-xcode-27-2']);
  assert.deepEqual(judge([report]).failed, [REPORT]);
});

/** Runs the script in a folder of its own, against a `gh` that answers with these jobs. */
function rerun(jobs, { notes, status = 'completed' } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ci-rerun-'));
  try {
    mkdirSync(path.join(root, 'docs/generation'), { recursive: true });
    const file = path.join(root, 'docs/generation/ios-ci-notes.md');
    if (notes) writeFileSync(file, notes);
    writeFileSync(path.join(root, 'run.json'), JSON.stringify({ status, head_sha: '0123456789abcdef' }));
    writeFileSync(path.join(root, 'jobs.json'), JSON.stringify([{ jobs: jobs.slice(0, 1) }, { jobs: jobs.slice(1) }]));
    writeFileSync(path.join(root, 'gh'), `#!/bin/sh\necho "$*" >> "${root}/calls"\ncase "$*" in */jobs*) cat "${root}/jobs.json" ;; api*) cat "${root}/run.json" ;; esac\n`);
    chmodSync(path.join(root, 'gh'), 0o755);
    const script = fileURLToPath(new URL('./ci-rerun.mjs', import.meta.url));
    const r = spawnSync(process.execPath, [script, '77', '--repo', 'a/b', '--root', root], { encoding: 'utf8', env: { ...process.env, PATH: `${root}:${process.env.PATH}` } });
    let written = null;
    try {
      written = readFileSync(file, 'utf8');
    } catch {}
    return { code: r.status, out: r.stdout + r.stderr, calls: readFileSync(path.join(root, 'calls'), 'utf8'), notes: written };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('starts dropped jobs again and notes it, at most three times for a commit', () => {
  const jobs = [job('s4-macos-26'), job('s2-xcode-27'), skipped];
  let notes;
  for (let i = 1; i <= 3; i++) {
    const r = rerun(jobs, { notes });
    assert.equal(r.code, 0, r.out);
    assert.match(r.calls, /^api -X POST repos\/a\/b\/actions\/runs\/77\/rerun-failed-jobs$/m);
    assert.equal(times(r.notes, '0123456789abcdef'), i);
    assert.match(r.notes, /\| 77 \| 01234567 \| s2-xcode-27 \| 20\d\d-/);
    notes = r.notes;
  }
  const fourth = rerun(jobs, { notes });
  assert.equal(fourth.code, 1);
  assert.doesNotMatch(fourth.calls, /rerun/);
  assert.equal(fourth.notes, notes);
});

test('never starts a job again that failed, nor anything of a run that goes on', () => {
  const failed = rerun(recorded);
  assert.equal(failed.code, 1);
  assert.match(failed.out, /failed: s6-xcode-27-2/);
  assert.doesNotMatch(failed.calls, /rerun/);
  assert.equal(failed.notes, null);
  assert.equal(rerun([job('s4-macos-26')]).code, 0);
  assert.equal(rerun([job('s2-xcode-27')], { status: 'in_progress' }).code, 2);
});
