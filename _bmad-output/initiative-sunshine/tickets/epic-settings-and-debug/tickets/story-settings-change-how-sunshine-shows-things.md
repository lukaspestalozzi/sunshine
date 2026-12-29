---
id: 1
type: story
title: "Settings change how Sunshine shows things"
parent: epic-settings-and-debug
covers: [E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-10, E02-REQ-11, E02-REQ-12, E02-REQ-13, E02-REQ-14, E02-REQ-15, E02-REQ-16, E02-REQ-17, E02-REQ-18, E02-REQ-27, E02-REQ-28]
okrs: [OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - spec/cases/README.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["1.3"]
refined: true
hitl: false
risk: medium
---

# Settings change how Sunshine shows things

## Description

The button `Settings` on the map opens Sunshine's first page. There the user chooses how positions are written, whether the screen stays on, and whether Sunshine starts at the last view or at the Alps overview. Every choice takes effect at once and is still there after a restart. A second page names the sources and the licences.

On a phone and in a narrow window, a page covers the map. In a wide window it is a panel beside the map, and the map can still be moved.

**Why it comes now.** Later epics add their own pages and settings. This story builds what they stand on: pages, dialogs, the way back on each platform, and stored settings.

**What Q does.** Choose the Swiss grid and read it at the crosshair. Go back step by step with the phone's own gesture. Close the app, open it again, and find the choice kept.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E02-REQ-01 — Settings button:** WHEN the user taps the button `Settings` on the map, the app shall open the page `Settings`. (VIEW-2, VIEW-10, DESIGN.md Layout)
- **E02-REQ-02 — Page or panel:** WHILE a page is open, the app shall show it over the whole window or, in the wide layout, as a panel beside the map, which stays usable. (VIEW-1, DESIGN.md Pages)
- **E02-REQ-03 — Back:** WHEN the user goes back with the arrow or close button of the page or in the platform's own way, the app shall close the open dialog, or else go up one level. (VIEW-2, ANDROID-3, APPLE-3, SITE-3, SITE-4)
- **E02-REQ-04 — Map as it was:** WHEN the user returns from a page to the map, the app shall show the map as it was left, apart from what a changed setting changes. (VIEW-3)
- **E02-REQ-05 — Page kept:** WHEN the window changes its shape, or the user returns to a phone app that the system ended in the background, the app shall show the page and the dialog that were open. (VIEW-4, AD-11)
- **E02-REQ-06 — Calm pages:** WHEN a page opens or closes, the app shall end the transition within 300 ms, or show it at once with reduced motion. (LOOK-4, BUDGET-3)
- **E02-REQ-27 — Look:** The app shall show every page, every dialog and the debug box as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (LOOK-1, LOOK-2, LOOK-5, SITE-6, ANDROID-3, APPLE-3)
- **E02-REQ-07 — Entries:** The page `Settings` shall show each entry of CFG-1 whose feature exists, in the order of CFG-1 and with its current value. (CFG-1)
- **E02-REQ-08 — Choice:** WHEN the user taps an entry with several values, the app shall offer them in a dialog whose `Cancel` changes nothing. (CFG-1)
- **E02-REQ-09 — At once:** WHEN the user changes a setting, the app shall apply it without a restart. (CFG-1)
- **E02-REQ-10 — Coordinates:** The app shall show every position in the chosen format `Decimal`, `Degrees, minutes, seconds` or `Swiss grid LV95`, in every frame while the map moves and without cutting it off. (CFG-2, EARTH-5, VIEW-8, VIEW-10)
- **E02-REQ-11 — Outside the Swiss grid:** IF `Swiss grid LV95` is chosen and the position lies outside its area, THEN the app shall show the position in the format `Decimal`. (EARTH-5)
- **E02-REQ-12 — Screen stays on:** WHILE `Keep screen on` is on and the map screen is in front, the app shall keep the screen on. (CFG-2)
- **E02-REQ-13 — Browser without it:** IF the browser can't keep the screen on, THEN the website shall hide the entry `Keep screen on`. (CFG-2)
- **E02-REQ-14 — Start:** WHEN the app is launched, the app shall open the map without a page or a dialog, at the last view or the Alps overview, as `Start at` says. (VIEW-5, VIEW-9)
- **E02-REQ-28 — Last view stored:** WHEN a page opens, the app shall store the last view. (VIEW-9)
- **E02-REQ-15 — Settings persist:** The app shall keep the settings and the debug switches across restarts and updates, and shall apply them before the first frame of the map. (STATE-4, KEEP-1, PRIVACY-3, AD-10)
- **E02-REQ-16 — Bad storage:** IF a stored value is missing or invalid, or the storage can't be read, THEN the app shall start with the default for each value concerned. (STATE-4)
- **E02-REQ-17 — About:** The page `Settings` shall end with `Sunshine <version>`, the linked line `Licence: Apache-2.0` and the entry `Sources and licences`. (CFG-3, mockup 6)
- **E02-REQ-18 — Sources and licences:** The page `Sources and licences` shall show the sources of the map and the heights with their links, the lines for icons and font, and the notices of the bundled libraries under `Open-source licences`. (CFG-3, SRC-2)

The entries of this story are `Coordinates`, `Keep screen on` and `Start at`, and the lines of E02-REQ-17 at the end of the page. `Start at` offers `Last view` and `Alps overview`.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the map moves with at most 100 ms between two frames, also beside an open panel; the last view, the kept tiles and the notices work as in the first epic; Back on the map leaves the app.
- Not in this story: the sections `Storage` and `Debug` (story 2). `Longest pause` stays on the map until then. `My location` under `Start at` comes with E06.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E02-REQ-01, E02-REQ-07, E02-REQ-17 | A tap on `Settings` | The page with its sections, entries, default values and version, in the order of CFG-1; no entry of a feature that doesn't exist | Engines, phones |
| E02-REQ-02, INV-3 | The page open at 390 × 844, 844 × 390, 840 × 900 and 1280 × 800 | The whole window, or a panel of 400 pt at the right; beside the panel the map keeps the wide layout, its buttons stand at the right edge of the map, and it moves, zooms and shows the height | Engines |
| E02-REQ-03 | The dialog over the settings, `Sources and licences` over the settings; back by arrow or close button, by the browser's back, by Escape, by Android's back, by the iPhone's swipe from the left edge | One level each time: dialog, page, settings, map. A closed dialog changes nothing | Engines, phones |
| E02-REQ-03, ANDROID-3 | Back on the map after a page was open; then a new start | The app is left; the next start is a launch | Android |
| E02-REQ-04 | The map moved, the card open; a page opened and closed; the same after the format was changed | The same place, zoom and card; only the format differs | Engines, phones |
| E02-REQ-05 | A page and a dialog open: the phone turned, the window made wider and narrower | The same page and dialog, the page's scroll place kept | Engines, phones |
| E02-REQ-05, AD-11 | A page and a dialog open: the system ends the app, or the web view alone ends; the user comes back | The same page and dialog, above the same view; back works as before | Phones |
| E02-REQ-06, BUDGET-3 | A page opened and closed, with and without reduced motion | Ended within 300 ms; at once with reduced motion; the page can be used from the first frame | Engines |
| E02-REQ-27, INV-6 | Both pages and both dialogs at 390 × 844, 844 × 390 and 1280 × 800, at 100 % and 200 % text; Dynamic Type and Android's font scale at their largest | Colours, fonts, distances and row heights of DESIGN.md; targets of 48 pt; inside the safe area; what doesn't fit scrolls; nothing is cut off | Engines; pictures from both phones |
| E02-REQ-27, SITE-4 | The keyboard alone; a screen reader | Every control is reached, the focus is visible, goes into an opened page or dialog and returns to the control that opened it; names, roles and states are right | Engines, phones |
| E02-REQ-08, E02-REQ-09 | A choice made; `Cancel`; a tap beside the dialog | The new value stands in the row and on the map at once; else nothing has changed | Engines, phones |
| E02-REQ-10, INV-2 | The approved cases `ref-72`, `ref-73-lv95`, `ref-73-text`, `ref-76` and `ref-77` | Inside their tolerances, the texts exact | Engines; both web views |
| E02-REQ-10 | Seconds and minutes that round up to 60; values that round to 0; each of the four hemispheres; half metres | The carries, the letters and the rounding of EARTH-5 | Calculation tests |
| E02-REQ-10, VIEW-10 | The map moved in each format; the longest text at 320 pt width and 200 % text | The pill shows the place of the crosshair in every frame and in full | Engines |
| E02-REQ-11 | `Swiss grid LV95`, the map moved over the edge of its area and back | `Decimal` outside, the grid inside | Engines |
| E02-REQ-12 | `Keep screen on` switched on and off; a page opened over the map; the app left and opened again | The screen is held only while it is on and the map is in front; beside the panel the map counts as in front | Phones: the window's flag; browser: the wake lock |
| E02-REQ-12, SITE-1 | The browser takes the wake lock back or refuses it | It is asked for again when the page is seen again; a refusal changes nothing else | Browser |
| E02-REQ-13 | A browser without wake locks | The entry isn't there, and the section still looks right | Browser |
| E02-REQ-14, E02-REQ-28 | Each value of `Start at`; a page open when the app was closed for good; the map moved and a page opened at once, then the app ended | A launch opens the map without a page, at the last view or the Alps overview; the last view is the one before the page opened | Engines, phones |
| E02-REQ-15, STATE-4 | Settings changed, then a restart, and an update from version 0.5.0 with its stored view | All values are there; the first frame of the map shows the right place, the pill the right format; the last view of 0.5.0 is kept | Engines, phones |
| E02-REQ-16 | Each stored value missing, unknown or of the wrong type; storage that is damaged or can't be read | The default for that value alone; the others are kept; the app starts | Engines, both shells |
| E02-REQ-18, SRC-2 | The page `Sources and licences` | The texts of SRC-2 and CFG-3 with their links, which open outside the app; a notice for every library that the build contains, checked against the build itself | Engines, phones |
| E01-REQ-10 | The map moved beside the open panel and in the format `Swiss grid LV95` | At most 100 ms between two frames | Engines |

Verify: on Q's phone, the crosshair shows the Swiss grid at once after the choice. Back leads from the choice to the settings to the map. After closing and opening the app, the choices are still there.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-settings-and-debug/epic-settings-and-debug.md, section Requirements
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/8-overlay-switch-phone-on-its-side.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/9-settings-choice-and-debug.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1, AD-3, AD-10, AD-11)

## Notes

- Decision: 2026-12-27 — Q approved the epic's plan ("looks good. go ahead"). This file only writes out what that plan says, so it needs no second approval.
- Assumption: Under `Swiss grid LV95` the dialog shows the example that the map would show. Outside the grid's area that is `Decimal` (EARTH-5).
- Assumption: `Licence: Apache-2.0` links to https://www.apache.org/licenses/LICENSE-2.0.
- Assumption: The browser's forward button opens the page again that its back button closed. Nothing in the spec speaks against it, and it is what browsers do.
- Assumption: Android's back keeps the system's own animation on the map, where it leaves the app. On a page, the page closes with its own transition.
- Before the first publishing run: every phone three times and every browser and the iPhone twice at the same time, as in E01's story 3. Six full runs were needed there because rare failures showed one by one.
- Code: the port has no entry for settings, for keeping the screen on or for Back. Android's `leaveWithBack` in `MainActivity.kt` always closes the screen. `MapView.tsx` takes the layout from the width of the map's element, and `app.css` uses `50vw`.
