---
type: epic
title: "Sun and shade map"
parent: initiative-sunshine
covers: [CAP-4]
okrs: [OKR-1, OKR-3, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: []
refined: true
risk: high
---

# Sun and shade map

## Description

The fourth epic answers the question of the third for a whole screen. A switch lays sun and shade over the map: slopes in shade are tinted blue, slopes in the sun stay clear. When the user drags the sun, the shade moves over the terrain. Sunshine computes the whole day ahead, so that every time of it shows at once.

## Outcome

A user sees which slopes are in the sun, moves through the day, and reads from the map when the sun reaches which slope.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | Q lays the shade over a tour, drags the sun and sees when it reaches each slope | 1, 2 |
| OKR-3 | How fast the shade appears on the map | The debug box shows how long the last overlay and the whole day took on Q's phone | 1, 2 |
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

The rule in brackets holds the details and binds with them. "The app" means all three platforms, "the overlay" what the switch `Sun and shade` lays over the map.

**The switch**

- **E04-REQ-01 (OKR-4) — Switch:** WHEN the user taps the switch `Sun and shade`, the app shall turn the overlay on or off. (OVL-1, VIEW-10)
- **E04-REQ-02 — Off means off:** WHILE the switch is off, the app shall show, compute and request nothing for the overlay. (OVL-1, NETW-3)
- **E04-REQ-03 — Choice kept:** The app shall find the switch after a restart, and after the system has ended the app, as the user left it. (OVL-1, STATE-4, VIEW-4, VIEW-5)
- **E04-REQ-04 — Too far out:** WHILE the switch is on and the map zoom is below 11, the app shall show `Zoom in to see sun and shade` in place of the overlay. (OVL-2, NETW-3)

**Sun and shade at the selected time**

- **E04-REQ-05 (OKR-1) — Every cell:** WHILE the switch is on and the map zoom is 11 or more, the app shall show for every cell of the map view whether it is in sun, in shade or unknown at the selected time. (OVL-3, LIGHT-1)
- **E04-REQ-06 — Right cells:** The app shall give at least the share of cells in OVL-4 the state that LIGHT-1 gives at their point. (OVL-4, TERR-4)
- **E04-REQ-07 — Night:** WHILE it is night at the selected time, the app shall show every cell in shade without reading a height. (SKY-4, LIGHT-1)
- **E04-REQ-08 — On the terrain:** The app shall draw the overlay fixed to the terrain, with shade tinted, sun clear, unknown hatched and crisp edges. (OVL-5, LOOK-1, LOOK-3)
- **E04-REQ-09 — Opacity:** WHEN the user changes `Overlay opacity`, the app shall draw the overlay at that opacity without computing it again. (OVL-5, CFG-1)
- **E04-REQ-10 — Legend:** The app shall explain shade and unknown in the information card. (VIEW-13, OVL-5)
- **E04-REQ-11 — On a step:** WHILE the switch is on, the app shall keep the selected time on a step of the resolution. (INFO-5, INFO-4, OVL-9)

**While it is computed**

- **E04-REQ-12 — When:** WHEN the map comes to rest, or the size of the window, the time or the date changes, the app shall compute the overlay of the selected time. (OVL-6, VIEW-8, NETW-3)
- **E04-REQ-40 — Only at rest:** WHILE the map moves, the app shall request no tile for the overlay. (VIEW-8, NETW-3)
- **E04-REQ-13 — Newest first:** WHEN a newer cause for a computation arrives, the app shall drop the older computation. (OVL-6, INFO-11, NETW-4)
- **E04-REQ-14 — The last one stays:** WHILE an overlay is computed, the app shall leave the last one in its place on the terrain. (OVL-6, STATE-1)
- **E04-REQ-15 — Being computed:** WHILE a part of the view lacks the overlay of the selected time, the app shall show `Computing sun and shade …` and the switch as DESIGN.md gives it for that time. (OVL-6, STATE-1, DESIGN.md Components)
- **E04-REQ-16 — Unknown:** IF the state of a cell depends on a tile that is unavailable, THEN the app shall show that cell as unknown. (TERR-5, OVL-5, LIGHT-1)
- **E04-REQ-41 — No repeats:** IF a tile for the overlay has failed, THEN the app shall ask for it again only after the map has come to rest at another place or in another area, or when the network returns. (NETW-8)
- **E04-REQ-17 — Network back:** WHEN the network returns while a shown cell is unknown, the app shall compute the overlay again without user action. (OVL-6, STATE-2)

**Fast**

- **E04-REQ-18 (OKR-3) — Fast shade:** WHEN the app computes the overlay of the selected time, it shall show it within the times of BUDGET-4. (BUDGET-4, BUDGET-7)
- **E04-REQ-19 — Few tiles:** For the overlay of one time at the two places of BUDGET-1, the app shall read at most 70 elevation tiles. (BUDGET-5)
- **E04-REQ-20 — Still no pauses:** WHILE the user moves the map or drags the sun, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7)
- **E04-REQ-21 — Memory:** On a phone, the app shall hold at most 256 MiB of decoded heights and 128 MiB of kept days in memory. (BUDGET-6, OVL-8, AD-7)
- **E04-REQ-22 (OKR-3) — Time shown:** WHILE `Timings` is on, the debug box shall show how long the last overlay took, with the part spent on tiles. (CFG-4)
- **E04-REQ-23 — Tiles counted:** WHILE `Tiles` is on, the debug box shall count the elevation tiles for the overlay by where they came from, beside those for the height and the horizon, and add the overlay's part to the memory used. (CFG-4)
- **E04-REQ-24 — Checks itself:** WHILE `Agreement check` is on, the debug box shall show for each shown overlay the share of at least 50 random cells that agree with LIGHT-1. (CFG-4, OVL-4)

