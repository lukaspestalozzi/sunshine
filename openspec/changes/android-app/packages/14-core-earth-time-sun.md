# Package 14: earth, time and sun

Wave 3. Read `00-common.md` first; design D4.1, D6.1; `spec/cases/README.md`; `spec/notes.md`
(binds nothing, saves hours); the rules below, in full.

## Goal

The pure calculations of EARTH, CLOCK and SKY give the cases' values within their tolerances.

## Files you own

- `android/core/src/main/kotlin/sunshine/core/Earth.kt`, `Coords.kt`, `Time.kt`, `Sun.kt` and
  their tests under `android/core/src/test/`
- `android/harness/src/main/kotlin/sunshine/harness/cases/kinds/` the files of the kinds
  `sun-position`, `sun-events`, `day-steps`, `map-scale`, `wgs84-to-lv95`, `lv95-to-wgs84`,
  `coordinate-text`, `distance`

## What to build

1. Web Mercator with 512 pt tiles and the limits of EARTH-2 and EARTH-4, the map scale,
   distances (EARTH-6), LV95 both ways, the coordinate texts of EARTH-5 (formats, rounding, the
   Noto Sans prime characters are the UI's matter).
2. Time: zones through `java.time` with the zone passed in, never the default; the selected
   day's steps (CLOCK-4), days with a changed offset (23 and 25 hours).
3. Sun: position after NOAA's formulas to SKY-1's tolerance, refraction (SKY-2), events and day
   length (SKY-3) found on the day itself, polar day and night (SKY-4). No search beyond the
   day.
4. Unit tests of your own for edges the cases do not hold (the date line, the poles' limits, a
   day without sunrise).

## Rules

EARTH-1 to EARTH-6, CLOCK-1 to CLOCK-4, SKY-1 to SKY-4, QA-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs cases` : every case of your kinds passes; give the counts per
  kind and the run's seconds.

## Out of scope

Anything with Android in it: `:core` compiles without it. The engine that calls you (20, 26,
27).
