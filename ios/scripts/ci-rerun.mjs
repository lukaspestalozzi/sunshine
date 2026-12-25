#!/usr/bin/env node
// Starts the jobs of a CI run again that GitHub dropped without giving them a runner (design D7.2).
// Trust-critical (QA-8): a job that ran and failed is never started again by it (QA-3).
//
//   node ios/scripts/ci-rerun.mjs <run id> [--repo <owner/name>]
//
// It reads the run's jobs through `gh`. A job has had no runner when it failed or was cancelled with
// no step started and no runner's name. When every failed job is one of those, or was left out because
// of one, it starts the failed jobs again through GitHub's REST API and appends a row to docs/generation/ios-ci-notes.md,
// at most 3 times for a commit.
//
// Exit codes: 0 started again, or nothing failed; 1 a job really failed, or it was the fourth time;
// 2 the run is not over, or the command could not run.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';

const NOTES = 'docs/generation/ios-ci-notes.md';
const TIMES = 3;
/** The job that merges the parts. It runs also when a job of a part got no runner, and then fails for want of it. */
export const REPORT = 'iOS test report (QA-3)';
const HEAD = `# CI runs of the iPhone app that got no runner

\`node ios/scripts/ci-rerun.mjs <run>\` adds a row for each run whose only failures were jobs that GitHub
dropped before a step began, and starts those jobs again (design D7.2 of the change \`ios-app\`). Such a
job says nothing about the code.

| Run | Commit | Jobs without a runner | Started again (UTC) |
| --- | --- | --- | --- |
`;

/** Conclusions that make a run red. */
const RED = ['failure', 'cancelled', 'timed_out', 'startup_failure'];
const started = (job) => (job.steps ?? []).some((s) => s.conclusion !== 'skipped' && (s.status !== 'queued' || s.started_at));

/** Whether GitHub gave the job no runner. */
export const hadNoRunner = (job) => ['failure', 'cancelled'].includes(job.conclusion) && !job.runner_name && !started(job);

/**
 * What to do about a run's jobs, as GitHub's API gives them: { lost, failed }, the names of the jobs
 * without a runner and of those that failed by themselves. The report is no failure of its own while a
 * part has had no runner.
 */
export function judge(jobs) {
  const red = jobs.filter((j) => RED.includes(j.conclusion));
  const lost = red.filter(hadNoRunner).map((j) => j.name);
  // A scenario that failed makes its own job red too, so this leaves out no failure of a test.
  const failed = red.filter((j) => !hadNoRunner(j) && !(j.name === REPORT && lost.length > 0)).map((j) => j.name);
  return { lost, failed };
}

/** How often the notes say that a commit's jobs were started again. */
export const times = (notes, commit) => notes.split('\n').filter((l) => l.startsWith('|') && l.includes(`| ${commit.slice(0, 8)} |`)).length;

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new UsageError(`gh ${args.join(' ')}: ${r.stderr || r.error?.message}`);
  return r.stdout;
}

/** The jobs of a run's last attempt, page after page. With 100 a page GitHub now and then answers 502. */
export const jobsOf = (repo, id) => JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/actions/runs/${id}/jobs?per_page=30`])).flatMap((p) => p.jobs);

async function main(argv) {
  const args = parseArgs(argv, { positional: true, values: ['repo'] });
  const [id] = args.positional;
  if (!/^\d+$/.test(id ?? '') || args.positional.length > 1) throw new UsageError('one run id is required');
  const repo = args.repo ?? gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']).trim();
  const about = JSON.parse(gh(['api', `repos/${repo}/actions/runs/${id}`]));
  if (about.status !== 'completed') throw new UsageError(`the run ${id} is ${about.status}: wait for its end`);
  const { lost, failed } = judge(jobsOf(repo, id));
  for (const name of failed) console.log(`failed: ${name}`);
  for (const name of lost) console.log(`no runner: ${name}`);
  if (failed.length > 0) {
    console.log('ci-rerun: nothing is started again: a job failed');
    return 1;
  }
  if (lost.length === 0) {
    console.log('ci-rerun: no job failed');
    return 0;
  }
  const file = path.join(args.root, NOTES);
  const notes = existsSync(file) ? readFileSync(file, 'utf8') : HEAD;
  const before = times(notes, about.head_sha);
  if (before >= TIMES) {
    console.log(`ci-rerun: ${about.head_sha.slice(0, 8)} was started again ${before} times: no more`);
    return 1;
  }
  gh(['api', '-X', 'POST', `repos/${repo}/actions/runs/${id}/rerun-failed-jobs`]);
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  writeFileSync(file, `${notes.trimEnd()}\n| ${id} | ${about.head_sha.slice(0, 8)} | ${lost.join(', ')} | ${now} |\n`);
  console.log(`ci-rerun: ${lost.length} jobs started again (${before + 1} of ${TIMES} times); noted in ${NOTES}`);
  return 0;
}

await run(main, import.meta.url);
