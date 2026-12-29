---
type: epic
title: "Sun at one place"
parent: initiative-sunshine
covers: [CAP-3]
okrs: [OKR-1, OKR-2, OKR-4]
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

# Sun at one place

## Description

The third epic brings what Sunshine is for: it says when the sun shines at the crosshair, with the mountains counted. The panel at the lower edge ends in the ridge that stands before the sun on that day. The sun moves along its path behind the ridge, and a sentence says what holds now and until when. A user picks any day and any time.

## Outcome

A user puts the crosshair on a place and reads within a few seconds when the sun shines there, on any day.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | Q moves the map to a slope and reads the panel; the debug box shows how long the horizon and the sun periods took | 1, 2 |
| OKR-2 | Whether its sun times match what Q sees outside | Q compares a time in the panel with the sun outside, at a place of their choice | 1 |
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

**The answer**

- **E03-REQ-01 (OKR-4) — Headline:** The app shall say in the headline of the panel what holds at the crosshair at the selected time, and until when. (INFO-3, INFO-7, LIGHT-1)
- **E03-REQ-02 — Sun periods:** The app shall show the sun periods of the selected day at the crosshair below the headline. (INFO-8, LIGHT-2)
- **E03-REQ-03 (OKR-2) — Right times:** The app shall give every sun period to within 5 minutes of a reference that is computed from finer height data. (LIGHT-3, SKY-1, SKY-2, EARTH-3)
- **E03-REQ-04 — Whole horizon:** The app shall count the terrain up to 150 km away, in every direction in which the sun can stand. (TERR-4)
- **E03-REQ-05 — Coarser heights:** IF the elevation server has no tile at zoom 14 or 13, THEN the app shall take the heights there from the next coarser zoom that it has. (TERR-2)
- **E03-REQ-06 — Current time:** WHEN the app is launched, or the user taps `Now`, the app shall select the current time to the minute. (INFO-4, VIEW-5, STATE-3)
- **E03-REQ-07 — Time zone:** The app shall show every time in the time zone of the device. (CLOCK-1, INFO-4, INFO-7, INFO-8)

**The picture of the day**

- **E03-REQ-08 — Ridge:** The app shall end the panel at the top with the horizon that the sun passes on the selected day. (INFO-3, INFO-5, DESIGN.md Components)
- **E03-REQ-09 — Path:** The app shall draw the path of the sun over the ridge at the same scale, yellow where the sun shines at the crosshair and dotted elsewhere. (INFO-5)
- **E03-REQ-10 — Hours:** The app shall label the hours of the selected day below the path. (INFO-5, CLOCK-3)
- **E03-REQ-11 — Sun:** The app shall show the sun with its time on the path at the selected time. (INFO-5, INFO-10)
- **E03-REQ-12 — Sun line:** The app shall draw a line from the crosshair towards the sun. (INFO-10, DESIGN.md Layout & Spacing)
- **E03-REQ-13 — Following:** WHILE the map moves or the time changes, the app shall move the sun and the sun line along in every frame. (VIEW-8, INFO-11)
- **E03-REQ-14 — Crosshair free:** WHILE the details are closed, the app shall keep the ridge, the path and the time of the sun below the crosshair. (VIEW-7, VIEW-11, INFO-5)

**Loading and unknown**

- **E03-REQ-15 — Being computed:** WHILE the map moves to a new place, and until its horizon is computed, the app shall show `Sun …`, no sun periods, the faded ridge of the last place and a dotted path. (INFO-6, INFO-7, STATE-1)
- **E03-REQ-16 — Unknown:** IF a tile that the answer depends on is unavailable, THEN the app shall show `Sun times unknown` with the reason, and the hatched band in the directions concerned. (INFO-6, INFO-7, INFO-8, TERR-5, LIGHT-2, LOOK-3)
- **E03-REQ-17 — Network back:** WHEN the network returns, the app shall compute an unknown or incomplete answer again without user action. (INFO-2, INFO-8, STATE-2)
- **E03-REQ-38 — Night needs no heights:** WHILE it is night at the selected time, the app shall show the headline, the sun and the line of the night, also while the horizon is unknown or being computed. (SKY-4, LIGHT-1, INFO-7, INFO-10)
- **E03-REQ-18 — Only at rest:** WHILE the map moves, the app shall request no tile for the horizon. (VIEW-8, INFO-2, NETW-3, NETW-8)

**Fast**

- **E03-REQ-19 (OKR-1) — Fast answer:** WHEN the map comes to rest at a new place, the app shall show the headline, the sun periods and the ridge within the times of BUDGET-4. (BUDGET-4, BUDGET-7)
- **E03-REQ-20 — Few tiles:** For the horizon at the two places of BUDGET-1, the app shall read at most 53 elevation tiles. (BUDGET-5)
- **E03-REQ-21 (OKR-1) — Times shown:** WHILE `Timings` is on, the debug box shall show how long the last horizon took, with the part spent on tiles, and how long the last sun periods took. (CFG-4)
- **E03-REQ-22 — Tiles counted:** WHILE `Tiles` is on, the debug box shall count the elevation tiles for the horizon by where they came from, beside those for the height. (CFG-4)
- **E03-REQ-23 — Still no pauses:** WHILE the user moves the map or drags the sun, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7)

