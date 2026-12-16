# Package 28: my location

Wave 5. Read `00-common.md` first; design D5.1, D5.2, D8 7; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The location button asks for access, follows the device's position and shows it with its
accuracy; every notice of POS-3 appears.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/platform/AndroidLocation.kt` (body)
- `android/applib/src/main/kotlin/sunshine/app/state/LocationState.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/chrome/LocationButton.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/map/PositionDot.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `AndroidLocation` over `LocationManager` (no Play services): access, the request with both
   precisions, `shouldShowRequestPermissionRationale` for a remembered refusal, the switch,
   updates at the highest accuracy at most once a second from the fused provider where the
   platform has one (API 31 and newer) else GPS and network, never in the background (POS-5,
   ANDROID-2).
2. `LocationState`: idle, waiting, ready; a fresh position within 30 s (the website's decision),
   the last known position, stopping in the background and resuming at the return.
3. The button with its pulse through `Platform.ambient`, the dot, the accuracy circle, old
   positions dimmed, no direction (POS-4); the notices with their actions to the system settings
   (POS-3).

## Rules

POS-1 to POS-5, ANDROID-2, ANDROID-3, PRIVACY-2.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --capability my-location` in the background: passed
  and failed with reasons.

## Out of scope

The permission dialog's model (07, 32).