**Through the day**

- **E04-REQ-25 (OKR-1) — Whole day:** WHEN the overlay of the selected time is shown, the app shall compute the other steps of the selected day in the background, the nearer ones first. (OVL-7)
- **E04-REQ-26 (OKR-1) — At once:** WHEN the user selects a step that is ready, the app shall show it within 100 ms and without a notice. (OVL-7, BUDGET-4)
- **E04-REQ-27 — Selected time first:** WHILE the day is computed, the app shall compute a newly selected step before the remaining ones. (OVL-6, OVL-7)
- **E04-REQ-28 — End of the work:** WHEN the overlay is switched off, or the date, the resolution or the resting area changes, the app shall stop the work on the day and keep the steps that are ready. (OVL-7, OVL-8)
- **E04-REQ-29 — After leaving the app:** WHEN the user returns to an app that still runs, the app shall go on with the day where the platform has stopped it, and compute no ready step again. (OVL-7, ANDROID-3, APPLE-3, SITE-3, BUDGET-4)
- **E04-REQ-30 — Kept days:** WHEN the user returns to one of the 4 days used last, the app shall show its steps within 100 ms. (OVL-8, BUDGET-4, BUDGET-6)
- **E04-REQ-31 — Unknown days:** IF a kept day has unknown cells, THEN the app shall compute it again when it is shown while online. (OVL-8)
- **E04-REQ-32 — After a move:** WHEN the map has moved by half a screen, the app shall compute the day in at most 80 % of the time of a fresh one. (OVL-8, BUDGET-4)
- **E04-REQ-33 — Time for a day:** The app shall compute a whole day at a new place within 110 seconds when its tiles are stored. (BUDGET-4, BUDGET-7)
- **E04-REQ-34 (OKR-3) — Day shown inside:** The debug box shall show how long the last whole day took while `Timings` is on, and the state of the day while `Day state` is on. (CFG-4)

**Resolution**

- **E04-REQ-35 — Shade resolution:** WHEN the user chooses a `Shade resolution`, the app shall compute the overlay with its cell size and its time step. (OVL-9, CFG-1)
- **E04-REQ-36 — Custom resolution:** WHERE `Custom` is chosen, the app shall offer the page `Custom resolution` with a slider for the cell size and one for the time step. (OVL-9, CFG-1, VIEW-1, VIEW-2)
- **E04-REQ-37 — Taken over on leaving:** WHEN the user leaves the page `Custom resolution`, the app shall take over its values. (CFG-1)
- **E04-REQ-38 — Settings kept:** The app shall find `Overlay opacity`, `Shade resolution` and the custom values after a restart as the user left them. (STATE-4)

**Look**

- **E04-REQ-39 — Look:** The app shall show the switch, the notices, the sliders and the page as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (LOOK-1 to LOOK-5, VIEW-10, VIEW-11)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** The map shows sun and shade | Switch on sun and shade over a known valley, drag the sun, and compare with the slopes outside the window | E04-REQ-01 to E04-REQ-24, E04-REQ-38 to E04-REQ-41 | INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8 |
| **2** The whole day at once | Lay the shade over a tour, wait a moment, and drag the sun through the whole day without waiting; choose a finer or coarser resolution | E04-REQ-11, E04-REQ-20, E04-REQ-21, E04-REQ-25 to E04-REQ-41 | INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8 |

## Done when

- The 12 approved cases of the overlay (`ref-50-cell-sun`, `ref-50-cell-unknown`, `ref-53`, `ref-54-shade`, `ref-54-sun`, `ref-55-shade`, `ref-55-sun`, `ref-58-overlay`, `ref-59-overlay`, `ref-64-z12`, `ref-64-z17`, `ref-65`) pass in Chromium, WebKit and Firefox and in the web views of both phone apps.
- `Agreement check` shows at least 99.5 % at zoom 12 on Android, on the iPhone and in the browser.
- On Q's phone, in an area seen before, the shade of one time stands within half a second after its tiles are read, and within 3 seconds after the map comes to rest.
- On Q's phone, a whole day in an area seen before is ready within 110 seconds. After that, dragging the sun shows every step at once.
- On Q's phone, the longest pause while the map moves or the sun is dragged is at most 100 ms, also while the day is computed.
- Q has looked at a ski tour of their choice and read from the map when the sun reaches which slope (UJ-1).
- Q has tried the whole epic on Android and in the browser, has seen the iPhone app in pictures, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: the round button for the user's own position under the switch (E06), and the search in the pill (E05).
- Non-goal: downloading the heights of an area ahead (E07). The overlay uses the tiles that the phone has kept.
- Non-goal: days that outlive a restart of the app. The spec doesn't ask for them (OVL-8).
- Touch point: the sun in the panel — its steps follow the resolution while the switch is on; owner: epic-sun-at-one-place.
- Touch point: the requests for elevation tiles — the overlay's come after those for the height and the horizon; owner: epic-map-and-height.
- Touch point: the settings and the debug box — they get the entries and lines of the overlay; owner: epic-settings-and-debug.

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 2.2 to 2.4, 3.2, 3.5, 3.9 to 3.11, 4, 5.2 and 6
- cases — spec/cases/README.md, section 3.10
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/1-days.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/7-overlay-switch.svg
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/8-overlay-switch-phone-on-its-side.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/11-sun-and-shade.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-5 to AD-11)

