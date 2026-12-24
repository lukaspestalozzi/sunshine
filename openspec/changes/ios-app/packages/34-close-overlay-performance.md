# Package 34: close-overlay-performance

Wave 6. Read `00-common.md` first; then design the whole design once; D6.6 and D9 again; the
report of the last simulator run (`ios-test-report.json`, the artifact the orchestrator names) and
the model run; the rules below, in full, with their scenarios.

## Goal

Every scenario of the capabilities `sun-and-shade-overlay`, `performance`, `sun-and-sunshine`,
`terrain` passes on the simulator, or is reported with the evidence that the spec, STEPS or the
platform is why it cannot. The timing scenarios hold on `ios-timing`, or the measurements are
reported with Linux's beside them.

## Files you own

- Any file under `ios/` that a failing scenario of your capabilities leads to, but: no step
  definition's meaning, no tolerance, no expected value, no file under `ios/harness/` other than
  `weights.json`. Two closers may need the same file: change as little as the fix needs, and say
  so first in your delivery; the orchestrator merges closers one by one.

## What to build

1. Start from the failures of your capabilities in the last full report. For each: reproduce on
   the model if its steps allow (`run.mjs scenarios --name`), else read the simulator's
   screenshot, idle report and log from the artifact; find the cause; fix the app, or the harness
   if the harness is wrong (then add a self-test scenario that would have caught it).
2. Ask the orchestrator for targeted simulator runs by listing them in an interim delivery
   (`ios-targeted` with `select=failed` or `rule`), at most 3 rounds; write each fix so that one
   run can confirm several.
3. What stays red: one line each, with the rule, the reading and why (GEN-6, QA-3).

## Rules and cases

Capabilities: `sun-and-shade-overlay` (65 scenarios), `performance` (26 scenarios),
`sun-and-sunshine` (28 scenarios), `terrain` (31 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --capability <each of yours>` on the model: counts.
- `run.mjs unit`, `style`, `cases`.
- The simulator's counts for your capabilities from the last targeted run, with the run's id.

## What only macOS CI shows

The verdict itself: only the simulator's report counts (D6.4).

## Out of scope

Other capabilities, unless a shared cause is yours to fix.
