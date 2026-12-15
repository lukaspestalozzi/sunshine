# Package 26: sunshine at the crosshair

Wave 5. Read `00-common.md` first; design D4.3, D4.8, D4.9, D5.3 (items 7 and 11), D9 gap 5;
SPEC INFO-1, INFO-2, INFO-6 to INFO-10, LIGHT-1 to LIGHT-3, TERR-4, TERR-5, VIEW-8, NETW-3,
NETW-8, STATE-1, BUDGET-4, GEN-15 (the fourth point), in full; `openspec/STEPS.md` 4.3
("Horizon profiles"), step 202, 10.3; the findings about INFO and TERR.

## Goal

At rest, the app computes the horizon of the crosshair, the sun periods of the selected day and
the state of every step, and shows them: badge, headline, strip, progress, sun line and symbol.

## Files you own

- `web/src/engine/point.ts`, `works-periods.ts` (stubs) and their tests
- `web/src/ui/panel/StateBadge.tsx`, `Headline.tsx`, `TapeStrip.tsx`, `TapeProgress.tsx`,
  `web/src/ui/map/SunLine.tsx`

## What to build

1. `PointService` (D4.9): location, sun and events every frame (VIEW-8); the horizon only at
   rest, through `ctx.compute`, cancelled when the camera moves, renewed when the need changes
   or the network returns (NETW-8, `ctx.elevation.renew`); a stated horizon within 0.00015° in
   place of the computed one, and a stated sun in place of the computed one (4.3, step 202);
   periods, the selected time's state and the strip from `core/sunshine.ts` on the main thread
   (BUDGET-4: 50 ms); pending, unknown and incomplete as INFO-2, TERR-5 and STATE-1 say; a
   horizon kept in memory for places visited (D9 gap 5); each horizon computation recorded in
   `ctx.stats`.
2. The badge (INFO-7), the headline (INFO-8), the strip's colours at full strength with the
   hatching of LOOK-3 and the readable state `steps` (INFO-6, 10.3), the progress, the sun
   line and symbol with their readable states (INFO-10).
3. The work `periods` of 6.16.

## Rules

INFO-2, INFO-6, INFO-7, INFO-8, INFO-10, LIGHT-1 to LIGHT-3 and TERR-4, TERR-5 in the app,
VIEW-8, BUDGET-4. GEN-15: at Interlaken on 21 December 2025, on the pinned tiles, the headline
shows the two sun periods of case `ref-60`; say which scenario shows it.

## Checks (beside the common ones)

- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: INFO-2, INFO-6, INFO-7, INFO-8, INFO-10, LIGHT-1, LIGHT-2, TERR-4,
  TERR-5, INFO-9 (the details' values).

## Out of scope

The overlay (27). The tape's mechanics and the details' frame (23).
