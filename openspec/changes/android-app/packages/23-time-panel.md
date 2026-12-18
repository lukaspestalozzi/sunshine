# Package 23: time and the information panel

Wave 4. Read `00-common.md` first; design D4.9, D4.10, D8 2; the rules below, in full, with
their scenarios; the website's decisions of your area in `docs/implementation-overview.md`
(GEN-3).

## Goal

The selected time and day exist with their steps; the panel shows the chips, the pickers, the
time tape and the details, without the sunshine values.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/state/Selection.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/panel/Panel.kt`, `Chips.kt`, `Pickers.kt`,
  `TimeTape.kt`, `Details.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `Selection`: `Now` following S, a selected time, the selected day in the crosshair's zone
   (CLOCK-1 to CLOCK-4), what a return to the foreground changes.
2. INFO-3 to INFO-5 and INFO-9: the panel in the compact and wide layouts, the date and time
   chips with Material 3's pickers (24-hour; the date range of INFO-4), the tape with its
   labels, needle, drag, fling and snap on the toolkit's clock, the details with sun events from
   package 14, collapsed state stored.
3. INFO-11: what follows input at once and what waits for rest. Slots for the strip, badge and
   headline (26).

## Rules

CLOCK-1 to CLOCK-4, INFO-3 to INFO-5, INFO-9, INFO-11.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule INFO-4`, `--rule INFO-5`, `--capability time`:
  passed and failed with reasons.

## Out of scope

Strip, badge, headline, sun line (26).
