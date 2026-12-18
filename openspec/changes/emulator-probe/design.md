# Design

## How the probe ran

A temporary job started the emulator with `emulator.sh <profile>` and ran
`emulator-probe.sh <profile>` on `default` (API 37, `android-37.0;google_apis`, emulator
37.3.10) and `android-12` (API 31), three rounds on 2026-12-18 (CI runs 50301642828,
50302481551, 50303211398 and 50304389840). Each round fixed what the round before had probed wrongly.

## Findings

| Question | API 37 | API 31 | Means for the next changes |
| --- | --- | --- | --- |
| A heading sensor (type 42) | None: the guest lists no `android.sensor.heading`, the console says `heading: disabled` | None | Step 203 uses the orientation sensor and the fused rotation vector, which the images have (Goldfish orientation, AOSP rotation vector and orientation). |
| A heading sensor in the AVD | The emulator's `hardware-properties.ini` has `hw.sensors.heading` ("automotive", default `no`); not tried with `yes` | Same emulator | A later try may give API 37 a real `TYPE_HEADING`. |
| Sensor data injection | `dumpsys sensorservice data_injection com.sunshine.app` is accepted from the shell: the service reports `Mode : DATA_INJECTION : com.sunshine.app`; `dumpsys sensorservice enable` sets it back. Every Goldfish sensor carries the `data-injection` flag. | Same | In injection mode the hardware's events stop and only injected ones reach listeners, so the definitions can hold "no heading before step 203" and inject the heading at step 203 (change `emulator-compass`, to be tried). |
| The console's sensors | `adb emu sensor set orientation 90:0:0` is read back | Same | The emulator's sensors can be set. |
| The console from the guest | `10.0.2.2:5554` answers; after `auth <token>` (the host's `~/.emulator_console_auth_token`, 16 bytes) `sensor set` works from inside the guest | Same | The instrumentation can set the compass itself when the host passes the token as an instrumentation argument; no host bridge is needed. |
| gRPC | Not listening (emulator.sh starts no `-grpc`); no discovery file | Same | Not needed while the console works. |
| `adb reverse` | Set and listed, but the guest read nothing through it in three rounds | Works (`hello-from-host`) | Not relied on. |
| System-owned test providers (`cmd location providers`) | Refused until the shell may mock locations; after `appops set com.android.shell android:mock_location allow` add, enable, set and remove all succeed. The shell sets no elapsed time of its own (`--time` only). | Same | The shell route cannot carry the elapsed times that the harness's positions need (`ElapsedStamps`). The providers are therefore added by a component of the test APK, in the test package's process, which can set them (change `emulator-dialog-providers`). |
| "Connected without internet" | With the probe URLs (`captive_portal_http_url`, `_https_url`, `_fallback_url`, `_other_fallback_urls`) at the closed port `10.0.2.2:9`, mobile data off (`svc data disable`) and Wi-Fi switched off and on, Wi-Fi is back after 6 s with INTERNET and without VALIDATED, and stays so for 88 s. `cmd connectivity reevaluate <netId>` exists but alone changes nothing. | Same after 3 s; `reevaluate` does not exist | Real-time scenarios can produce it on both images. |
| A reboot | 24 s from `adb reboot` to `sys.boot_completed` | 26 and 30 s | Reboot scenarios cost about half a minute each and belong in a job of their own. |

Follow-up from change `emulator-compass`: in the plain data injection mode the emulator's HAL
refuses to activate a sensor, so listeners get nothing; the HAL bypass mode
(`hal_bypass_replay_data_injection`, API 34 and later) works.

The research's statement that the emulator would have a heading sensor on the newest images was
inferred from the device sources; the probe shows that emulator 37.3.10 does not feed one.

## Decisions

- **Keep the script, run no job.** The findings depend on the emulator and the images; the
  script is how to read them again after an update. A job on every push would cost a runner for
  nothing that a test needs.
