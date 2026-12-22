# Package 42: simulator-device

Wave 3. Read `00-common.md` first; then design D5.3 point 4, D6.2, D6.3, D6.5, D6.6 (every row),
D7.3; all of `docs/generation/ios-spikes.md`; the rules below, in full, with their scenarios.

## Goal

Every member of `Device` works on the simulator: the system, the process, touches, the screen,
pixels and accessibility actions, by the spikes' decisions.

## Files you own

- `ios/Sources/SunshineHarness/Devices/Simulator/**`
- `ios/Hands/**`, `ios/Apple/Sources/SunshineAgentApple/**`
- `ios/Tests/SunshineHarnessTests/Simulator/**`

## What to build

1. `DeviceSystem` over `simctl` and Hands, row by row of D6.6: privacy, content size, appearance,
   the settings of step 48, language and 24-hour time by launch arguments, clear data, clear
   cache, install for step 209, shutdown and boot, the bundle's and container's readings.
2. `AppProcess`: start, the end kinds of steps 54, 58, 59, 61, 219, with what each waits for.
   `Touch`: the closed loops' primitives, pinch about a point, tilt as samples, typing, keys,
   pickers. `Screen`: snapshot with roles mapped to STEPS's, window metrics, screenshots.
3. `SunshineAgentApple`: pixels by S2, custom actions (87, 188), UI idle, per-scenario reset of
   the window. Every command has a time limit and an error that names it.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `run.mjs unit --module SunshineHarness --filter Simulator`: every `simctl` and Hands command
  against recorded outputs and a fake Hands.
- `run.mjs build`.

## What only macOS CI shows

Whether any of it works. The gate of wave 3 runs the complete self-test on the simulator; the
orchestrator sends you the log for a fix round.

## Out of scope

Step definitions (06 to 13). CI's workflow (05, then 40).
