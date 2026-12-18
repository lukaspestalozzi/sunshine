# Package 05: steps of the network and the requests

Wave 3. Read `00-common.md` first; design D5.2 to D5.4, D6.2; `openspec/STEPS.md` sections 3 to
5 and 6.2 and 6.13, 4.1 in full, with every scenario that uses your steps (`node
tools/spec/list.mjs --platform android` prints each scenario with its step numbers: filter it
with a line of Node).

## Goal

Steps 5 to 19 and 163 to 176 and 262 work: the servers answer by the scenario's rules, the
device is online, offline, metered or without internet, and every request check reads the
harness's own log.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/steps/Network.kt`,
  `android/harness/src/main/kotlin/sunshine/harness/world/Rules.kt`, `HttpCacheModel.kt` (unused
  on Android unless a rule needs it: the app keeps tiles itself; say what you did with it),
  additions to `RequestLog.kt`'s queries in a new file `RequestChecks.kt`
- `android/app/src/test/kotlin/sunshine/jvm/device/JvmRadio.kt`;
  `android/harness/src/main/assets/selftest/network.feature`; unit tests

## What to build

1. Each step gets its definition in your steps file, registered by number, and at least one
   passing and one `@fails-at-<n>` self-test scenario in your feature file, with the stub's
   stages they need. A check reads the world, the tree or the screen at idle and never waits;
   its failure sentence names expected and actual.
2. The rules of 6.2 over `Servers`: `{requests}` selectors of STEPS 3, later rules over earlier
   ones as 4.1 says, status and headers, durations on S, held and released, not accepted,
   network errors, the defects of step 15 (each as bytes the real server could send), sizes
   (17), the places of step 18 as Photon's JSON, a tile changing (19: new body and validator).
3. `JvmRadio`: Robolectric's `ConnectivityManager` with the default network's capabilities
   (validated, not metered; mobile data; no internet; none) and the callbacks the platform
   sends, in the platform's order. Document it as a model.
4. The request checks of 6.13 over the log only (web report R4: never over what the app says it
   requested): counts by kind and window of S, forms of addresses, headers, concurrency (174)
   and rate (175) computed from the log's start and end instants, query parameters (262),
   coordinates (176) in any spelling of the position.

## Rules

NETW-1 to NETW-9, SRC-1, PRIVACY-2, QA-6.

## Checks (beside the common ones)

- `node android/scripts/run.mjs selftest --feature <yours>` passes, three times with the same
  results; every step of yours ran, passing and failing.
- List each model you wrote for the JVM (STEPS 4.8) and each step whose emulator form is left to
  package 32.

## Out of scope

Other sections' steps. The emulator's device parts (33, 32). The app.
