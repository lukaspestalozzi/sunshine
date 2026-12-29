---
id: 1
type: story
title: "The map shows sun and shade"
parent: epic-sun-and-shade-map
covers: [E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-07, E04-REQ-08, E04-REQ-09, E04-REQ-10, E04-REQ-11, E04-REQ-12, E04-REQ-13, E04-REQ-14, E04-REQ-15, E04-REQ-16, E04-REQ-17, E04-REQ-18, E04-REQ-19, E04-REQ-20, E04-REQ-21, E04-REQ-22, E04-REQ-23, E04-REQ-24, E04-REQ-38, E04-REQ-39, E04-REQ-40, E04-REQ-41]
okrs: [OKR-1, OKR-3, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - spec/cases/README.md
  - spec/testdata/SETS.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["2.2", "3.2"]
refined: true
hitl: false
risk: high
---

# The map shows sun and shade

## Description

The switch `Sun and shade` comes to the upper right of the map. While it is on, Sunshine computes for every small square of the screen whether the sun reaches it at the selected time, and tints those in shade.

**What the user sees.** Blue shade over the terrain, sunny slopes in the colours of the map. After a move, the shade that is there stays in its place, and a notice says that the rest is being computed. Where heights are missing, the map is hatched. Zoomed out too far, a notice asks to zoom in.

**Why it comes first.** It holds the riskiest parts: a calculation for 85 000 squares within half a second, a new layer in the map on all three platforms, and about 50 tiles for one screen.

**What Q does.** Switch it on over a valley outside the window and compare. Drag the sun and look at the shade after each stop. Switch on `Timings` and `Agreement check` and read both.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E04-REQ-01 (OKR-4) — Switch:** WHEN the user taps the switch `Sun and shade`, the app shall turn the overlay on or off. (OVL-1, VIEW-10)
- **E04-REQ-02 — Off means off:** WHILE the switch is off, the app shall show, compute and request nothing for the overlay. (OVL-1, NETW-3)
- **E04-REQ-03 — Choice kept:** The app shall find the switch after a restart, and after the system has ended the app, as the user left it. (OVL-1, STATE-4, VIEW-4, VIEW-5)
- **E04-REQ-04 — Too far out:** WHILE the switch is on and the map zoom is below 11, the app shall show `Zoom in to see sun and shade` in place of the overlay. (OVL-2, NETW-3)
- **E04-REQ-05 (OKR-1) — Every cell:** WHILE the switch is on and the map zoom is 11 or more, the app shall show for every cell of the map view whether it is in sun, in shade or unknown at the selected time. (OVL-3, LIGHT-1)
- **E04-REQ-06 — Right cells:** The app shall give at least the share of cells in OVL-4 the state that LIGHT-1 gives at their point. (OVL-4, TERR-4)
- **E04-REQ-07 — Night:** WHILE it is night at the selected time, the app shall show every cell in shade without reading a height. (SKY-4, LIGHT-1)
- **E04-REQ-08 — On the terrain:** The app shall draw the overlay fixed to the terrain, with shade tinted, sun clear, unknown hatched and crisp edges. (OVL-5, LOOK-1, LOOK-3)
- **E04-REQ-09 — Opacity:** WHEN the user changes `Overlay opacity`, the app shall draw the overlay at that opacity without computing it again. (OVL-5, CFG-1)
- **E04-REQ-10 — Legend:** The app shall explain shade and unknown in the information card. (VIEW-13, OVL-5)
- **E04-REQ-11 — On a step:** WHILE the switch is on, the app shall keep the selected time on a step of the resolution. (INFO-5, INFO-4, OVL-9)
- **E04-REQ-12 — When:** WHEN the map comes to rest, or the size of the window, the time or the date changes, the app shall compute the overlay of the selected time. (OVL-6, VIEW-8, NETW-3)
- **E04-REQ-40 — Only at rest:** WHILE the map moves, the app shall request no tile for the overlay. (VIEW-8, NETW-3)
- **E04-REQ-13 — Newest first:** WHEN a newer cause for a computation arrives, the app shall drop the older computation. (OVL-6, INFO-11, NETW-4)
- **E04-REQ-14 — The last one stays:** WHILE an overlay is computed, the app shall leave the last one in its place on the terrain. (OVL-6, STATE-1)
- **E04-REQ-15 — Being computed:** WHILE a part of the view lacks the overlay of the selected time, the app shall show `Computing sun and shade …` and the switch as DESIGN.md gives it for that time. (OVL-6, STATE-1, DESIGN.md Components)
- **E04-REQ-16 — Unknown:** IF the state of a cell depends on a tile that is unavailable, THEN the app shall show that cell as unknown. (TERR-5, OVL-5, LIGHT-1)
- **E04-REQ-41 — No repeats:** IF a tile for the overlay has failed, THEN the app shall ask for it again only after the map has come to rest at another place or in another area, or when the network returns. (NETW-8)
- **E04-REQ-17 — Network back:** WHEN the network returns while a shown cell is unknown, the app shall compute the overlay again without user action. (OVL-6, STATE-2)
- **E04-REQ-18 (OKR-3) — Fast shade:** WHEN the app computes the overlay of the selected time, it shall show it within the times of BUDGET-4. (BUDGET-4, BUDGET-7)
- **E04-REQ-19 — Few tiles:** For the overlay of one time at the two places of BUDGET-1, the app shall read at most 70 elevation tiles. (BUDGET-5)
- **E04-REQ-20 — Still no pauses:** WHILE the user moves the map or drags the sun, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7)
- **E04-REQ-21 — Memory:** On a phone, the app shall hold at most 256 MiB of decoded heights and 128 MiB of kept days in memory. (BUDGET-6, OVL-8, AD-7)
- **E04-REQ-22 (OKR-3) — Time shown:** WHILE `Timings` is on, the debug box shall show how long the last overlay took, with the part spent on tiles. (CFG-4)
- **E04-REQ-23 — Tiles counted:** WHILE `Tiles` is on, the debug box shall count the elevation tiles for the overlay by where they came from, beside those for the height and the horizon, and add the overlay's part to the memory used. (CFG-4)
- **E04-REQ-24 — Checks itself:** WHILE `Agreement check` is on, the debug box shall show for each shown overlay the share of at least 50 random cells that agree with LIGHT-1. (CFG-4, OVL-4)
- **E04-REQ-38 — Settings kept:** The app shall find `Overlay opacity`, `Shade resolution` and the custom values after a restart as the user left them. (STATE-4)
- **E04-REQ-39 — Look:** The app shall show the switch, the notices, the sliders and the page as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (LOOK-1 to LOOK-5, VIEW-10, VIEW-11)

