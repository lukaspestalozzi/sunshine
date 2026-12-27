---
id: 1
type: story
title: "The panel says when the sun shines here today"
parent: epic-sun-at-one-place
covers: [E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05, E03-REQ-06, E03-REQ-07, E03-REQ-08, E03-REQ-09, E03-REQ-10, E03-REQ-11, E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-15, E03-REQ-16, E03-REQ-17, E03-REQ-18, E03-REQ-19, E03-REQ-20, E03-REQ-21, E03-REQ-22, E03-REQ-23, E03-REQ-33, E03-REQ-37, E03-REQ-38]
okrs: [OKR-1, OKR-2, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - spec/cases/README.md
  - spec/testdata/SETS.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["1.3", "2.2"]
refined: false
hitl: false
risk: high
---

# The panel says when the sun shines here today

## Description

The map gets its panel at the lower edge. When the map comes to rest, Sunshine computes the mountains around the crosshair and says whether the sun shines there now, until when, and in which periods today.

**What the user sees.** The panel ends at the top in the ridge that the sun passes today. Behind it runs the sun's path, yellow where the sun shines at the crosshair. The sun stands on it at the current time, and a line from the crosshair points towards the sun. While a new place is being computed, the panel says so. Where heights are missing, it says that the times are unknown.

**Why it comes first.** It holds the riskiest parts: the calculation of the horizon, up to 53 tiles for one answer, and a panel with a different shape at every place. It already answers Q's question for today.

**What Q does.** Put the crosshair on places outside the window, read when the sun comes or goes, and compare. Switch on `Timings` and read how long the horizon took.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E03-REQ-01 (OKR-4) — Headline:** The app shall say in the headline of the panel what holds at the crosshair at the selected time, and until when. (INFO-3, INFO-7, LIGHT-1)
- **E03-REQ-02 — Sun periods:** The app shall show the sun periods of the selected day at the crosshair below the headline. (INFO-8, LIGHT-2)
- **E03-REQ-03 (OKR-2) — Right times:** The app shall give every sun period to within 5 minutes of a reference that is computed from finer height data. (LIGHT-3, SKY-1, SKY-2, EARTH-3)
- **E03-REQ-04 — Whole horizon:** The app shall count the terrain up to 150 km away, in every direction in which the sun can stand. (TERR-4)
- **E03-REQ-05 — Coarser heights:** IF the elevation server has no tile at zoom 14 or 13, THEN the app shall take the heights there from the next coarser zoom that it has. (TERR-2)
- **E03-REQ-06 — Current time:** WHEN the app is launched, or the user taps `Now`, the app shall select the current time to the minute. (INFO-4, VIEW-5, STATE-3)
- **E03-REQ-07 — Time zone:** The app shall show every time in the time zone of the device. (CLOCK-1, INFO-4, INFO-7, INFO-8)
- **E03-REQ-08 — Ridge:** The app shall end the panel at the top with the horizon that the sun passes on the selected day. (INFO-3, INFO-5, DESIGN.md Components)
- **E03-REQ-09 — Path:** The app shall draw the path of the sun over the ridge at the same scale, yellow where the sun shines at the crosshair and dotted elsewhere. (INFO-5)
- **E03-REQ-10 — Hours:** The app shall label the hours of the selected day below the path. (INFO-5, CLOCK-3)
- **E03-REQ-11 — Sun:** The app shall show the sun with its time on the path at the selected time. (INFO-5, INFO-10)
- **E03-REQ-12 — Sun line:** The app shall draw a line from the crosshair towards the sun. (INFO-10, DESIGN.md Layout & Spacing)
- **E03-REQ-13 — Following:** WHILE the map moves or the time changes, the app shall move the sun and the sun line along in every frame. (VIEW-8, INFO-11)
- **E03-REQ-14 — Crosshair free:** WHILE the details are closed, the app shall keep the ridge, the path and the time of the sun below the crosshair. (VIEW-7, VIEW-11, INFO-5)
- **E03-REQ-15 — Being computed:** WHILE the map moves to a new place, and until its horizon is computed, the app shall show `Sun …`, no sun periods, the faded ridge of the last place and a dotted path. (INFO-6, INFO-7, STATE-1)
- **E03-REQ-16 — Unknown:** IF a tile that the answer depends on is unavailable, THEN the app shall show `Sun times unknown` with the reason, and the hatched band in the directions concerned. (INFO-6, INFO-7, INFO-8, TERR-5, LIGHT-2, LOOK-3)
- **E03-REQ-17 — Network back:** WHEN the network returns, the app shall compute an unknown or incomplete answer again without user action. (INFO-2, INFO-8, STATE-2)
- **E03-REQ-38 — Night needs no heights:** WHILE it is night at the selected time, the app shall show the headline, the sun and the line of the night, also while the horizon is unknown or being computed. (SKY-4, LIGHT-1, INFO-7, INFO-10)
- **E03-REQ-18 — Only at rest:** WHILE the map moves, the app shall request no tile for the horizon. (VIEW-8, INFO-2, NETW-3, NETW-8)
- **E03-REQ-19 (OKR-1) — Fast answer:** WHEN the map comes to rest at a new place, the app shall show the headline, the sun periods and the ridge within the times of BUDGET-4. (BUDGET-4, BUDGET-7)
- **E03-REQ-20 — Few tiles:** For the horizon at the two places of BUDGET-1, the app shall read at most 53 elevation tiles. (BUDGET-5)
- **E03-REQ-21 (OKR-1) — Times shown:** WHILE `Timings` is on, the debug box shall show how long the last horizon took, with the part spent on tiles, and how long the last sun periods took. (CFG-4)
- **E03-REQ-22 — Tiles counted:** WHILE `Tiles` is on, the debug box shall count the elevation tiles for the horizon by where they came from, beside those for the height. (CFG-4)
- **E03-REQ-23 — Still no pauses:** WHILE the user moves the map or drags the sun, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7)
- **E03-REQ-33 — Time kept:** WHEN the user returns to a phone app that the system ended in the background, the app shall show the selected time that the user left. (VIEW-4, STATE-3, AD-11)
- **E03-REQ-37 — Look:** The app shall show the panel, the dialogs and the card as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (INFO-3, LOOK-1 to LOOK-5, SITE-6, ANDROID-3, APPLE-3)