**Another day, another time**

- **E03-REQ-24 — Drag the sun:** WHEN the user drags the sun, the app shall select the step of 5 minutes that is nearest to it. (INFO-5, CLOCK-4)
- **E03-REQ-25 — Tap on the picture:** WHEN the user taps the upper part of the panel, the app shall select the step nearest to the tapped point. (INFO-5)
- **E03-REQ-39 — Every touch for the time:** WHEN a drag begins or a tap falls anywhere from the sun's path down to the hours, or up to 24 pt around them, the app shall take it for the time and leave the map where it is. (INFO-5, INV-3)
- **E03-REQ-40 — Line as high as the sun:** The app shall draw the sun line the shorter, the higher the sun stands. (INFO-10)
- **E03-REQ-26 — Date:** WHEN the user confirms a date in the date picker, the app shall select that date at the same wall-clock time. (INFO-4, CLOCK-2)
- **E03-REQ-27 — Time:** WHEN the user confirms a time in the clock picker, the app shall select that time on the selected date. (INFO-4, CLOCK-2)
- **E03-REQ-28 — Picker closed:** WHEN the user leaves a picker in any other way than with `OK`, the app shall keep the selected time. (INFO-4)
- **E03-REQ-29 — Whose picker:** The phone apps shall open the pickers of the platform, the website dialogs of its own. (INFO-4, SITE-4, ANDROID-3, APPLE-3, DESIGN.md Do's and Don'ts)
- **E03-REQ-30 — Clock change:** On a day on which the clocks change, the app shall show and select each instant as CLOCK-2, CLOCK-3 and INFO-4 give it. (CLOCK-2, CLOCK-3, INFO-4, INFO-5)
- **E03-REQ-31 — Another date at once:** WHEN the date changes, the app shall show the answer and the picture of that date without computing the horizon again. (INFO-2, INFO-6, INFO-8, BUDGET-4)
- **E03-REQ-32 — Without a finger:** The app shall offer the sun to assistive technology and to the keyboard as the control `Time of day` with `Earlier` and `Later`. (INFO-5, SITE-4, APPLE-3, LOOK-5)
- **E03-REQ-33 — Time kept:** WHEN the user returns to a phone app that the system ended in the background, the app shall show the selected time that the user left. (VIEW-4, STATE-3, AD-11)

**Details and hint**

- **E03-REQ-34 — Details:** WHEN the user taps the details button, the app shall open or close the details of INFO-9. (INFO-3, INFO-9, SKY-3)
- **E03-REQ-35 — Details kept:** The app shall find the details open or closed after a restart, as the user left them. (INFO-9, STATE-4, VIEW-5)
- **E03-REQ-36 — First hint:** The app shall show the first-run hint from the first launch until the user taps `Got it`. (VIEW-10, VIEW-11, VIEW-12, STATE-4)

**Look**

- **E03-REQ-37 — Look:** The app shall show the panel, the dialogs and the card as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (INFO-3, LOOK-1 to LOOK-5, SITE-6, ANDROID-3, APPLE-3)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** The panel says when the sun shines here today | Put the crosshair on a place outside the window, read when the sun comes and goes today, and compare | E03-REQ-01 to E03-REQ-23, E03-REQ-33, E03-REQ-37, E03-REQ-38 | INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8 |
| **2** Any day and any time | Drag the sun through the day, pick a date in February for a tour, open the details | E03-REQ-13, E03-REQ-14, E03-REQ-23 to E03-REQ-32, E03-REQ-34 to E03-REQ-37 | INV-1, INV-2, INV-3, INV-6, INV-7, INV-8 |
| **3** The bottom area is for the sun | Drag anywhere in the bottom area, and watch the line to the sun at noon and in the evening of a day in June | E03-REQ-24, E03-REQ-25, E03-REQ-39, E03-REQ-40 | INV-3, INV-6, INV-8 |

The first two stories are built and tried together, as version 0.9.0. The third comes from Q's trial of 0.14.0 and is version 0.15.0.

## Done when

