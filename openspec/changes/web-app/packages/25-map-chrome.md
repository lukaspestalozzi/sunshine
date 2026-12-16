# Package 25: the map screen's floating elements and layout

Wave 4. Read `00-common.md` first; design D4.11 (`layout.ts`), D8 decision 2, D9 gaps 6 and 8,
risk R8; SPEC VIEW-10 to VIEW-13, STATE-1, STATE-2, SRC-2, EARTH-5, SITE-6, LOOK-5, in full;
`openspec/STEPS.md` 6.11 and step 44; the findings about VIEW-10, VIEW-11 and STATE-2.

## Goal

The floating elements stand where VIEW-10 and VIEW-11 say in every window the scenarios use,
give way in the rule's order, and the elements of this package work.

## Files you own

- `web/src/ui/chrome/MapScreen.tsx`, `layout.ts` and its tests
- `web/src/ui/chrome/SearchPill.tsx`, `SettingsButton.tsx`, `FirstRunHint.tsx`,
  `Attribution.tsx`, `OfflineNotice.tsx`, `SlowedNotice.tsx`

## What to build

1. `layout()` as a pure function (D4.11) and `MapScreen`, which measures the elements'
   wanted sizes and places them: compact and wide by D8 decision 2, the safe area's insets, the
   clear box around the crosshair, the order of giving way of VIEW-11, wrapping text, 200 %
   text (SITE-6). It places every floating element, also those of other packages
   (`LocationButton`, `LocationNotice`, `OverlayToggle`, `StatusCard`, `DebugBox`,
   `SunPanel`), without knowing their content. Unit tests run `layout()` over every window of
   the scenarios (`node tools/spec/list.mjs --platform web` names them in step 44) with the
   distances that steps 129 to 131 check.
2. The search pill with the coordinates in the format of the settings (EARTH-5), following the
   camera every frame; the Settings button; the first-run hint and its dismissal, kept
   (VIEW-12); the attribution card with its 5 s and its button (VIEW-13, SRC-2); the offline
   notice (STATE-2, from `ctx.connectivity`) and the slowed notice (`ctx.scheduler.slowed`).

## Rules

VIEW-10 to VIEW-13, STATE-2, SRC-2 (the map screen), EARTH-5 (the pill), SITE-6, LOOK-5 (touch
targets of these elements).

## Checks (beside the common ones)

- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: VIEW-10, VIEW-11, VIEW-12, VIEW-13, STATE-2, EARTH-5, SITE-6.

## Out of scope

The content of the other packages' elements. The map itself (21).
