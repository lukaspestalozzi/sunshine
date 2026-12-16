# Package 27: the Sun & shade overlay

Wave 5. Read `00-common.md` first; design D4.8, D4.11, D10, risk R9; the rules below, in full,
with their scenarios; the website's decisions of your area in `docs/implementation-overview.md`
(GEN-3).

## Goal

The overlay is computed for the selected time and, in the background, for the whole day, drawn
as crisp cells, and reported in its status card.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/engine/OverlayEngine.kt`, `Agreement.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/map/OverlayLayer.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/chrome/OverlayToggle.kt`, `StatusCard.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. OVL-1, OVL-2: the toggle, the zooms, the stored choice. OVL-6 to OVL-8: when it is computed
   (at rest), the selected step first, then the day's other steps with at most half the threads,
   kept days and their reuse, no step computed twice (step 242), cancellation on a move.
2. OVL-5: one image a step, one pixel a pt of the lattice, nearest neighbour, at the stored
   opacity, unknown hatched as LOOK-3; the agreement of the overlay with the crosshair's state
   (the website's decision and its fix).
3. The status card with progress and the texts of the rule; the works of STEPS 6.16 for the
   overlay in `Works`; memory bounded (BUDGET-6).
4. Measure on the JVM: the timed view's first step and whole day; report against BUDGET-4.

## Rules

OVL-1 to OVL-9, LOOK-3, BUDGET-3 to BUDGET-6.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --capability sun-and-shade-overlay` in the background
  (the 300 s limit applies): passed and failed with reasons.

## Out of scope

The pure cells (19).