## Notes

- Decision: 2026-12-28 — After trying the third epic, Q chose to go on (OKR-4). The epic map puts this epic next.
- Decision: 2026-12-28 — No separate product or architecture document for this epic. The architecture left three points to it; the decisions below settle them, and the trial beside story 1 is their evidence.
- Decision: 2026-12-28 — How the overlay is computed: in one more worker, for each cell along a single ray towards the sun, with the distances and zooms of TERR-4. The largest height of every block of pixels is known beforehand, so a ray skips the blocks that can't reach it. The sun's instant is moved by less than 2 minutes to where its azimuth is one of the 1440 of TERR-4 (OVL-3), so that one ray is enough. Where no such instant exists, as near the equator, the nearest of them is taken. It is at most 0.125° away, less than the 0.2° of SKY-1.
- Decision: 2026-12-28 — Memory (AD-7): the overlay's worker holds its heights in 16 bits, about 0.55 MiB a tile. On a phone it keeps at most 128 tiles, about 70 MiB, beside at most 128 MiB for the horizon and 16 MiB for the height. In a larger window it keeps what the view needs, at most 512 tiles (280 MiB); a view that needs more is computed in parts, one after the other. Kept days take at most 128 MiB everywhere. The longest unused go first, and the day that is shown never goes.
- Decision: 2026-12-28 — How it is drawn: as a layer of the map itself, so that it moves with the map in the same frame. The layer gets the state of each cell and colours it, so a new opacity computes nothing.
- Decision: 2026-12-28 — Two stories. The first holds the calculation, the drawing and the many tiles, so it carries the risk, and it already shows sun and shade at any time. The second makes the day quick to look through and lets the user choose the resolution. 
- Decision: 2026-12-28 — Q approved the plan with its picture. Both stories are built together and tried as one version, 0.11.0; there is no 0.10.0.
- Decision: 2026-12-28 — Below zoom 12, the 1.5 km around a cell come from zoom 13 in place of zoom 14, and 97.5 % of the cells have to be right in place of 99 % (spec draft 0.21, TERR-4 and OVL-4). With zoom 13, a phone's screen at zoom 11 needs about 50 tiles in place of 130, and a laptop's about 120 in place of 370 (worked out from the size of the tiles). In the trial, between 98.0 % and 100 % of the cells then agreed, half of the time more than 99.5 %; the wrong ones lie on the edge of a shadow.
- Decision: 2026-12-28 — Q's longest pause with 0.9.0 was 65 ms (limit 100 ms).
- Decision: 2026-12-28 — Q tried version 0.11.0 and accepted both stories, and with them this epic ("looks good. continue"). Q's pictures show a longest pause of 67 ms in the Android app and 25 ms on the website, and a whole day in 6 s.
- Assumption: The picture `11-sun-and-shade.png` shows what no approved picture did: unknown areas on the map, the page `Custom resolution`, the new entries of the settings and the new lines of the debug box. Q approved it with the plan, and DESIGN.md has the rules.
- Assumption: One overlay always has one sun. After a move, the new cells take the sun positions of the kept day that they join, as long as those differ by at most 0.1° from the ones at the new centre. Beyond that, the day is computed afresh (OVL-3, OVL-8). Half a screen of a phone at zoom 12, up or sideways, stays below it (at most 0.08° at 46.6° N, calculated).
- Assumption: `Agreement check` compares 2000 cells for each shown overlay. The spec asks for at least 50, but with so few, a single cell on the edge of a shadow reads as 98 %.
- Assumption: The tiles for the height come first, then those for the horizon, those for the overlay of the selected time, and last those for the rest of the day.
- Risk: The speed was measured on a cloud server, not on a phone. One time took at most 0.1 s of the 0.5 s allowed, so a phone may be five times slower than the server.
- Risk: A day in a new area needs 62 to 90 tiles at the two places of BUDGET-1, up to about 13 MB, and OVL-7 computes it without being asked. On a mobile connection this adds up. The apps keep the tiles, so an area costs it once.
- Risk: The website may ask for 2000 elevation tiles an hour (NETW-4). In a window of 1440 × 800 pt, a screen at zoom 12 needs about 120 and its day more, so about 15 new areas an hour are possible. After that the website says that loading is slowed.
