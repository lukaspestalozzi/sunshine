# Emulator driver

## Why

On the emulator every scenario runs inside the app's own process, as its instrumentation. So the
platform can never end that process during a scenario, the process never drops below the
foreground-service state that an instrumentation pins it at, and a process that the platform
starts by itself would run without the harness. The harness models the ends of the process
instead (ghosts), and four tests stay known limits because no model can answer them: a withdrawn
location permission (two my-location scenarios), the end of a grant "only this time" (self-test of
step 29) and an update (self-test of step 209).

Decision 2 of the product owner (2026-12-18) asks for a second runner, in an APK of its own, for
the scenarios of the app's lifecycle, with the world and S outside the app; an A/B measurement on
one shard then decides whether every scenario moves. On 2026-12-19 the product owner confirmed
this scope (option 3) over two smaller ones, because it gives the best end state.

Off-roadmap: harness work after the platform's change; no roadmap row.

## What Changes

- **A driver APK** (`:driver`, package `com.sunshine.driver`): a self-instrumenting test module in
  a process of its own. It runs the scenario: the steps, the world, S, the report. It outlives the
  app's process and acts on the platform as the user and the system do (UiAutomation as the shell,
  UI Automator for the platform's own windows).
- **An agent build of the app** (`app-agent.apk`): the delivered app's code with an agent, under
  the same application id. Its platform reaches the world in the driver over Binder, whoever
  starts its process; it has no route to a live server. The agent serves the driver's reads of the
  user interface, input, idle, Compose's clock and frame shots. The delivered APK stays free of it.
- **The user interface's reads behind one interface**, implemented over the app's own nodes in the
  process (the JVM and the in-process runner) and over the agent (the driver).
- **Real ends**: steps 26 (a withdrawal), 29 (a grant once and its end), 54, 58, 59, 61, 209 and 254
  run on the platform for real in the driver; steps 60 and 219 restart the device, with the
  driver's world saved and taken up again by the host.
- **Every scenario runs on the driver** (the product owner's decision of 2026-12-20): the lifecycle
  scenarios first, then all others after a full-suite comparison of both runners; the in-process
  runner and the ghost model go.
- **Known limits**: the four entries go as their tests pass on the driver; then the gate goes
  (decision 4).
- **STEPS.md 1.6**: 4.8 says how the emulator runs the app's lifecycle (the product owner
  approves the text in the pull request).

## Non-goals

- No change to the app's behaviour or to the spec. The agent build adds code beside the app's own;
  it changes none of it.
- Two emulator runners after this change: by the product owner's decision of 2026-12-20, every
  scenario moves to the driver in stage 4 and the in-process runner goes (design-stages-4-5.md, L1).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: QA-3, QA-6 (the agent build has no live network path), QA-8, GEN-19, DX-3
  (one more job), STEPS.md 4.8.
- Trust-critical files (QA-8): `openspec/STEPS.md`, `android/app/build.gradle.kts`, the new
  `android/driver/build.gradle.kts`, `android/scripts/emulator-run.mjs`, `android/scripts/apk.mjs`,
  `.github/workflows/ci.yml`, `scripts/verify-local.sh`, `android/known-limits.json`, `CLAUDE.md`.