The resolution is `Normal` in this story: cells of 2 pt, steps of 5 minutes. While the sun is dragged, the shade follows as fast as it is computed, and the time at which it stops is always shown.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: with the switch off, everything is as in version 0.9.0, also the times, the pauses and the requests for tiles.
- Must not change: the height at the crosshair and the horizon come before the overlay.
- Must not change: a tap, a drag and a pinch on the map do the same with the overlay as without it.
- Not in this story: the other steps of the day, kept days, `Shade resolution` and the page `Custom resolution` (story 2).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are simulated Android phones and the iPhone simulator. The tests read the pinned tiles.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| INV-2, E04-REQ-05, E04-REQ-06, E04-REQ-07 | The 12 approved cases of the epic's `Done when` | Each as it says, with no tile read outside its sets | Engines, web views of both phones |
| E04-REQ-06 | Interlaken and Lauterbrunnen at zoom 12, 13.5 and 17, in every hour of 21 December, 21 March and 21 June | At least 99.5 % of the cells agree with the horizon of their own point | Calculation tests |
| E04-REQ-06 | The same at zoom 11 and 11.9, as far as the pinned tiles reach | The share of OVL-4, with the zooms of TERR-4 | Calculation tests |
| E04-REQ-06 | Places near the equator, far north, on the southern half of the earth and beside the 180° meridian; terrain from -1000 m to 8849 m; a view beyond the map's limits | Each cell agrees as above; beyond the limits it is unknown | Calculation tests with terrain of the tests |
| E04-REQ-01, INV-6 | A tap on every part of the switch; Space and Enter on it; a screen reader | On, off; it reads `Sun and shade`, a switch, on or off | Engines, both phones |
| E04-REQ-02, INV-4 | The switch is off: the map moves, the time and the date change | No request, no computation and no notice for the overlay | Engines |
| E04-REQ-02 | It is switched off during a computation | The shade is gone in the next frame, and requests that nobody else needs are dropped | Engines |
| E04-REQ-03 | A first launch; a restart with the switch on; a return after the system has ended the phone app; a stored value that is wrong | Off; on; on; off | Engines, both phones |
| E04-REQ-04 | Zoom 10.9 and 11, by a pinch and by a double tap | The notice and no request for the overlay below 11; the overlay from 11 on | Engines |
| E04-REQ-12 | The zoom alone changes, from 12 to 13 about the crosshair, by a pinch and by a double tap | A new overlay with cells of 2 pt, without a new horizon | Engines |
| E04-REQ-40, INV-4 | A drag over 20 tiles with the switch on, during a computation | No request for the overlay while it moves | Engines |
| E04-REQ-41 | A tile answers 503; the time and the date change; the map then rests elsewhere; then only the zoom changes; then the network returns | Asked for once; not again; again each time | Engines |
| E04-REQ-05, E04-REQ-08 | Interlaken on 21 December 2025 at 15:00 and at 12:00, at 1, 2 and 3 pixels per pt | The cells of `ref-58-overlay` and `ref-59-overlay` at the right place of the map, over the whole window, also under the panel; their edges are sharp | Engines, by the pixels of pictures; pictures from both phones |
| E04-REQ-08 | The map is dragged and zoomed with the shade on it | The shade moves with the terrain in the same frame | Engines |
| E04-REQ-08, E04-REQ-16 | A tile under the view is missing; one that only some cells need for their way to the sun | Hatched there, and only there; the stripes go on across cells and from one time to the next, stay on the terrain, and differ from shade at 20 %, 60 % and 90 % | Calculation tests, engines, Android phone in flight mode |
| E04-REQ-07 | Night, with the tiles held back and with a tile missing | Shade everywhere within 20 ms; no request for the overlay, no notice, no hatching | Engines |
| E04-REQ-09, E04-REQ-38, INV-6 | The slider by finger, by keyboard and by screen reader; a restart | It starts at 60 % and goes from 20 % to 90 % in steps of 10 %; the new opacity holds at the latest when it is let go, without a computation; it is kept | Engines, one phone |
| E04-REQ-10 | The information card | The rows `Shade` and `Unknown`; the card still scrolls where room is short | Engines |
| E04-REQ-11 | The switch is turned on at 12:03; a launch at 12:03 with the switch on; then `Now`, 15:32 in the clock picker, a day with a clock change, and the switch off | 12:05 both times; the nearest step each time, also at the last minutes of a day; with the switch off a time stays as it is | Calculation tests, engines |
| E04-REQ-12, E04-REQ-13, E04-REQ-14 | A drag with stops shorter than 100 ms, a turn of the phone, five times and two dates one shortly after the other | One computation when the map rests; the last overlay stays in its place until then; only the newest one ends | Engines, both phones |
| E04-REQ-12, INV-4 | The tiles for the height, the horizon and the overlay are needed at the same time | Never more than 5 requests at a time, the height first, then the horizon; a tile that two need is requested once | Engines |
| E04-REQ-15 | The tiles are held back after a move; the website's own limit holds a request back; the network is gone | `Computing sun and shade …` and the sun of the switch with a dashed edge; the same, not hatched; the offline notice first | Engines |
| E04-REQ-17 | The network returns after the hatching | The full overlay without a touch | Engines, Android phone |
| E04-REQ-18 (OKR-3) | Both places at zoom 12 and 11, the tiles in memory and in storage; the median of 3 | 500 ms and 3 s; twice these times in the phone's browser | Measured in the engines and on the simulated phones, at zoom 11 with pinned tiles of the same zoom in place of those that aren't pinned; Q's phone by the debug box, at both zooms |
| E04-REQ-19 | Both places at zoom 12, in every hour of both days of BUDGET-1; the same at zoom 11 | At most 70 tiles; at zoom 11 the number is written down | Calculation tests |
| E04-REQ-20 | The map is moved and the sun is dragged while an overlay is computed | At most 100 ms between two frames | Engines, by themselves; Q's phone |
| E04-REQ-21 | Ten places one after the other, and the largest window of the tests | On a phone at most 256 MiB of heights; in the window at most 512 tiles for the overlay | Engines, the simulated phone with Android 10 |
| E04-REQ-22, E04-REQ-23, E04-REQ-24 | Three switches on, at a new place and again at the same one | How long the overlay took, with the part spent on tiles; three columns that add up to the tiles that were read; the memory used with the overlay's part; the share of agreeing cells of 2000 | Engines, phones |
| E04-REQ-39 | 390 × 844, 844 × 390, 840 × 900, 1280 × 800, and the low windows 390 × 480 and 640 × 320; with and without the settings beside the map; 100 %, 200 % and the largest text of both phones; each notice | The switch stands where DESIGN.md says and never gives way; the parts give way in the order of VIEW-11; no text is cut off | Engines; pictures from both phones |
| E04-REQ-39 | The switch is turned on and off, with and without reduced motion | The sun rises and sets within 300 ms; at once | Engines |

