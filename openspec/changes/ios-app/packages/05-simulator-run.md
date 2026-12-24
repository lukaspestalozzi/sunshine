# Package 05: simulator-run

Wave 2, second round (after 02, 03 and 04 are merged). Read `00-common.md` first; then design D1
(project, identity), D2, D5.3 point 4, D5.6, D6.1 to D6.3, D6.5, D7 (all); the spikes' decisions
in `docs/generation/ios-spikes.md`; the rules below, in full, with their scenarios.

## Goal

The app, the harness app and Hands build on macOS CI from one command; the driver reaches the kept
app process and Hands on a simulator; every job of D7.1 exists; the base self-test and one
scenario run on the simulator.

## Files you own

- `ios/Apple/Package.swift`, `ios/project.yml`, `ios/App/**`, `ios/Hands/**`
- `ios/Apple/Sources/SunshineAgentApple/**`, `ios/Apple/Sources/SunshineApple/**` (the scene and a
  minimal real platform; package 19 finishes it)
- `ios/Sources/SunshineHarness/Devices/Simulator/**` (02's stub `SimulatorDevice.swift` becomes
  yours), with `Simctl.swift`, `HandsClient.swift`, `SimulatorSide.swift`, `SimulatorTouch.swift`,
  `SimulatorScreen.swift`, `SimulatorProcess.swift` for the base steps
- `ios/scripts/simulator.mjs`, `app.mjs`, `ci-rerun.mjs` and their tests;
  `ios/harness/simulators.json`, `ios26.txt`, `gallery.json`
- `.github/workflows/ci.yml` (every iOS job of D7.1 that package 01 did not add),
  `scripts/verify-local.sh` (the remaining iOS steps)

## What to build

1. `project.yml` as D1 and D2 say: the two app targets with the same identity, both with Release
   settings for the simulator, Hands as a UI test bundle, the `Info.plist` keys of D1, the privacy
   manifest. `app.mjs`: the delivered binary holds no symbol of the agent, the harness or
   `WebPEncode`; the bundle's identity and keys; the zip.
2. `App/main.swift`: the delegates; `SceneController` (D5.6) by S4's decision; under `HARNESS` the
   agent's side client connects to the port of the launch arguments, and `newScenario` replaces
   the window's root (D6.5 steps 1 to 5). `SunshineAgentApple`: point 4 of idle, the window's
   capture by S2's decision, the pinch anchor.
3. Hands: one test method, the commands of D6.3 with coordinates, the snapshot as
   `ElementSnapshot`s, SpringBoard's alerts, orientation, Home and activate; by S1's decision A or
   B per action.
4. `simulator.mjs`: create, boot, wait, install, start Hands (`test-without-building`), start the
   driver, collect reports, screenshots and logs, delete the device; one simulator at a time.
   `SimulatorDevice`'s base parts and the restart of the process on a leak.
5. CI as D7.1 to D7.5: build once and upload; shards; `ios-process`, `ios-timing`, `ios-selftest`,
   `ios-devices`, `ios26`, `report-ios`, `ios-targeted` (`platform: ios`); the Linux jobs for the
   cases and the model run. Each job's command is a step of `verify-local.sh`. `ci-rerun.mjs` as
   D7.2, tested against recorded `gh` answers.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs build` and `unit --module SunshineHarness --filter Simulator` (the
  simctl wrapper and Hands client against a fake process and a socket pair).
- `node --test ios/scripts/`; a YAML parse of the workflow; `./scripts/verify-local.sh --quick`.
- `node ios/scripts/run.mjs app` on Linux exits 3 with the message of D2.

## What only macOS CI shows

Everything that makes this package real: the build, the link, Hands, the jobs. The gate of this
wave is its test; the orchestrator sends you CI's logs for a fix round. Write every script to fail
with the command and its output.

## Out of scope

The device parts of steps other than the base ones (42). The real platform beyond the scene (19).
