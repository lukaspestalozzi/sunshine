# Package 22: settings, About and licences

Wave 4. Read `00-common.md` first; design D4.6, D8; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The settings are stored and take effect; `Settings`, `Custom resolution`, About and the licences
are complete.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/data/Settings.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/pages/Settings.kt`, `CustomResolution.kt`,
  `About.kt`, `Licences.kt`
- `android/applib/src/main/kotlin/sunshine/app/state/KeepScreenOn.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `Settings` as D4.6: read once before the first frame, each value falling back alone, one
   write per change; what a launch resets and what persists (STATE-3, STATE-4), also over an
   update.
2. Every setting of CFG-1 with its control, texts and effect (CFG-2): the choice dialogs, the
   opacity slider, units, `Start at`, keep screen on through `DeviceState` only while the map is
   in front (D8 12), the debug switches (CFG-4) as settings that 29 reads.
3. About (CFG-3): `Sunshine 0.1.0`, the links opened through `DeviceState.open`, the attribution
   of SRC-2; licences from `assets/licences.json` (D8 14) as a dialog (the website's decision).

## Rules

CFG-1 to CFG-4, STATE-3, STATE-4, SRC-2, KEEP-1.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --capability settings` in the background: passed and
  failed with reasons.

## Out of scope

The storage rows of the settings page that belong to offline maps (31).
