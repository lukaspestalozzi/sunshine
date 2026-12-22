# Package 14: core-earth-time-sun

Wave 3. Read `00-common.md` first; then design D3 (Core's forbidden names), D4.1; `spec/notes.md`
on the sun's algorithm; the rules below, in full, with their scenarios.

## Goal

The pure calculations of the earth, coordinates, time and the sun pass their cases.

## Files you own

- `ios/Sources/SunshineCore/Earth.swift`, `Coords.swift`, `Time.swift`, `Sun.swift`
- `ios/Tests/SunshineCoreTests/{Earth,Coords,Time,Sun}Tests.swift`

## What to build

1. EARTH-1 to EARTH-5: limits, zoom and scale, Mercator, great-circle distance and destination,
   LV95 both ways with the spec's formulas, the three coordinate formats with their exact
   characters.
2. CLOCK-1 to CLOCK-4 as functions over `ZoneRules`: the day, skipped and repeated wall times,
   steps, hour ticks, the chips' texts. No `Date`, `Calendar` or formatter (D3): civil dates by
   your own arithmetic.
3. SKY-1 to SKY-3: the sun's position by the algorithm the spec names, refraction, upper edge,
   events by root finding within the case's tolerance, day length.

## Rules and cases

Rules: EARTH-1 (2 scenarios), EARTH-3 (cases only), SKY-1 (2 scenarios), SKY-2 (4 scenarios),
SKY-3 (3 scenarios), CLOCK-3 (5 scenarios), CLOCK-4 (8 scenarios).

Case kinds: `coordinate-text` (2), `lv95-to-wgs84` (2), `wgs84-to-lv95` (3), `distance` (1),
`map-scale` (1), `day-steps` (3), `sun-events` (13), `sun-position` (7). The cases are the folders
of `spec/cases/` whose `case.toml` has that `kind`.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs cases`: every case of your kinds passes; name any that does not, with
  its numbers.
- `run.mjs unit --module SunshineCore`.

## What only macOS CI shows

Nothing but the same cases in the simulator (gate).

## Out of scope

Terrain, sunshine, search.
