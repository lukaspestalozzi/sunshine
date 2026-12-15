# Package 22: settings

Wave 4. Read `00-common.md` first; design D4.6, D4.10 (`wake-lock.ts`, `router.onLeave`),
D4.11, D8 decisions 1, 8, 9, D9 gap 10; SPEC CFG-1 to CFG-4, STATE-3, STATE-4, OVL-9, SRC-2,
KEEP-1, SITE-2, PRIVACY (all), in full; the findings about CFG and STATE.

## Goal

The settings are read before the first map frame and saved at once; the pages `Settings` and
`Custom resolution` work; About and the licences are there; the screen is kept on when asked.

## Files you own

- `web/src/data/settings.ts`, `web/src/state/wake-lock.ts` and their tests
- `web/src/ui/pages/SettingsPage.tsx`, `CustomResolutionPage.tsx`, `ChoiceDialog.tsx`,
  `About.tsx`, `LicencesDialog.tsx`

## What to build

The store over `platform.kv` with `settings-format.ts` (each value on its own; unreadable
storage gives all defaults; refused storage works without saving); the entries of CFG-1 in
their order and sections, without those that only the apps have (SITE-2), each with its value;
the choice dialog; the sliders (opacity at the latest when let go); `Custom resolution`
applied when its page is left; `Clear saved places` with its line (`ctx.places.clear()`); the
debug switches; About with version `0.2.0`, the licence, the attributions with their links,
the credits; the licences' dialog from `web/src/generated/notices.json`; the wake lock while
the map screen is in front and visible, the entry hidden where the browser has none.

## Rules

CFG-1 to CFG-3, CFG-4 (the switches), STATE-4, OVL-9 (the page), SRC-2 (About), KEEP-1,
PRIVACY-1 and the rest of PRIVACY as far as the settings show it.

## Checks (beside the common ones)

- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: CFG-1, CFG-2, CFG-3, STATE-4, OVL-9, KEEP-1.

## Out of scope

What the settings change elsewhere (the overlay's resolution and opacity: 27; the start view:
21; coordinates: 25; saved places: 24).
