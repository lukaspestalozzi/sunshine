#!/usr/bin/env node
// Runs the timing scenarios (BUDGET-2, D6.3): the scenarios tagged `@timing`, in the Playwright
// project `timing`, in Chromium, with one worker, one after another, and writes the report part
// `timing` to reports/timing.json. Trust-critical (QA-8).
//
//   node scripts/timing.mjs [-- <arguments for Playwright Test>]
//
// Exit codes: 0 every timing scenario passed; 1 one failed; 2 the command could not run.

import { exitWith, runTiming, UsageError } from './scenarios.mjs';

await exitWith(() => {
  const argv = process.argv.slice(2);
  if (argv.length > 0 && argv[0] !== '--') throw new UsageError(`unknown argument ${argv[0]}`);
  return runTiming(argv.slice(1));
});
