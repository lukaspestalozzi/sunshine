# Package 29: the debug box

Wave 5. Read `00-common.md` first; design D4.8 (`EngineStats`), D4.11; SPEC CFG-4, LOOK-2 (the
Mono cut), VIEW-11 (the debug lines give way first), in full; `openspec/STEPS.md` step 225; the
findings about CFG-4.

## Goal

While a debug switch is on, the map screen shows the debug box with that group's lines, each
the latest value since the launch.

## Files you own

- `web/src/ui/chrome/DebugBox.tsx`, `web/src/engine/agreement.ts` (new) and its tests

## What to build

The box in the Mono cut, with the groups `Timings`, `Tiles`, `Day state` and
`Agreement check` as CFG-4 lists their lines, read from `ctx.stats.lines`. The producers are
other packages of this wave and of wave 4 (20: timings of sun, altitude and horizon, tile
counts; 26: periods and day state; 27: overlay timings and counts): they set their lines by
the labels of CFG-4. List in your delivery every line of CFG-4 with the module that must set
it, and which were missing when you delivered; package 30 to 32 close them. The agreement
check itself (the comparison that CFG-4 describes, run in the background while its switch is
on, counted as the app's work for idle) is `engine/agreement.ts`, started by the box's
component when the switch turns on.

## Rules

CFG-4.

## Checks (beside the common ones)

- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rule: CFG-4.

## Out of scope

The measurements themselves (20, 26, 27).