- On Android, on the iPhone and in the browser, Interlaken on 21 December 2025 shows the two sun periods of the case `ref-60`.
- The 50 approved cases on the sun, the horizon, the sun periods, the sunshine at a point and the day (`ref-1` to `ref-22`, `ref-43` to `ref-49`, `ref-50-point`, `ref-51`, `ref-52`, `ref-56`, `ref-58-point`, `ref-59-point`, `ref-60` to `ref-63`, `ref-67` to `ref-71`, `ref-81` to `ref-83`) pass in Chromium, WebKit and Firefox and in the web views of both phone apps.
- On Q's phone, in an area seen before, the answer stands at most about 2 seconds after the map comes to rest.
- On Q's phone, the longest pause while the map moves or the sun is dragged is at most 100 ms.
- Q has compared the times with the sun outside at a place of their choice (OKR-2).
- Q has tried the whole epic on Android and in the browser, has seen the iPhone app in pictures, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: the overlay, its switch, its steps for the selected time and its lines in the debug box (E04).
- Non-goal: a way to a place by name. Q moves the map there by hand until E05.
- Non-goal: the position of the user (E06), and downloaded areas (E07).
- Touch point: the kept elevation tiles — the horizon reads and keeps its tiles in them; owner: epic-map-and-height.
- Touch point: the debug box — it gets the lines of the horizon and the sun periods; owner: epic-settings-and-debug.

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 2.1 to 2.5, 3.2 to 3.4, 3.9 to 3.11, 4, 5.2 and 6
- cases — spec/cases/README.md, sections 3.1 to 3.4 and 3.7 to 3.9
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/1-days.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/4-offline-maps-large-text-landscape.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/10-panel-dialogs-details.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1, AD-3 to AD-11)

## Notes

- Decision: 2026-12-27 — Q asked to start with the next step while story 2 of the second epic is tested ("meanwhile, start the next step in parallel"). The epic map puts this epic next. After trying that story, Q chose to go on (OKR-4).
- Decision: 2026-12-27 — No separate product or architecture document for this epic. The spec, the design and the architecture settle it.
- Decision: 2026-12-27 — Two stories. The first holds the calculations, the new kind of panel and the many tiles, so it carries the risk, and it already answers Q's question for today. The second is about choosing: the sun as a handle, two pickers on three platforms, the details and the hint.
- Decision: 2026-12-27 — Q approved this plan ("works, go,a."), and with it the picture `10-panel-dialogs-details.png`: the website's dialogs for date and time, the open details in a wide window and on a phone on its side, and the new lines of the debug box. DESIGN.md has the rules.
- Decision: 2026-12-27 — Q asked for both stories together ("builg 0.8.0 and 0.9.0 together"). They are built as one, reviewed as one and published as version 0.9.0. Q tries them together.
- Decision: 2026-12-27 — With the plan, Q approved one exception in the architecture: the pickers of the platform are the only screens that the shells show themselves.
- Decision: 2026-12-27 — With the plan, Q approved three corrections of the spec (draft 0.20). INFO-6: the last place's ridge fades from the first movement on, because PRIN-2 allows no answer of another place. INFO-10: the sun line is as long as in the design. VIEW-11: beside an open page the panel is as wide as the map, so that the page doesn't cover the date, the time and `Now`.
- Decision: 2026-12-27 — When the sun shines now but a missing tile hides until when, the headline is `Sun times unknown`, because INFO-7 has no other row for it. The sun and the sun line show the state of the moment, and the path is yellow where it is known.
- Decision: 2026-12-27 — The ridge is never drawn below 0°. The horizon can lie lower on a summit, but the sun shines only above 0° (LIGHT-1).
- Assumption: The tiles for the height at the crosshair come before those for the horizon, because the height follows the finger.
- Assumption: The horizon is computed in directions in which the sun can stand at that place on any day of the year, so that another date needs no new one.
- Risk: The horizon needs up to 53 tiles of about 140 kB. In an area that is new to the phone, the answer comes only as fast as the network and the limit of 5 requests at a time allow (NETW-4). BUDGET-4 sets no time for that case.
- Risk: The website may ask for 2000 elevation tiles an hour, and the browser's cache counts, too (NETW-4). A horizon in the Alps reads about 40, so about 50 places an hour are possible if nothing stays in memory. The website therefore keeps the tiles of the places around.
- Decision: 2026-12-28 — Q tried version 0.9.0 and accepted both stories, and with them this epic ("works. shortest time 65ms").
- Decision: 2026-12-29 — Q asked for two changes after trying 0.14.0, and they are story 3: the bottom area "sometimes moves the map, and sometimes the sun/time. I want it to always move the sun", and the line to the sun should be "shorter when the angle to the sun is steep. And longer in the morning/evening".
- Decision: 2026-12-29 — The line loses a ninetieth of its length with each degree, as on a map of the sky with the zenith in the middle. The shadow of a stick, seen from above, would follow the cosine. In a Swiss winter that is a difference of 6 % between sunrise and noon, which nobody would see. The line at 0° is a third longer than before, so that it is still long at noon in winter.
- Decision: 2026-12-29 — Q tried version 0.15.0 and accepted story 3 ("cool works. merge all to main"). With it the whole work goes to `main`.