The date and the time stand in the panel as text. Dragging the sun, the pickers, the details with their button and the hint come with story 2.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the height at the crosshair follows the finger as before and comes first; the longest pause stays at most 100 ms; the tiles that a phone has kept stay after the update.
- Must not change: the map can be used everywhere above the ridge.
- Not in this story: the steps of the selected time (E03 story 2, E04), and everything of the overlay (E04).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator. The tests read the pinned tiles.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| INV-2, E03-REQ-03, E03-REQ-04 | The 50 approved cases of the epic's `Done when` | Each within its tolerance, with no tile read outside its sets | Engines, web views of both phones |
| E03-REQ-04 | The plausibility horizons of SETS.md, five places, in the directions of the table in which the sun's upper edge stands at the reference angle on some day of the year | Within the bounds that SETS.md gives | Calculation tests |
| E03-REQ-04 | A place far north, one on the southern half of the earth, one beside the 180° meridian, one beyond the map's limits | A horizon in every direction in which the sun can stand there; beyond the limits none | Calculation tests |
| E03-REQ-01 | Every row of INFO-7, on both sides of each boundary | The headline of that row; a time gets its UTC offset where INFO-7 asks for it | Calculation tests; engines for one of each |
| E03-REQ-01, E03-REQ-37 | Today in this year and in another year; a day with a clock change | `Sun 27 Dec` and `Sun 27 Dec 2026`; the time with its UTC offset on that day only | Calculation tests, engines |
| E03-REQ-02 | No period, one, several, one that ends with the day, unknown | The line of INFO-8; it never breaks inside a period | Calculation tests, engines |
| E03-REQ-05 | A tile at zoom 14 answers 404, then the one at zoom 13 too; a 404 at zoom 12 | The heights of the next coarser zoom; 0 m at zoom 12 | Calculation tests, engines |
| E03-REQ-06, E03-REQ-33 | A launch; an hour later a tap on `Now`; an hour without a tap; a return after the system has ended the phone app | The current minute; the current minute; the time stays; the time that the user left | Engines with a clock of the tests; both phones for the return |
| E03-REQ-07 | The device's zone changes while the app is in the background | The same instant in the new zone after the return | Engines, both phones |
| E03-REQ-08, E03-REQ-09 | Interlaken, Lauterbrunnen and a summit with a horizon below 0°, on 21 December and 21 June | Ridge and path cross exactly where the periods begin and end; on the summit they begin where the path crosses 0°; the scale is the same for both and shrinks where they would rise too high | Engines, by the coordinates of the lines |
| E03-REQ-10 | An ordinary day, a day with 23 and one with 25 hours, a place without sunset | Labels at the real instants, one missing or repeated; the whole day without sunset | Calculation tests |
| E03-REQ-11, E03-REQ-12, E03-REQ-38 | Sun, shade, night, unknown, not computed | Disc and line of INFO-10 for each, the line as long as DESIGN.md says; at night the sun stands at the nearer end and there is no line | Engines, pictures |
| E03-REQ-38 | Night, with the tiles held back and with a tile missing | `Night` or `Night until` with the sunrise, never `Sun …` or `Sun times unknown` | Engines |
| E03-REQ-13, E03-REQ-15 | The map is moved by 100 km | Sun and line follow in every frame; from the first moved frame `Sun …`, no periods, a dotted path without yellow, and disc and line of `not computed` | Engines |
| INV-3 | Drag, tap and pinch just above a low part of the ridge that has a high part beside it; the same just below it | The map moves; it doesn't | Engines, both phones |
| E03-REQ-14, E03-REQ-37 | 390 × 844, 844 × 390, 840 × 900, 1280 × 800, and the low windows 390 × 480 and 640 × 320; with and without the settings beside the map; 100 %, 200 % and the largest text of both phones; the highest ridge and the highest sun | Nothing covers the crosshair; the parts give way in the order of VIEW-11; no text is cut off; the settings cover nothing of the panel, and its row wraps where it doesn't fit | Engines; pictures from both phones |
| INV-6, E03-REQ-37 | `Now` | At least 48 × 48 pt, contrast at least 7:1, reached with Tab, a visible focus | Engines |
| E03-REQ-37 | A new ridge, with and without reduced motion | It has its new shape within 300 ms; at once | Engines |
| E03-REQ-15 | A launch, and a new place, while the tiles are held back | `Sun …`, no periods, a dotted path without yellow; at the launch no ridge, at a new place the last one, faded; a change of zoom shows none of it | Engines |
| E03-REQ-16 | One tile missing: beside the sun's way, in its way, in its way later than now, and the tile under the crosshair | The full answer; the hatched band there and `Sun times unknown` with the reason; the same with the sun and the line of the moment; no horizon at all | Calculation tests, engines, Android phone in flight mode |
| E03-REQ-17 | The network returns after each of these | The full answer without a touch | Engines, Android phone |
| E03-REQ-18, INV-4 | A drag over 20 tiles with stops shorter than 100 ms; a place left before its tiles have come | No request for the horizon while it moves; requests that nobody needs any more are dropped; never more than 5 at a time; the tile of the height goes first, and a tile that height and horizon both need is requested once | Engines |
| INV-4 | On the website, 20 places within 2 km one after the other; then a request held back by the limit | Tiles of the first places are not asked for again; `Sun …`, not `Sun times unknown`, and the answer once the limit lets the request go | Engines |
| E03-REQ-19 (OKR-1) | A new place with the tiles in memory, in storage, and unavailable; the median of 3 | Horizon at most 300 ms, 2 s, and 1.1 times as long as online; sun periods 50 ms; on screen 100 ms later; twice these times in the phone's browser | Horizon and periods on Q's phone by the debug box; the rest measured in the engines and on the simulated phone |
| E03-REQ-20 | Interlaken and Lauterbrunnen; the summits among the cases | At most 53 tiles; the number is written down for the summits | Calculation tests |
| E03-REQ-21, E03-REQ-22 | Both switches on, at a new place and again at the same one, in a window with room | Horizon with the part spent on tiles, and sun periods; network, storage, memory and unavailable for the height and the horizon, and the memory used (the website has network and cache as one line); the counts add up to the tiles that were read | Engines, phones |
| E03-REQ-23 | The map moved with a computation running | At most 100 ms between two frames | Engines; Q's phone |
| INV-3 | The map is moved while a horizon is computed | The map follows at once, and the answer of the place that was left never shows | Engines |
| INV-6 | A screen reader | It reads the headline, the periods, the date, the time and `Now` in this order; a new headline is announced once, at rest | Engines, phones |