Verify: on Q's phone, sun and shade over a valley that Q can see match the slopes outside. In an area seen before, the shade stands within 3 seconds after the map comes to rest.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-sun-and-shade-map/epic-sun-and-shade-map.md, section Requirements
- spec — spec/SPEC.md, sections 2.2 to 2.4, 3.2, 3.5, 3.9, 3.11, 4 and 5.2
- cases — spec/cases/README.md, section 3.10; spec/testdata/SETS.md, section 1
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Colors, Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/7-overlay-switch.svg
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/8-overlay-switch-phone-on-its-side.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/11-sun-and-shade.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-5 to AD-11)

## Notes

- Beyond the criteria, because the risk is high: a trial of the calculation ran on 28 December 2026 with the pinned tiles of `T-LAU-O` and `T-INT-O`, on the cloud server in Node, before this story was written out. A screen of 400 × 850 pt at zoom 12 took 14 to 29 ms with `Fast`, 40 to 98 ms with `Normal` and 138 to 317 ms with `Detailed`, with the tiles in memory. Of 1500 random cells, 99.80 % to 100 % agreed with the horizon of their own point, at 8 times of 21 December and 21 June at each place. Over 72 times of three days, with cells of 4 pt in a part of the view, the lowest share was 99.79 %.
- From the same trial: one time needs 34 to 52 tiles, the whole day of 101 to 189 steps 62 to 90. Reading a tile takes 5 to 7 ms, so 50 tiles need about 0.3 s on the cloud server.
- Not tried: missing tiles, places near the equator, a browser, a phone, the drawing.
- What the trial did: heights in 16 bits in steps of 1/8 m, which reach 8192 m, so each tile has to count from its own lowest height; with steps of 1/4 m the share fell to 99.67 % at one time; the largest height of blocks of 8 and of 32 pixels, each counted together with its neighbours to the right and below; a ray skips 32 looks where the block stands below it, then 8, and looks at each pixel only in what is left. The way of a ray is the same for all cells of a row, moved sideways.
- Code, looks: `HorizonSearch` (`app/src/core/horizon.ts`) reads the bands of TERR-4 for one position. The overlay needs the same bands and the same bound for missing heights, so both take them from one place.
- Code, requests: `ElevationRequests` (`app/src/state/requests.ts`) knows two needs, the height and the horizon. It gets a third, and an order among them. It forgets its failed tiles only when the map rests at another place, not after a zoom alone.
- Code, rest: `followLocation` (`app/src/state/location.ts`) hears a move of the crosshair, not a zoom alone. The overlay needs both, and the size of the window.
- Code, steps: `STEP_MS` (`app/src/state/time.ts`) is always 5 minutes. Story 2 lets the resolution set it.
- Before the first publishing run: every phone three times and every browser and the iPhone twice at the same time. Website and Android are published without waiting for the iPhone (Q, 27 December 2026).
