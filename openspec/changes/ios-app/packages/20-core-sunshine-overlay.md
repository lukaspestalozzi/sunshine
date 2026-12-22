# Package 20: core-sunshine-overlay

Wave 4. Read `00-common.md` first; then design D4.1 (sunshine, overlay), D10; `spec/notes.md` on
the overlay; the rules below, in full, with their scenarios.

## Goal

The sunshine state, the sun periods and the overlay's cells pass their cases within the
performance that section 4 asks.

## Files you own

- `ios/Sources/SunshineCore/Sunshine.swift`, `Overlay.swift`
- `ios/Tests/SunshineCoreTests/{Sunshine,Overlay}Tests.swift`

## What to build

1. LIGHT-1 to LIGHT-3 and SKY-4: the state at an instant from the sun and the horizon's bounds
   (unknown where they disagree), night, the periods of a day with boundaries by root finding,
   `nil` for unknown.
2. OVL-3, OVL-4: the lattice fixed to the world, `computeOverlay` as D10 says (strips along the
   sun's azimuth, far terrain bundled, reuse after a pan, cancellation per strip), `overlayTiles`.
3. A benchmark prints one overlay step and one day at the reference view (release); compare with
   BUDGET-4's numbers and report.

## Rules and cases

Rules: LIGHT-1 (6 scenarios), LIGHT-2 (7 scenarios), LIGHT-3 (2 scenarios), OVL-3 (5 scenarios),
OVL-4 (2 scenarios), SKY-4 (4 scenarios), PRIN-1 (3 scenarios).

Case kinds: `overlay` (12), `point-state` (5), `sun-periods` (12). The cases are the folders of
`spec/cases/` whose `case.toml` has that `kind`.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs cases`: all 96 pass; print the duration.
- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of LIGHT-1, LIGHT-2, OVL-3, OVL-4,
  SKY-4, PRIN-1: passed and failed on the model, each failure with its reason (the spec, a later
  package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

The cases and the timing scenarios on the simulator (gate of wave 4; S6's finding if there is
one).

## Out of scope

Threads and scheduling (21, 28).
