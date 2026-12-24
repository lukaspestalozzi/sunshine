#!/usr/bin/env node
// Which of the iPhone app's test jobs CI runs now, from ios/harness/ci.json. Trust-critical (QA-8):
// a job that is not named there does not run, and the job's log says so.
//
//   node ios/scripts/ci-plan.mjs [--all | --only <job> | --has <job> [--run <command line>]]
//
// While the app is in work, most of its scenarios cannot pass yet, and macOS runners are scarce. The
// workflow has every job of design D7.1 from the start, and this list switches them on. Without an
// option it prints `jobs=,…,` for GITHUB_OUTPUT: the job `ios-build` hands it to the jobs that wait
// for it; with --only that job alone, when it is on. With --has it prints `run=true` or `run=false`, for a job on Linux that waits for none.
// With --run it runs the command line when the job is on and gives its exit code, else it says that
// the job is off: the steps of scripts/verify-local.sh. With --all it fails unless every job is on, and
// names those that are off: `report-ios` asks so, because a job that is off is green or skipped without
// having run anything, and a pull request would pass without its evidence (QA-3).
//
// The jobs: cases, model, selftest, selftest-complete (the self-test asks for a scenario of every
// step), scenarios, process, timing, devices, restarts, ios27.
//
// Exit codes: 0 printed, or switched off; with --run the command's own; 1 with --all a job is off; 2 the
// file is not readable or names an unknown job.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_ROOT, parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';

export const PLAN = 'ios/harness/ci.json';
export const JOBS = ['cases', 'model', 'selftest', 'selftest-complete', 'scenarios', 'process', 'timing', 'devices', 'restarts', 'ios27'];

/** The jobs that are switched on. */
export function readPlan(root = DEFAULT_ROOT) {
  const { jobs } = JSON.parse(readFileSync(path.join(root, PLAN), 'utf8'));
  if (!Array.isArray(jobs)) throw new UsageError(`${PLAN}: "jobs" is no list`);
  for (const job of jobs) if (!JOBS.includes(job)) throw new UsageError(`${PLAN}: unknown job ${job}: one of ${JOBS.join(', ')}`);
  return jobs;
}

/** The jobs that are switched off. */
export const missing = (jobs) => JOBS.filter((job) => !jobs.includes(job));

async function main(argv) {
  const args = parseArgs(argv, { values: ['has', 'only', 'run'], flags: ['all'] });
  const jobs = readPlan(args.root);
  if (args.all) {
    if ([args.has, args.only, args.run].some((o) => o !== undefined)) throw new UsageError('--all goes with no other option');
    const off = missing(jobs);
    if (off.length > 0) console.log(`${PLAN} switches these test jobs off, so this run is no evidence for them (QA-3): ${off.join(', ')}. Add them to its list "jobs".`);
    else console.log(`every test job is switched on: ${jobs.join(', ')}`);
    return off.length > 0 ? 1 : 0;
  }
  if (args.has === undefined) {
    if (args.run !== undefined) throw new UsageError('--run needs --has <job>');
    // Commas around each name, so that the workflow finds `,selftest,` and not a part of another.
    if (args.only !== undefined && !JOBS.includes(args.only)) throw new UsageError(`--only ${args.only}: one of ${JOBS.join(', ')}`);
    console.log(`jobs=,${jobs.filter((job) => job === (args.only ?? job)).join(',')},`);
    return 0;
  }
  if (!JOBS.includes(args.has)) throw new UsageError(`--has ${args.has}: one of ${JOBS.join(', ')}`);
  const on = jobs.includes(args.has);
  if (!on) console.error(`the job ${args.has} is switched off in ${PLAN}`);
  if (args.run === undefined) console.log(`run=${on}`);
  else if (on) return spawnSync('bash', ['-c', args.run], { cwd: args.root, stdio: 'inherit' }).status ?? 2;
  return 0;
}

await run(main, import.meta.url);
