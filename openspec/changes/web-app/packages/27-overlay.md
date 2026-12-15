# Package 27: the Sun & shade overlay

Wave 5. Read `00-common.md` first; design D4.3, D4.8, D4.9 (`OverlayEngine`), D4.11 (the
overlay canvas), D5.3 (item 11), D8 decision 11, risk R4; SPEC OVL-1 to OVL-9, LOOK-1, LOOK-3,
CFG-1 (opacity, resolution), VIEW-8, NETW-3, NETW-8, STATE-1, STATE-3, BUDGET-3, BUDGET-4,
BUDGET-5, in full; `openspec/STEPS.md` 3.3 (`{computation}`, `{work}`), 5.5, 7.6, steps 144,
145, 230, 239, 241, 242; the findings about OVL.

## Goal

With the toggle on, the map shows the overlay of the selected time, computes the day's other
steps in the background, keeps days and reuses their cells.

## Files you own

- `web/src/engine/overlay-engine.ts`, `works-overlay.ts` (stubs) and their tests
- `web/src/ui/map/OverlayLayer.tsx`, `overlay-paint.ts`,
  `web/src/ui/chrome/OverlayToggle.tsx`, `StatusCard.tsx`

## What to build

1. **Engine** (D4.9): on at the user's wish, off at every launch; the zoom range and its
   notice (OVL-2); a day is keyed by the resting view (centre, zoom, size), date and
   resolution; the step of the selected time first, then the others nearer first (OVL-7), each
   one computation through `ctx.compute` (`overlayStep`), recorded in `ctx.stats` with its day
   and step when it is taken up; never the same step twice (step 242); stopped and resumed as
   OVL-7 says; kept days and their reuse after a pan on the world's lattice, never from a lower
   zoom (OVL-8); a day with unknown cells computed again when shown online; the old overlay
   until the new one is ready (OVL-6, OVL-9); nothing requested while the camera moves.
2. **Drawing**: `cells` to the canvas of D4.11 at full strength with the hatching of
   `hatchAt`, moved and scaled with the map between computations, CSS opacity from the
   setting, no transition; one frame per change.
3. **Toggle and status card**: the two segments, the notice, the legend with its swatches.
4. The works `overlay`, `fresh-day`, `day-after-pan`, `fresh-day-after-pan` of 6.16.

## Rules

OVL-1 to OVL-9, LOOK-3, BUDGET-4 (the overlay at night ≤ 20 ms; the reuse ratios), BUDGET-5.

## Checks (beside the common ones)

- Unit tests with the fake platform: the order of steps, stop and resume, kept days, reuse
  after a pan by whole and by fractional cells, no step computed twice.
- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: OVL-1 to OVL-9, LOOK-3, and `pnpm --dir web test:timing`. Overlay
  scenarios take 10 to 60 s each: run them in the background, in groups.

## Out of scope

`core/overlay.ts` (19). The strip of the tape (26).
