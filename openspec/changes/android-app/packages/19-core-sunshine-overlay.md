# Package 19: sunshine and overlay, the pure parts

Wave 4. Read `00-common.md` first; design D4.3, D6.1, D10; `spec/cases/README.md`; LIGHT-1 to
LIGHT-3, OVL-3, OVL-4, OVL-9, in full; `spec/notes.md`.

## Goal

The sunshine state of a point, the sun periods of a day and the overlay's cells are pure
functions that give every case's values; with this package the whole case run passes.

## Files you own

- `android/core/src/main/kotlin/sunshine/core/Sunshine.kt`, `Overlay.kt` and their tests
- `android/harness/src/main/kotlin/sunshine/harness/cases/kinds/` the files of `sun-periods`,
  `point-state`, `overlay`

## What to build

1. LIGHT-1 and LIGHT-2 from a horizon (package 15) and the sun (package 14): state at an
   instant, periods of a day with their accuracy, unknown where the horizon is incomplete
   (TERR-5), night (SKY-4).
2. OVL-3 and OVL-4: the cell lattice of a view at each resolution of OVL-9 (the website's
   decision on the lattice binds), a cell's state, the method that keeps OVL-4's accuracy
   against the point calculation, and its cost: the work is cancellable between rows and reports
   progress.
3. Speed: this is the app's heaviest code. No allocation per cell; primitive arrays; measure
   `ref-65` and the timing scenario's view (STEPS 6.16) on the JVM and report milliseconds per
   step and cells per second.

## Rules

LIGHT-1 to LIGHT-3, OVL-3, OVL-4, OVL-9, BUDGET-4, QA-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs cases` passes as a whole (96 cases, 185 case scenarios); print
  its duration (D6.1: within 3 min).
- `node tools/checks/report-check.mjs --platform android --report android/reports/cases.json
  --only cases` exits 0.

## Out of scope

Threads and reuse between steps (20, 27). Drawing (27).
