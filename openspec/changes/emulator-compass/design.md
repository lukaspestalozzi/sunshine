# Design

## Context

The probe (change `emulator-probe`) found no heading sensor on the API 37 and 31 images, sensors
that report all the time, the console reachable from the guest only with the host's token, no
gRPC, and the sensor service's data injection mode accepted from the shell.

## Decisions

### D1. The sensor service's injection mode, not the console

The console sets the emulator's sensors, but they report before step 203 too, against STEPS.md
("before this step the device reports no heading"). In an injection mode the hardware's events do
not reach listeners, so "no heading" holds until step 203 injects one.

Alternatives considered:
- The console from the guest with the host's token passed as an instrumentation argument: works
  (probe), but cannot hold "no heading before the step".
- gRPC or a host bridge (`adb reverse`): not started on the CI emulator, and `adb reverse` failed on
  API 37 in the probe.
- `hw.sensors.heading=yes` in the AVD: untried; not needed, the orientation sensor carries the
  heading for the stub.

### D2. The HAL bypass mode on API 34 and later

In the older data injection mode the emulator's HAL refused to activate a sensor ("Error
activating sensor 3 (Invalid argument)", try 1), so listeners got nothing. The HAL bypass mode
(Android 14, debug builds; the CI images are) leaves the HAL in its normal mode, reads only
injected events, and keeps them out of the HAL (AOSP `SensorDevice::setMode`). The injecting
client asks for it with `SensorManager.initDataInjection(true, 4)` (system API, by reflection).
Below API 34 the data injection mode is the fall-back; no compass scenario runs there today.

### D3. Back to normal until it is

The emulator's HAL now and then refuses the switch back to normal (`setOperationMode failed for
SubHal`), after which the service stays in its injection mode without a package and takes no
injected events (try 3: `Mode : HAL_BYPASS_REPLAY_DATA_INJECTION :`). The compass asks for the
normal mode until the service reports it (5 quick requests at the end; at the start, then every
100 ms for up to 3 s), and takes an injection mode only when the service names the app's package.
The goldfish HAL refuses while any sensor is active (`MultihalSensors::setOperationMode`), so the
end, while the app's listeners are still registered, may not get it; the start, after the last
scenario's process has ended, does (PR 53's CI: five quick requests at a start were not enough).

### D4. The stub reads the orientation sensor where there is no heading sensor

The self-test's stub listened to `TYPE_HEADING` only, which the emulator lacks.
An injected sensor reports again and again while the device lies still, so the stub logs a
heading once and again only when it changes; otherwise step 203's late listener saw it twice.

### D5. A step waits for the reading on its way to a new listener

A listener that registers while a heading is reported gets the next injection, up to 50 ms later
on real time; the check that followed sometimes came first (PR 53's CI: `log` without the
heading). The emulator's device names that reading as a motion of the platform (STEPS.md 5.2),
as it does the on-screen keyboard, for at most 100 ms after it first sees the listener in the
process's sensor managers (`SystemSensorManager.mSensorListeners`, hidden API): each context has
its own, so the application's, the instrumentation's target context's (the stub's) and the
activity's are read.

## Verification

Temporary CI job on the default image (removed before the pull request): try 4 (run 50321152876)
passed both step 203 self-tests and the my-location heading scenario; try 5 (run 50326397367) ran the map
self-test, 62 of 62 as expected, step 235 among them.

## Risks

- Hidden system APIs by reflection (`initDataInjection`, `injectSensorData`,
  `isDataInjectionSupported`): a later platform may change them; the step then fails and says so.
