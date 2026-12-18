# Emulator compass

## Why

Step 203 ("the device reports the heading …") failed on the emulator: the emulator's sensors are
set from its console on the host, which the instrumentation could not reach, and STEPS.md also
wants no heading before the step, while the emulator's sensors report all the time. Four tests
were known limits for it: two self-test scenarios of step 203, the self-test of step 235 and the
my-location scenario "A reported heading shows no direction at the dot". Decision 2 of the product
owner (2026-12-18) fixes the compass among the first small fixes.

Off-roadmap: harness work after the platform's change; no roadmap row.

## What Changes

- `EmuCompass` (androidTest): at each scenario's start the platform's sensor service is put in an
  injection mode for the app's package, as the shell: the HAL bypass mode on API 34 and later
  (`dumpsys sensorservice hal_bypass_replay_data_injection`), else data injection. The hardware's
  events stop. Step 203 injects, through `SensorManager.injectSensorData` with the shell's
  permission, the events of a device lying flat towards the heading (heading sensor where there is
  one, orientation, accelerometer, magnetometer, as the JVM's model), every 50 ms until the end, so
  later listeners get it too. The scenario's end sets the service back to normal, asking again
  until it is.
- `EmuDevice` starts and finishes the compass; `EmuPositions.heading` delegates to it.
- The self-test's stub listens to the orientation sensor where the device has no heading sensor
  (the emulator has none).
- `android/known-limits.json`: the four entries of step 203 and 235 are removed.

## Non-goals

- No change to the app (it shows no heading), the spec or STEPS.md.
- No host bridge, console token or gRPC: the platform's own injection suffices.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Tooling only (`skip_specs: true`).

## Impact

- Spec rules touched: QA-3 (four known limits fewer), QA-6 (the simulated world reaches the
  platform's sensors).
- Trust-critical files (QA-8): `android/known-limits.json`.
