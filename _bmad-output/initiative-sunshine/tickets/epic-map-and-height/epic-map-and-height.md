---
type: epic
title: "Map and height"
parent: initiative-sunshine
covers: [CAP-1]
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
risk: high
---

# Map and height

## Description

The first epic puts Sunshine's map on Android, on iPhone and in the browser. A user moves the map and reads the coordinates and the height under the crosshair. There is no sun yet. The epic also builds what every later epic stands on: one web app, the two shells, the tests, and the links under which Q gets each version.

## Outcome

A user reads the height of any point in the Alps, on a map that moves without pauses.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q tries every story from its links | 1, 2, 3 |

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

**The map**

- **E01-REQ-01 — Map:** The app shall show the OpenTopoMap map over the whole window, north up, between map zoom 5 and 17. (VIEW-6, EARTH-2, EARTH-4)
- **E01-REQ-02 — Gestures:** WHEN the user drags, pinches, taps or double-taps the map, the app shall move the map as VIEW-6 describes. (VIEW-6, LOOK-4)
- **E01-REQ-03 — Mouse and keyboard:** WHEN the user turns the wheel, double-clicks, or presses an arrow key, `+` or `-` on the focused map, the website shall move the map as SITE-4 describes. (SITE-4)
- **E01-REQ-04 — Crosshair:** The app shall keep the crosshair at the place that the design gives for the window's shape. (VIEW-7, VIEW-11, DESIGN.md Layout)
- **E01-REQ-05 — Coordinates:** WHILE the map moves, the app shall show the crosshair's position in the format `Decimal` in every frame. (VIEW-8, VIEW-10, EARTH-5)
- **E01-REQ-06 — Sources named:** The app shall always show the line `© OpenStreetMap, OpenTopoMap, Mapterhorn` on the map. (VIEW-13)
- **E01-REQ-07 — Missing map tile:** IF a map tile is not available, THEN the app shall fill its place with the colour Fog. (VIEW-6)
- **E01-REQ-08 — Turning and resizing:** WHEN the window changes its size or shape, the app shall keep the selected location and the zoom. (VIEW-4)
- **E01-REQ-09 — Zoom without a gesture:** The app shall offer the actions `Zoom in` and `Zoom out` to assistive technology. (LOOK-5)
- **E01-REQ-32 — Text size:** WHEN the user has set a larger text size, the app shall show every text at that size without cutting it off. (LOOK-5, SITE-6, ANDROID-3, APPLE-3)
- **E01-REQ-34 — Look:** The app shall show every text and control as DESIGN.md gives it, inside the safe area. (LOOK-1, LOOK-2, LOOK-5, VIEW-10)

**Smooth**

- **E01-REQ-10 — No pauses:** WHILE the user moves the map, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7, architecture AD-8)
- **E01-REQ-11 — Longest pause shown:** The app shall show the longest time between two frames since the last tap on that number, or since the launch, without the time in the background. (AD-8)

**Requests and delivery**

- **E01-REQ-12 — Within the limits:** The app shall keep its requests for map and elevation tiles within the limits of NETW-3 and NETW-4. (INV-4, AD-4)
- **E01-REQ-13 — Says who it is:** The phone apps shall send the User-Agent of NETW-2 with every request. (NETW-2)
- **E01-REQ-35 — Only these servers:** The app shall send requests only to the servers of SRC-1, over HTTPS, and to the website's own address. (NETW-1, NETW-2, SITE-1, AD-4)
- **E01-REQ-14 (OKR-4) — Links for Q:** WHEN a version has passed its tests, the build shall offer the website and the Android app under one link each. (architecture, Structural seed and operations)
- **E01-REQ-15 — iPhone pictures:** WHEN a version has passed its tests, the build shall offer pictures of the iPhone app from the simulator.
- **E01-REQ-30 — Devices and names:** The app shall run on the devices and browsers, and under the names, that ANDROID-1, APPLE-1 and SITE-1 give. (ANDROID-1, APPLE-1, SITE-1)
- **E01-REQ-36 — Web view too old:** IF the phone's web view is too old to run Sunshine, THEN the Android app shall say so in place of the map. (architecture, Explicitly deferred decisions)
- **E01-REQ-31 — Not listed:** The website shall ask search engines on every page not to list it. (SITE-1)

**The height**

- **E01-REQ-16 — Height:** The app shall show the ground height under the crosshair beside it in whole metres. (INFO-1, TERR-1, TERR-3, BUDGET-4)
- **E01-REQ-17 — Being determined:** WHILE the height is being determined, the app shall show `…` in its place. (INFO-1, INV-1)
- **E01-REQ-18 — Unknown height:** IF an elevation tile that the height needs is unavailable, THEN the app shall show `unknown` in its place. (INFO-1, TERR-2, NETW-6)
- **E01-REQ-19 — Open sea:** IF the elevation server answers 404 at zoom 12, THEN the app shall take the height there as 0 m. (TERR-2)
- **E01-REQ-20 — Few tiles:** The app shall read at most 4 elevation tiles for one height. (BUDGET-5)
- **E01-REQ-21 — Map information:** WHEN the user taps the line of sources, the app shall open the card with the full attributions and their links. (VIEW-13, SRC-2, VIEW-2)

**Without network, and after a restart**