Verify: on Q's phone, a place that Q can see outside shows the times at which the sun comes and goes there today. In an area seen before, the answer stands at most about 2 seconds after the map comes to rest.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-sun-at-one-place/epic-sun-at-one-place.md, section Requirements
- spec — spec/SPEC.md, sections 2.1 to 2.5, 3.2 to 3.4 and 4
- cases — spec/cases/README.md, sections 3.1 to 3.4 and 3.7 to 3.9; spec/testdata/SETS.md, section 2
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/1-days.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/4-offline-maps-large-text-landscape.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/10-panel-dialogs-details.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3 to AD-9, AD-11)

## Notes

- Beyond the criteria, because the risk is high: a trial of the calculation ran on 27 December 2026 with the pinned tiles, on the cloud server in Node, before this story was written out. All 11 cases of sun periods on real terrain came out right; the boundaries of `ref-60`, `ref-61` and `ref-62` lay within 1 minute. One horizon took 36 to 91 ms with decoded tiles and the sun periods 3 ms. It read 41 tiles at Interlaken, 16 at Lauterbrunnen and at most 50 at the nine places of the point sets in the Alps. It computed only the directions in which the sun can stand, about 250°, and stopped a ray where terrain of 4810 m could no longer rise above it. Not tried: missing tiles, places outside the Alps, a phone.
- Because of the trial: decoding takes longer than the horizon itself, about 7.4 ms a tile (AD-6), so 41 tiles need about 300 ms on the cloud server. The time from the storage (2 s) and a place seen just before (300 ms) depend on that.
- Assumption: Until story 2 the details button is not there, because it would do nothing.
- Assumption: With both debug switches on, the box shows the lines that fit above the crosshair and leaves out the last ones (VIEW-11).
- Code, heights: `ElevationTiles` (`app/src/state/elevation.ts`) serves the height alone. It keeps 16 decoded tiles, takes every 404 for 0 m whatever the zoom, and one worker decodes the tiles one after the other. The horizon needs a store of its own in its worker (AD-7) that keeps at least one whole horizon decoded.
- Code, requests: the gates of all three platforms answer in the order of the requests and don't join equal ones (`gate.ts`, `Gate.kt`, `Gate.swift`). The page can do both before it asks the port, so the shells need no change for it.
- Code, time zone: the port has none yet (CLOCK-1). It gets an entry with the zone's IANA name, and both shells send it at the start and at every return to the front (AD-3).
- Code, layout: the debug box and the card reach down to the lower edge beside the crosshair and have to end above the panel. `kept.ts` gets the selected time.
- Before the first publishing run: every phone three times and every browser and the iPhone twice at the same time. Website and Android are published without waiting for the iPhone (Q, 27 December 2026).
