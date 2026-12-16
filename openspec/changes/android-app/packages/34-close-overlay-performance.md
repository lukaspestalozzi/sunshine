# Package 34: closing the overlay and performance

Wave 6. Read `00-common.md` first; design D5, D6.2, D8, D9; the rules behind your capabilities,
in full.

## Goal

Every scenario of `sun-and-shade-overlay` and `performance` that runs on the JVM passes (92
behaviour scenarios in all), or is reported as a conflict with the spec; their emulator failures
are fixed where the artifacts show the cause.

## How a closing package works

- You start from the failed scenarios of your capabilities in your task message: the JVM's and
  the emulator's, grouped by the step or module at fault where that was visible. Run one again
  with `node android/scripts/run.mjs scenarios --name "<scenario>"`; run a capability with
  `--capability <name>` in the background and poll. The emulator's failures come with their
  artifacts (screenshot, tree, request log); you cannot run them.
- For each failure decide, with evidence, where the fault lies: the app; a step definition, a
  JVM model or the harness (it contradicts its row in `openspec/STEPS.md`); or the spec (the
  scenario cannot pass in any implementation of the rule). Fix the app or the definition. A
  conflict with the spec stays red and is reported with the scenario, the rule and the evidence
  (QA-2). Never change a scenario, an expected value or a tolerance, and never make a definition
  read less than its row says.
- A scenario green on the JVM and red on the emulator: the JVM model is the first suspect (risk
  R3). Fix what the artifacts show plainly; leave the rest to package 40 and say so.
- You may change any file under `android/` that a fix needs. Five other closing packages work at
  the same time, and the website's run lost time to two closers fixing one cause twice: keep
  each fix small and in the module at fault, one commit per fix with the scenario's name in its
  body, do not reformat or move code. Before you fix a module of another closer's capabilities,
  say so first in your delivery. After a change to a shared module (`platform/`, `data/`,
  `engine/`, `state/Router.kt`, `ui/look/`, `harness/run/`, `harness/world/`, `harness/ui/`),
  run every capability that uses it, not only yours.
- A fix in a module gets a unit test where the fault can be shown without the scenario.

## Files you own

- no file of your own: any file under `android/` that a fix needs, as the section above says

## What to build

1. Close your capabilities as the section above says.
2. Write the list of what stays red, each with its reason, into your delivery; the lead copies
   it to the report.

## Rules

OVL-1 to OVL-9, BUDGET-1 to BUDGET-6. For `performance`: the 25 timing scenarios count on the
emulator (package 40); here make `run.mjs timing` pass on the JVM with room to spare, give the
same verdict 3 times, and report every measurement with its bound.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --capability <name>` for each of yours: give passed
  and failed per capability, and each remaining failure with its reason.
- `node android/scripts/run.mjs cases` still passes.

## Out of scope

The other capabilities, unless a fix of yours needs their module. The emulator-only scenarios
(40).