- **E01-REQ-22 — Offline notice:** WHILE the device is offline, the app shall show `You are offline. Map tiles may be missing.` (STATE-2, LOOK-5)
- **E01-REQ-23 — Tiles kept:** The phone apps shall keep every tile that they fetch, up to 512 MiB for the map and 512 MiB for the heights. (REG-1, REG-7, NETW-5, KEEP-1, KEEP-2)
- **E01-REQ-37 — Not in backups:** The phone apps shall leave the kept tiles out of the phone's backups and transfers. (PRIVACY-3)
- **E01-REQ-24 — Kept tiles used:** WHILE the device is offline, the phone apps shall use kept tiles of any age. (REG-1)
- **E01-REQ-25 — Network back:** WHEN the network returns, the app shall fill in the missing tiles and heights that are on the screen, without user action. (STATE-2, INFO-1)
- **E01-REQ-26 — Patient with the servers:** IF a request fails or a server asks for a pause, THEN the app shall wait as NETW-8 and NETW-9 say before the next request. (NETW-6, NETW-8, NETW-9)
- **E01-REQ-27 — Slowed notice:** WHILE the website's own limits hold a needed request back for 2 s or more, the website shall show `Loading slowed to spare the free map servers.` (STATE-2, NETW-4, LOOK-5)
- **E01-REQ-28 — Last view:** WHEN the app is launched, the app shall show the last view, or the Alps overview where there is none. (VIEW-5, VIEW-9, STATE-4)
- **E01-REQ-29 — Return to the app:** WHEN the user returns to a phone app that the system ended in the background, the app shall show the view that the user left. (VIEW-4, AD-11)
- **E01-REQ-33 — Back:** WHEN the user goes back on the map, the app shall leave Sunshine as the platform does. (VIEW-2, ANDROID-3)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** The map moves without pauses on all three platforms | Move the map on the phone and in the browser, and read the longest pause | E01-REQ-01 to E01-REQ-15, E01-REQ-26, E01-REQ-30 to E01-REQ-32, E01-REQ-34 to E01-REQ-36 | INV-2, INV-3, INV-4, INV-6, INV-7, INV-8 |
| **2** The crosshair shows the height | Put the crosshair on a summit and compare the height with the map | E01-REQ-16 to E01-REQ-21, E01-REQ-26, E01-REQ-34 | INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8 |
| **3** The map copes without network and after a restart | Switch to flight mode, close the app and open it again | E01-REQ-22 to E01-REQ-29, E01-REQ-33, E01-REQ-34, E01-REQ-37 | INV-1, INV-3, INV-4, INV-6, INV-7, INV-8 |

The rules for requests (E01-REQ-12, E01-REQ-13, E01-REQ-26 and E01-REQ-35) come with story 1 for map tiles. Story 2 applies them to elevation tiles.

## Done when

- On Q's phone, no two frames are more than 100 ms apart while the map is panned, pinched or zoomed by a double tap. If that can't be reached, the phone apps switch to S2 of the [evaluation](../../tech-evaluation-stack/tech-evaluation-stack.md#decision) before E02 starts.
- All three platforms show the heights of the Jungfrau, the Eiger and the Finsteraarhorn within the bounds of TERR-3.
- The 24 approved cases on heights and map scale (`ref-25` to `ref-42`, `ref-57`) pass in Chromium, WebKit and Firefox and in the web views of both phone apps.
- Q has tried the whole epic on Android and in the browser, has seen the iPhone app in pictures, and has decided to go on, to change something or to stop.

## Boundaries

What sections 2.1, 2.2, 2.6, 3.1 to 3.3, 3.10, 3.11 and 4 to 6 of the spec name, but the user can't see or use yet, comes with the epic that needs it:

- Non-goal: the Settings button and the formats `Degrees, minutes, seconds` and `Swiss grid LV95` (E02).
- Non-goal: the information panel with the ridge, the first-run hint, which speaks of the sun, and the coarser tiles for places without data at zoom 13 and 14 (E03).
- Non-goal: the overlay switch, and the legend in the map information (E04).
- Non-goal: a tap on the search pill, requests to Photon, and distances (E05).
- Non-goal: the location button, the position dot and the start at the user's position (E06).
- Non-goal: the download of areas, and the button that clears the kept tiles (E07).

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 2.1, 2.2, 2.6, 3.1 to 3.3, 3.10, 3.11, 4, 5 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-6, AD-8, AD-9, AD-10, AD-11)

## Notes

- Decision: 2026-12-26 — No separate product, design or architecture document for this epic. The spec, the approved design and the architecture settle it.
- Decision: 2026-12-26 — Q approved the plan of this epic and story 1.
- Decision: 2026-12-26 — Story 1 is worked out in full now. Stories 2 and 3 are worked out when their turn comes, because the result of story 1 can still change the stack.
- Decision: 2026-12-26 — Approved with the plan: the longest pause stands on the map as a small line of its own under the line of sources, until E02 moves it into the debug box. Neither the spec nor the design has it.
- Assumption: The design draws three window shapes. In between, a window lower than 480 pt takes the places of the phone on its side, a window at least 840 pt wide those of the wide layout, and every other window those of the upright phone. (GEN-3)
- Assumption: On an Android phone whose web view is too old, the app says `Sunshine needs a newer version of Android System WebView.` Story 1 finds out which version is needed. (GEN-3)
- Decision: 2026-12-26 — Q tried story 1 on the phone, in the app and in Chrome: the longest pause is always under 100 ms, mostly under 60 ms. The condition of the first line of `Done when` is met with story 1, so the phone apps stay web apps in small shells. It is read again at the end of the epic, with the heights.
- Decision: 2026-12-26 — Q tried story 2 and wrote "works. go ahead". Story 3 is worked out and built next.
- Decision: 2026-12-27 — Q tried story 3 and wrote "works. longest pause 92ms". With the heights, the condition of the first line of `Done when` is still met, with less room than after story 1 (mostly under 60 ms). It is read again when the overlay comes (E04).
- Decision: 2026-12-27 — Q decided after the epic to go on, with E02 (OKR-4).
