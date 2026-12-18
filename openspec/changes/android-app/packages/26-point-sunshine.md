# Package 26: sunshine at the crosshair

Wave 5. Read `00-common.md` first; design D4.8 to D4.11; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The crosshair's horizon, sun periods and state are computed at rest and shown: the state badge,
the headline, the strip with its progress, the sun line.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/engine/Point.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/panel/Badge.kt`, `Headline.kt`, `Strip.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/map/SunLine.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `Point`: at rest, the horizon through `Compute` (restartable as tiles arrive, INFO-2), then
   the day's periods and the state at the selected time; loading, unknown and error states
   (STATE-1); recomputation only when position or day changes; the stated horizon and sun of
   `Overrides`.
2. INFO-6 to INFO-8 and INFO-10 with the website's decisions (the badge before the periods,
   polar night, the strip's bands and progress, the sun line's length, style and symbol fill),
   the texts of PRIN-7.
3. The works of STEPS 6.16 for the horizon and the day in `Works`.

## Rules

INFO-2, INFO-6 to INFO-8, INFO-10, INFO-11, LIGHT-1, LIGHT-2, STATE-1, BUDGET-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule INFO-6`, `--rule INFO-7`, `--rule INFO-8`,
  `--rule INFO-10`: passed and failed with reasons.

## Out of scope

The overlay (27).
