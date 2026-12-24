# Package 02: scenario-harness

Wave 2. Read `00-common.md` first; then design D5, D6.1, D6.2, D6.4, D6.5, D6.7, D6.8, D7.6; STEPS
sections 2 to 5 and 9, `docs/test-report.md`; the rules below, in full, with their scenarios.

## Goal

The driver runs generated scenarios against the stub and the skeleton on the model device:
features, runner, world, clock, idle, the link, the simulated platform, the report, shards, the
base steps, the stub and the self-test.

## Files you own

- `ios/Sources/SunshineHarness/Features/**`, `Runner/**`, `World/World.swift`,
  `World/Clock.swift`, `World/Servers.swift` (the servers with their default answers only),
  `World/RequestLog.swift`, `Report/**`, `Commands/ScenariosCommand.swift`,
  `Commands/SelftestCommand.swift`
- `ios/Sources/SunshineHarness/Devices/Device.swift` (final: every member that the steps of every
  area need, D6.2 and D6.6), `Devices/Model/ModelDevice.swift`, `ModelSide.swift`,
  `ModelTouch.swift`, `ModelScreen.swift`, `ModelProcess.swift`, and
  `Devices/Model/Model<Area>.swift` and `Devices/Simulator/SimulatorDevice.swift` as stubs that
  answer `notOnThisDevice`
- `ios/Sources/SunshineHarness/Steps/Registry.swift`, `Steps/Base.swift` (steps 1, 3, 4, 51, 52,
  54, 79, 100, 102), and
  `Steps/{Network,Terrain,LocationStorage,DeviceLifecycle,GesturesControls,ElementsA11y,LayoutPixels,MapTiming}.swift`
  as empty registrations
- `ios/Sources/SunshineAgent/Link/**`, `Side/**` (the messages of D6.2 and their handlers'
  registry), `Simulated/**` but the clock, `Hook/**`, `Stub/**`,
  `Handlers/{Network,Terrain,LocationStorage,DeviceLifecycle,GesturesControls,ElementsA11y,LayoutPixels,MapTiming}.swift`
  as empty handlers
- `ios/harness/selftest/base.feature`, `isolation.feature`, `ios/harness/weights.json`,
  `ios/harness/steps/base.json`
- `ios/scripts/features.mjs`, `shards.mjs`, `weights.mjs`, `verify-model-report.mjs` and their
  tests
- `ios/Tests/SunshineHarnessTests/**` but `Cases/`, `ios/Tests/SunshineAgentTests/**` but the
  clock's
- `docs/test-report.md` (the iOS section: parts, the legend of modelled steps, how it is checked),
  `docs/trust-critical-files.md` (the rows of D7.6 for this wave's files, packages 03 and 05
  included)

## What to build

1. The Gherkin reader for exactly the format of STEPS 2; the registry by step number and pattern
   from `node tools/spec/vocabulary.mjs --json`, failing at start on a missing, double or
   differently-typed definition (missing ones are allowed only with `--allow-missing`, which the
   self-test of this wave uses and the gate of wave 3 removes).
2. The world: S and the advance loop of D5.4, the simulated servers with the defaults of STEPS 4,
   the request log, the seed of a scenario. `Side` over the link (length-prefixed JSON on POSIX
   sockets, binary frames) and directly; one test sends every message through a socket pair.
3. The simulated platform (`SunshineAgent/Simulated`): HTTP engine, connectivity, storage with
   `checkpoint` faults, location, background work, system services, the hook's records; idle as
   D5.3 points 1 to 3 (point 4 is package 05's).
4. `ModelDevice` as D6.4 says, with the teardown and `IsolationReport` of D6.5 and the restart on
   a leak. `Device.swift` in full: write each member with its doc comment saying which step uses
   it, so that packages 06 to 13 and 42 need not change it.
5. The stub (D6.7) with one element per role, a scene of stated colours, and commands for timers,
   requests, jobs and leaks; `base.feature` with a passing and a failing scenario per base step;
   `isolation.feature` with the pairs of D6.5 point 3.
6. The report writer (`docs/test-report.md`), written after every scenario; `--only`,
   `--failed-in`, `--shard`, `--seed`, `--fresh-process`, `--list`; the real-time limits of D6.8;
   `verify-model-report.mjs` as D6.4 says.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs selftest`: every scenario has its expected outcome; print the counts.
- `node ios/scripts/run.mjs scenarios --name "<one scenario of APPLE-1>" --allow-missing` runs to
  its first step without a definition and reports it by number.
- `node ios/scripts/run.mjs unit --module SunshineHarness,SunshineAgent`; `node --test
  ios/scripts/`.
- The isolation pairs fail when you break the teardown on purpose (show it once, then undo).

## What only macOS CI shows

The link over the simulator's loopback, the agent inside the app and point 4 of idle: package 05
and the gate of this wave.

## Out of scope

Steps other than the base ones (06 to 13). The case runner (03). `Devices/Simulator` beyond its
stub, Hands, scripts for the simulator, CI (05).
