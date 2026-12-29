---
type: epic
title: "Settings and debug"
parent: initiative-sunshine
covers: [CAP-2]
okrs: [OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: []
refined: true
risk: medium
---

# Settings and debug

## Description

The second epic gives Sunshine its page `Settings`. A user chooses how positions are written, whether the screen stays on, where Sunshine starts and how much room the kept tiles take, and finds the sources and licences. Q switches on a debug box that shows what Sunshine does inside, so that every later epic can be inspected while it is built. The epic also builds what later pages stand on: pages, dialogs, the way back, and stored settings.

## Outcome

A user adjusts Sunshine once and finds it that way at every start, and Q sees on the map what Sunshine does inside.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q tries every story from its links | 1, 2 |

## Invariants

Word for word from the [plan](../../prd-sunshine/prd-sunshine.md#invariants), which owns them.

- **INV-1 — Honest results:** IF a value is missing or still being computed, THEN the app shall show it as unknown or as loading. (PRIN-2)
- **INV-2 — Approved cases:** On each platform, the app's own calculation code shall pass every approved case in `spec/cases/` within the case's tolerance.
- **INV-3 — Never in the way:** The app shall accept input while a computation or a request runs. (PRIN-3)
- **INV-4 — Free servers:** The app shall stay within the request limits of NETW-3 to NETW-9.
- **INV-6 — Usable by everyone:** Every control shall meet LOOK-5 for touch size, contrast and accessible name. On the website, every control shall also meet SITE-4 for the keyboard.
- **INV-7 — One product:** The three platforms shall behave, read and look the same, apart from what the approved design or section 6 of the spec sets per platform. (PRIN-6)
- **INV-8 — Spec wins:** IF a story contradicts a part of the spec that binds, THEN the building agent shall ask Q before it builds that story.

## Requirements

The rule in brackets holds the details and binds with them. "The app" means all three platforms, "the phone apps" Android and iPhone.

**Pages and the way back**

- **E02-REQ-01 — Settings button:** WHEN the user taps the button `Settings` on the map, the app shall open the page `Settings`. (VIEW-2, VIEW-10, DESIGN.md Layout)
- **E02-REQ-02 — Page or panel:** WHILE a page is open, the app shall show it over the whole window or, in the wide layout, as a panel beside the map, which stays usable. (VIEW-1, DESIGN.md Pages)
- **E02-REQ-03 — Back:** WHEN the user goes back with the arrow or close button of the page or in the platform's own way, the app shall close the open dialog, or else go up one level. (VIEW-2, ANDROID-3, APPLE-3, SITE-3, SITE-4)
- **E02-REQ-04 — Map as it was:** WHEN the user returns from a page to the map, the app shall show the map as it was left, apart from what a changed setting changes. (VIEW-3)
- **E02-REQ-05 — Page kept:** WHEN the window changes its shape, or the user returns to a phone app that the system ended in the background, the app shall show the page and the dialog that were open. (VIEW-4, AD-11)
- **E02-REQ-06 — Calm pages:** WHEN a page opens or closes, the app shall end the transition within 300 ms, or show it at once with reduced motion. (LOOK-4, BUDGET-3)
- **E02-REQ-27 — Look:** The app shall show every page, every dialog and the debug box as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (LOOK-1, LOOK-2, LOOK-5, SITE-6, ANDROID-3, APPLE-3)

**Settings**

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

**Sources and licences**

- **E02-REQ-17 — About:** The page `Settings` shall end with `Sunshine <version>`, the linked line `Licence: Apache-2.0` and the entry `Sources and licences`. (CFG-3, mockup 6)
- **E02-REQ-18 — Sources and licences:** The page `Sources and licences` shall show the sources of the map and the heights with their links, the lines for icons and font, and the notices of the bundled libraries under `Open-source licences`. (CFG-3, SRC-2)

**Kept tiles (phone apps)**

- **E02-REQ-19 — Limit:** WHEN the user changes `Browsed tiles limit`, the phone apps shall keep at most that much for the map and as much again for the heights, and shall remove the least recently used tiles beyond it at once. (CFG-1, REG-7)
- **E02-REQ-29 — Limit at the start:** WHEN a phone app starts, it shall know the chosen limit before it keeps a tile. (REG-7, AD-10)
- **E02-REQ-20 — Clear:** WHEN the user taps `Clear browsed tiles`, the phone apps shall remove every kept tile without asking and show `Browsed tiles cleared`. (REG-7, LOOK-5)
- **E02-REQ-21 — Clearing failed:** IF the kept tiles can't be removed, THEN the phone apps shall show `Browsed tiles could not be cleared`. (REG-7, LOOK-5)

**Debug**

- **E02-REQ-22 (OKR-4) — Debug box:** WHILE `Timings` or `Tiles` is on, the app shall show the debug box with the lines of that switch on the map, without covering the crosshair. (CFG-4, VIEW-10, VIEW-11)
- **E02-REQ-23 — Timings:** WHILE `Timings` is on, the debug box shall show the longest time between two frames since the last tap on that line, or since the launch, without the time in the background. (AD-8, replaces E01-REQ-11)
- **E02-REQ-24 — Tiles:** WHILE `Tiles` is on, the debug box shall show how many elevation tiles were read for the height from the network, from storage and from memory, how many were unavailable, and the memory they use, since the launch. (CFG-4)
- **E02-REQ-25 — Browser's own cache:** The website shall count elevation tiles from the network and from the browser's cache together as `network or cache`. (PRIN-2)
- **E02-REQ-26 — Still no pauses:** WHILE the user moves the map with the debug box on, the app shall leave at most 100 ms between two frames. (E01-REQ-10)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** Settings change how Sunshine shows things | Read the Swiss grid at the crosshair, start at the Alps overview, leave the screen on, and find all of it again after a restart | E02-REQ-01 to E02-REQ-18, E02-REQ-27, E02-REQ-28 | INV-1, INV-2, INV-3, INV-6, INV-7, INV-8 |
| **2** The debug box shows what Sunshine does inside | Switch on `Tiles`, move the map, clear the kept tiles, and watch where the heights come from | E02-REQ-07 to E02-REQ-09, E02-REQ-15, E02-REQ-16, E02-REQ-19 to E02-REQ-27, E02-REQ-29 | INV-1, INV-3, INV-4, INV-6, INV-7, INV-8 |

Story 1 builds the page, the dialogs and the stored settings with the entries `Coordinates`, `Keep screen on` and `Start at`. Story 2 adds the sections `Storage` and `Debug` to them.

## Done when

- On Android, on the iPhone and in the browser, a changed setting takes effect at once and is there after a restart.
- The approved cases on writing coordinates (`ref-72`, `ref-73-lv95`, `ref-73-text`, `ref-76`, `ref-77`) pass in Chromium, WebKit and Firefox and in the web views of both phone apps.
- In flight mode, after closing and opening the phone app, an area seen before counts elevation tiles from storage. Online, after `Clear browsed tiles` and another restart, it counts them from the network.
- On Q's phone, the longest pause with the debug box on is at most 100 ms.
- Q has tried the whole epic on Android and in the browser, has seen the iPhone app in pictures, and has decided to go on, to change something or to stop.

## Boundaries

A setting or a debug line whose feature does not exist yet comes with the epic of that feature:

- Non-goal: `Start at` `My location` (E06).
- Non-goal: `Overlay opacity`, `Shade resolution`, `Custom resolution`, `Day state` and `Agreement check` (E04).
- Non-goal: the durations of horizon and sun periods under `Timings`, and the tiles read for the horizon (E03); those of the overlay and the day (E04).
- Non-goal: `Reuse searches for`, `Clear saved places` and the source line of the place search (E05).
- Non-goal: `Offline maps`, and `Clear browsed tiles` while a region downloads (E07).

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 2.6, 3.1, 3.2, 3.9 to 3.11, 5.3, 5.4 and 6, and REG-7
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/9-settings-choice-and-debug.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1, AD-3, AD-4, AD-8, AD-9, AD-10, AD-11)

## Notes

- Decision: 2026-12-27 — Q chose "Go on with settings and debug" after the first epic (OKR-4).
- Decision: 2026-12-27 — No separate product or architecture document for this epic. The spec, the design and the architecture settle it.
- Decision: 2026-12-27 — Two stories. Pages, dialogs and the way back are new in both shells and carry the risk, so they come first. The kept tiles go with the debug box, because the box shows whether clearing worked.
- Decision: 2026-12-27 — `Browsed tiles limit` and `Clear browsed tiles` come now and not with E07, as the boundaries of E01 said. The tiles are kept since E01, and the plan puts a setting into the epic in which its feature exists.
- Decision: 2026-12-27 — A tile that the server only confirms as unchanged counts as `network`, because a request was needed. A kept tile that is used after a failed request counts as `storage`.
- Decision: 2026-12-27 — Q approved this plan ("looks good. go ahead"), and with it the picture `9-settings-choice-and-debug.png`: the choice behind a setting, switches that are on, and the debug box. The design didn't draw them. Each coordinate format shows the current position as an example; neither the spec nor the design has that.
- Decision: 2026-12-27 — With the plan, Q approved that the spec follows the design and this epic in three places (draft 0.19). VIEW-1 and CFG-3: a page `Sources and licences` holds what CFG-3 puts under About, as the approved picture 6 shows. CFG-4: `Timings` also shows the longest pause, and `Tiles` also counts the tiles read for the height at the crosshair. CFG-4 for the website: one count for the network and the browser's cache.
- Decision: 2026-12-27 — Q accepted story 2 and with it the epic ("works, go,a."), and goes on with the third epic (OKR-4). The app measures the longest pause only while `Timings` is on (CFG-4, draft 0.20); this comes with 0.8.0.
- Assumption: A browser doesn't tell a page whether a tile of another server came from its cache. Mapterhorn's answers lack the header `Timing-Allow-Origin` that would allow it (27 December 2026). Story 2 checks this before it is built.
