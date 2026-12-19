# Emulator real ends

## Why

Four tests are still known limits on the emulator, all for one reason: the scenario runs in the
app's own process (the instrumentation's), so the harness cannot let the platform end that process
and go on. A location permission withdrawn after the launch ends the process (two my-location
scenarios); an update cannot be installed over the instrumented app (the self-test of step 209);
a grant "only this time" lives as long as the instrumented process (the self-test of step 29).
Decision 2 of the product owner (2026-12-18) asks for a runner that lets the process really end;
the survey of this change (option 1 of the decision put to the product owner on 2026-12-19) takes
the smallest such runner: real ends only where the in-process model cannot answer, ghosts
elsewhere.

Off-roadmap: harness work after the platform's change; no roadmap row.

## What Changes

- A scenario on the emulator may run in **phases**, one instrumentation each. A step that needs the
  platform to end the app's process writes a checkpoint, tells the host, and lets the platform end
  the process; the host does its part (an update, a wait for the platform) and starts the next
  phase, which takes the checkpoint up and goes on with the next step. The report has one entry a
  scenario, as before.
- Real ends: step 26 withdrawing a held location grant after the launch (the platform ends the
  process, as the probe shows); step 54 while a grant "only this time" is held (the platform takes
  the grant back after the process ends); step 209 (the host installs a build with a higher
  version code over the closed app).
- The checkpoint carries S, the world's clock, the request log, the positions, the self-test's
  stub and the saved state of the app's activity. A part of the world that cannot be carried fails
  the step by name; nothing is dropped silently.
- `android/scripts/emulator-probe-lifecycle.sh`: the probe of what the platform does at a real
  end (kept as `emulator-probe.sh` is, no job).
- The build adds an update APK (version code 101); the host restores the delivered APK after a
  scenario that updated.
- `android/known-limits.json`: its four entries go; with the list empty, the gate goes too
  (decision 4): the file, `known-limits.mjs`, its steps in CI and the verify script, and the rule
  in CLAUDE.md.
- `openspec/STEPS.md` 1.6: 4.8 says how the emulator ends the app's process (the product owner
  approves the text in the pull request).

## Non-goals

- The other ends of the process (steps 54 without a grant once, 58, 59, 60, 61, 219, 254) keep the
  ghost model; moving them is option 2 of the decision, later, on this runner.
- No driver in a process of its own, no agent in the app (option 3).
- No change to the app or the spec.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: QA-3 (the known limits end), QA-6 (between phases no instrumentation runs;
  the host fails a scenario whose app the platform started meanwhile), GEN-19 and STEPS.md 4.8.
- Trust-critical files (QA-8): `openspec/STEPS.md`, `android/scripts/emulator-run.mjs`,
  `android/known-limits.json` (deleted), `.github/workflows/ci.yml`, `scripts/verify-local.sh`,
  `CLAUDE.md`.
