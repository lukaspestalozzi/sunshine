#!/usr/bin/env node
// Which of the iPhone app's test jobs CI runs now, from ios/harness/ci.json. Trust-critical (QA-8):
// a job that is not named there does not run, and the job's log says so.
//
//   node ios/scripts/ci-plan.mjs [--has <job>]
//
// While the app is in work, most of its scenarios cannot pass yet, and macOS runners are scarce. The
// workflow has every job of design D7.1 from the start, and this list switches them on. Without an
// option it prints `jobs= …` for GITHUB_OUTPUT: the job `ios-build` hands it to the jobs that wait
// for it. With --has it prints `run=true` or `run=false`, for a job on Linux that waits for none.
//
// The jobs: cases, model, selftest, selftest-complete (the self-test asks for a scenario of every
// step), scenarios, process, timing, devices, ios26. `report-ios` runs with scenarios.
//
// Exit codes: 0 printed; 2 the file is not readable or names an unknown job.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_ROOT, parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';

export const PLAN = 'ios/harness/ci.json';
export const JOBS = ['cases', 'model', 'selftest', 'selftest-complete', 'scenarios', 'process', 'timing', 'devices', 'ios26'];

/** The jobs that are switched on. */
export function readPlan(root = DEFAULT_ROOT) {
  const { jobs } = JSON.parse(readFileSync(path.join(root, PLAN), 'utf8'));
  if (!Array.isArray(jobs)) throw new UsageError(`${PLAN}: "jobs" is no list`);
  for (const job of jobs) if (!JOBS.includes(job)) throw new UsageError(`${PLAN}: unknown job ${job}: one of ${JOBS.join(', ')}`);
  return jobs;
}

async function main(argv) {
  const args = parseArgs(argv, { values: ['has'] });
  const jobs = readPlan(args.root);
  if (args.has === undefined) {
    // Spaces around each name, so that the workflow finds ` selftest ` and not a part of another.
    console.log(`jobs= ${jobs.join(' ')} `);
    return 0;
  }
  if (!JOBS.includes(args.has)) throw new UsageError(`--has ${args.has}: one of ${JOBS.join(', ')}`);
  const on = jobs.includes(args.has);
  if (!on) console.error(`the job ${args.has} is switched off in ${PLAN}`);
  console.log(`run=${on}`);
  return 0;
}

await run(main, import.meta.url);
