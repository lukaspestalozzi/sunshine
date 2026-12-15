// The steps of a case scenario (openspec/STEPS.md 6.17, 2.5): 199 to 201. Package 06.
//
// A case scenario names its case, runs it with the case runner of tests/cases/ (QA-4, design
// D6.1) and checks its result. The case runs as `pnpm --dir web test:cases` runs it: in a worker
// thread of its own (empty caches, no network), with the app's own calculations. The report takes
// the case scenarios from the case runner (D6.4); these steps make a case scenario runnable like
// any other. None of them needs the app or a browser.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { runPool } from '../cases/pool.ts';
import { describeResult } from '../cases/report.ts';
import { CASE_DIRS, type CaseRef, type CaseResult, listCases } from '../cases/run.ts';
import { arg, text } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import { REPOSITORY, WEB } from '../harness/vocabulary.ts';
import type { World } from '../harness/world.ts';

/** The self-test's own cases, which only a scenario of the self-test can name: a case that fails for good,
 *  so that step 201 can be shown to fail (D6.2). */
export const SELFTEST_CASES = path.join(WEB, 'tests', 'selftest', 'cases');

interface CaseState {
  readonly ref: CaseRef;
  result: CaseResult | null;
}

const cases = new WeakMap<World, CaseState>();

const named = (world: World): CaseState => {
  const state = cases.get(world);
  if (state === undefined)
    throw new Error('no case is named: a case scenario starts with `the case {text}` (step 199)');
  return state;
};

// 199: the case {text}
// The case of that folder name in spec/cases/ or spec/extra-cases/ whose `platforms` include the web, as the case
// runner lists them; in a scenario of the self-test also tests/selftest/cases/. A name that no case has fails the
// step. The case is read when it runs (step 200): a malformed case fails there, as in the case runner.
defineStep(199, async (world, call) => {
  const name = text(arg(call, 'text'));
  let ref = listCases(REPOSITORY).find((c) => c.name === name);
  const own = path.join(SELFTEST_CASES, name);
  if (ref === undefined && world.scenario.selftest && /^[a-z0-9][a-z0-9-]*$/.test(name) && existsSync(own))
    ref = { name, dir: own };
  if (ref === undefined)
    throw new Error(`no case of the web is named ${name} (the cases are the folders of ${CASE_DIRS.join('/ and ')}/)`);
  cases.set(world, { ref, result: null });
});

// 200: the case runs
// The case runner computes the case as QA-4 and spec/cases/README.md say: `runCase` of tests/cases/run.ts in a
// worker thread of its own (tests/cases/worker.ts), as `pnpm --dir web test:cases` runs every case. The step
// fails only where no case was named; the case's result, failed or passed, is step 201's to check. The case has
// the step's real-time limit (5.5: 60 s, 300 s in `sun-and-shade-overlay` and `performance`), where the case
// runner allows 20 min: a case that takes longer fails this step, never the case in the report.
defineStep(200, async (world) => {
  const state = named(world);
  const [result] = await runPool<CaseRef, CaseResult>([state.ref], {
    size: 1,
    worker: new URL('../cases/worker.ts', import.meta.url),
    timeoutMs: Math.max(1000, world.timeLeft()),
    failed: (task, reason, durationMs) => ({
      name: task.name,
      kind: null,
      result: 'failed',
      durationMs: Math.round(durationMs),
      findings: [],
      message: reason,
    }),
  });
  state.result = result ?? null;
});

// 201: the result of the case is as expected
// Passes when the case runner holds the case as passed: every field of its `[expected]` passes within its
// tolerance, and nothing else failed it (spec/cases/README.md 2.7, 2.8). Else it fails with the runner's
// reasons and each failed value with its expected and computed value and its tolerance (DX-5).
defineStep(201, async (world) => {
  const state = named(world);
  if (state.result === null)
    throw new Error(`the case ${state.ref.name} has not run: \`the case runs\` (step 200) runs it`);
  if (state.result.result === 'passed') return;
  throw new Error(describeResult(state.result, 50).join('\n'));
});
