# Package 28: my location

Wave 5. Read `00-common.md` first; design D4.8 (`recordPosition`), D4.10 (`location.ts`),
D5.1 (`Env`), D8 decisions 3 and 6, D9 gap 9; SPEC POS-1 to POS-5, SITE-5, VIEW-9, STATE-3,
LOOK-4, BUDGET-3, PRIVACY (all), in full; `openspec/STEPS.md` 4.4, 6.4, 10.3; the findings
about POS.

## Goal

The location button, the browser's permission, the positions, the dot with its accuracy circle
and the notices work as POS and SITE-5 say.

## Files you own

- `web/src/state/location.ts` and its tests
- `web/src/ui/chrome/LocationButton.tsx`, `LocationNotice.tsx`, `web/src/ui/map/PositionDot.tsx`

## What to build

The controller over `env.watchPosition` and `env.locationPermission`: the button's three
states and their changes (POS-1), the tap that moves the map (within one frame, BUDGET-3),
positions without a tap where access was granted before (SITE-5), updates only while the map
screen is visible (POS-5), freshness F = 30 s by a timer, old after a return from the
background (POS-4), the notices with their 8 s (POS-2, POS-3; no approximate notice and no
`Settings` action on the web), the start view `My location` (VIEW-9), the note of `Start at`
(`accessMissing`), every request's options and every position taken recorded in `ctx.stats`;
the dot, its circle in metres at the map's scale, its readable state `age`, no heading; the
button's readable states `symbol` and `icon`, the pulse as CSS only (LOOK-4, 5.2).

## Rules

POS-1 to POS-5, SITE-5, VIEW-9 (`My location`), PRIVACY as far as positions go.

## Checks (beside the common ones)

- Unit tests with the fake platform for every transition of POS-1 and every notice.
- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: POS-1 to POS-5, SITE-5, VIEW-9.

## Out of scope

The camera's motions (21). The layout of the button and the notice (25).
