# Design

## Context

`EmuPositions` gave positions through test providers added with
`LocationManager.addTestProvider` from the instrumentation, which runs in the app's process and
uid. The platform then records the app's package as the providers' identity, and
PermissionController treats a location provider package as one that may hold coarse access
without asking. The probe (change `emulator-probe`) showed that test providers added by another
package carry that package's identity.

## Decisions

### D1. A content provider in the test APK feeds the providers

`PositionFeeder` is declared in the test APK's manifest and runs in the test package's process
(uid of `com.sunshine.app.test`). Its `call` methods `add`, `remove` and `set` wrap
`addTestProvider`, `removeTestProvider` and `setTestProviderLocation`; it answers only calls from
the app's uid. The test package gets `android:mock_location` through appops, the app no longer.
`set` builds the `Location` with its time and `elapsedRealtimeNanos`, as before, so the app's
stamps (ElapsedStamps) are unchanged.

Alternatives considered:
- `cmd location providers` from the shell (API 31+): the probe showed it works once the shell has
  `mock_location`, but it cannot set the elapsed time of a position, which step 28 needs, and it
  is missing on API 29.
- Keep the app as provider and answer the dialog by hand: the dialog never comes, so there is
  nothing to answer.

The provider is Java: the test package's process loads only the test APK's own classes, without
the Kotlin standard library (try 1 crashed with `NoClassDefFoundError kotlin/jvm/internal/Intrinsics`).

### D2. `--force-queryable` for the test APK

From API 30 the app sees another package's provider only when it may query it. The test APK is
installed with `--force-queryable` on API 30 and later; the app's manifest is unchanged.

### D3. The approximate-only dialog's own text

Asked for coarse access alone, API 37 titles its dialog "Allow Sunshine to access this device's
approximate location?" (try 2, CI run 50305817047). The JVM's model showed the text of the dialog
for both precisions; it now shows this one, and the self-test's expected sentence for step 256
says it. The sentence was written when the emulator could not reach the dialog, so no run had
compared it with the platform.

## Verification

Temporary CI job (removed before the pull request) on the default image, location self-test and
my-location scenarios: try 2 (run 50305817047) showed providers owned by the test package, step 29's
choice reached, step 256 reached with the text above; try 3 (run 50309223421) ran both as expected with the entries removed.

## Risks

- The self-test runs on API 37 only; on API 29 to 33 the my-location scenarios run in the shards
  and show whether the feeder works there.
