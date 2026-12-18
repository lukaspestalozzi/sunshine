# Emulator overhead

## Why

An emulator scenario took 9.1 to 9.6 s on CI (60 my-location scenarios), of which the steps were
about 6 s. The rest was fixed overhead that every scenario pays: the host's reset, the
instrumentation's start and end, the scenario's start and finish. The emulator's jobs are capped
by the Free plan's 20 concurrent jobs (decision 3 of the product owner, 2026-12-18), so the only
lever for speed that remains is the time a scenario takes (decision 2: per-scenario overhead among
the first small fixes).

Off-roadmap: harness work after the platform's change; no roadmap row.

## What Changes

- The emulator's runs measure where a scenario's time goes and say so in their summary: the
  host's phases (reset, the instrumentation's command, the log's read), the instrumentation's own
  phases (process start, read, setup, start, steps, finish), the time of each step number, and the
  parts of the scenario's finish and of each launch (`emulator-run.mjs`, `ScenarioRun`,
  `ScenarioOnDevice`, `EmuDevice.part`).
- The scenario's finish no longer waits for the platform to destroy the app's activities: each
  becomes a ghost at once (`EmuAppProcess.end`), and the host's `pm clear` before the next
  scenario removes the task with the process. 1.3 s less a scenario.
- The runner counts a ghost's skipped stop down as AndroidX's runner counts a stop
  (`HarnessRunner`), so that its end does not wait 2 s for an activity that will never report its
  stop. This wait also held every scenario that ended the app's process before (steps 58, 59, 61,
  254).

## Non-goals

- No change to the app, the spec or STEPS.md, and no step's semantics changes.
- No change to the number of jobs or the plan (decision 3).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: DX-3 (the emulator's jobs take less time). BUDGET-2 is not touched: the
  timing tests measure the app, not the harness's overhead.
- Trust-critical files (QA-8): step definitions and the harness code they use
  (`android/app/src/*/kotlin/**`, `android/harness/**`) and the test configuration
  (`android/scripts/**`).
