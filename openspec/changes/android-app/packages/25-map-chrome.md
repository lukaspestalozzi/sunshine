# Package 25: the floating elements

Wave 4. Read `00-common.md` first; design D4.11, D8 5; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The map screen's floating elements are laid out for every window, and the search pill, first-run
hint, attribution and the offline and slowed notices work.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/ui/chrome/Layout.kt`, `SearchPill.kt`, `Hint.kt`,
  `Attribution.kt`, `Notices.kt`, `Buttons.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. VIEW-10 and VIEW-11 by the website's decisions (compact under 600 pt and taller than wide, 8
   pt margins, 344 pt columns, very low under 400 pt), inside the insets of the bars, the cutout
   and the keyboard, in every window of the `@window-…` scenarios, split screen and free
   windows, at 200 % text.
2. The hint (VIEW-12), the attribution with its card and 5 s on `Clock` (VIEW-13, SRC-2), the
   offline notice (STATE-2) from `Connectivity`, the slowed notice (NETW-9), each the app's own
   composable with polite announcement (LOOK-5).
3. Slots for the location button (28), overlay toggle and status card (27), debug box (29): each
   is placed by your layout and drawn by its package.

## Rules

VIEW-10 to VIEW-13, STATE-2, NETW-9, SRC-2, LOOK-5.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule VIEW-10`, `--rule VIEW-11`, `--rule STATE-2`:
  passed and failed with reasons.

## Out of scope

The contents of the slots.
