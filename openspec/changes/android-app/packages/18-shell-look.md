# Package 18: shell and look

Wave 3. Read `00-common.md` first; design D3 (the structure rules), D4.8 to D4.11, D8; LOOK-1 to
LOOK-6, VIEW-1 to VIEW-5, PRIN-7, ANDROID-3; the website's decisions in
`docs/implementation-overview.md`.

## Goal

The app has its colours, type, icons and primitives, a router with back and saved state, and a
shell that restores what VIEW-4 names after a change of configuration and after the platform
ended it.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/ui/look/**`,
  `android/applib/src/main/kotlin/sunshine/app/state/Router.kt`, `Saved.kt`,
  `android/applib/src/main/kotlin/sunshine/app/ui/App.kt`, `MainActivity.kt`
- `android/applib/src/main/res/font/**`, `assets/` for fonts' licences; tests

## What to build

1. The tokens of LOOK-1 (light and dark, no dynamic colour), LOOK-2's type scale in sp with the
   bundled typefaces (Noto Sans where the website's decision names it), the icon set as vectors
   with each icon's set and name as semantics, LOOK-3's hatching as a brush (2 pt in 8 pt at
   45°), LOOK-4's motions (300, 200, at most 500 ms; none with "remove animations").
2. Primitives that every page uses: buttons with 48 dp targets, switches, sliders, the app's own
   dialogs and notices (no snackbar host; timers on `Clock`), list rows, page scaffolds with the
   top bar and back.
3. `Router`, back (D8 4) with predictive back enabled, `Saved`: the screen, the open page's
   scroll position, an open dialog, the camera, the selected time and the overlay choice go into
   the saved instance state; a test ends the "process" as spike S4 did and compares.
4. Edge to edge with the insets (D8 5); the start window (D8 11); text scaling to 200 % without
   truncation in the primitives.

## Rules

LOOK-1 to LOOK-6, VIEW-1 to VIEW-5, PRIN-7, ANDROID-3.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule VIEW-2` and `--rule LOOK-1` once the step
  packages are merged; else Robolectric tests of your own that read pixels of each token.

## Out of scope

The pages' contents (22 to 31). The map (21).
