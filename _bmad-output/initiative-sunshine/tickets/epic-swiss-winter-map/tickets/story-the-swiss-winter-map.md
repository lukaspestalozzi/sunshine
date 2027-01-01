---
id: 1
type: story
title: "The Swiss winter map"
parent: epic-swiss-winter-map
covers: [E09-REQ-01, E09-REQ-02, E09-REQ-03, E09-REQ-04, E09-REQ-05, E09-REQ-06, E09-REQ-07, E09-REQ-08, E09-REQ-14, E09-REQ-15, E09-REQ-16, E09-REQ-17, E09-REQ-18, E09-REQ-20, E09-REQ-21]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["4.2", "7.2"]
refined: true
hitl: false
risk: high
---

# The Swiss winter map

## Description

So far the map is OpenTopoMap, which is made for summer. With this story the user can choose swisstopo's winter map in its place, the one that ski tourers know.

**What the user sees.** Under the location button stands a third round button, `Map layers`. It opens a card with the two maps. A tap on `Swiss winter map` shows it at once, behind the card. Place, zoom, time and sun and shade stay. The line of sources now says `© swisstopo, Mapterhorn`. Beyond the edge of the winter map, the screen is Fog. When the crosshair gets there, a notice says `No Swiss winter map here` and offers `OpenTopoMap`.

**In the phone apps.** Tiles that were looked at are kept, with a limit of their own. Offline, OpenTopoMap shows wherever no tile of the winter map is stored, so that a downloaded region is always a whole map. The page `Offline maps` says that regions hold OpenTopoMap only.

**What Q does.** Choose the winter map, look at a tour in the Bernese Oberland with sun and shade on, then move to Innsbruck.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E09-REQ-01 — Button:** The app shall show a round button `Map layers` under the location button, online and offline. (VIEW-11, LOOK-5)
- **E09-REQ-02 — Card:** WHEN the user taps `Map layers`, the app shall open a card with the maps `OpenTopoMap` and `Swiss winter map` and the switches `Ski routes` and `Slopes over 30°`.
- **E09-REQ-03 (OKR-1) — At once:** WHEN the user changes a choice, the app shall show it at once and leave place, time and overlay as they are.
- **E09-REQ-04 — Remembered:** The app shall keep the choices across restarts. OpenTopoMap without layers is the first state. (STATE-4)
- **E09-REQ-05 (OKR-4) — Source:** WHILE `Swiss winter map` is chosen, the app shall show swisstopo's `Landeskarte Winter`. (SRC-1, to be extended)
- **E09-REQ-06 — Sharpness:** The app shall show the winter map one tile zoom finer than OpenTopoMap, so that its names have a normal size on a phone.
- **E09-REQ-07 — Outside its area:** IF the crosshair lies where the winter map has no picture at this zoom, THEN the app shall say `No Swiss winter map here`, with the action `OpenTopoMap`. The part of the map outside its area shall be Fog, never white. (VIEW-6)
- **E09-REQ-08 — Sources named:** The app shall name the sources of every map and layer that is on or shown in its place, in the line of sources, on the card behind it and on the page `Sources and licences`. (VIEW-13, SRC-2)
- **E09-REQ-14 — One gate:** The app shall request every picture of swisstopo through the gate, with limits of its own for `wmts.geo.admin.ch`. (NETW-1 to NETW-9)
- **E09-REQ-15 — Only what is on:** The app shall request pictures only of the map and the layers that are on. (NETW-3)
- **E09-REQ-16 — Kept in the phone:** The phone apps shall keep swisstopo's pictures as browsed tiles with a limit of their own. (REG-1, REG-7, NETW-5)
- **E09-REQ-17 — Not in downloads:** A region shall hold no picture of swisstopo, and the page `Offline maps` shall say so. (REG-4)
- **E09-REQ-18 — Offline:** IF a picture of the winter map isn't stored while the phone is offline, THEN the app shall show the stored picture of OpenTopoMap in its place.
- **E09-REQ-20 — Look:** The app shall show the button, the card and the notices as DESIGN.md gives them, at every text size and window shape. (LOOK-1 to LOOK-5)
- **E09-REQ-21 — No pauses:** WHILE the map moves with the winter map and both layers on, no two frames shall be more than 100 ms apart. (BUDGET-3)

Of E09-REQ-02 and E09-REQ-11, the switches for the layers and the legend come with the second story. So does everything that E09-REQ-08, E09-REQ-14 to E09-REQ-17, E09-REQ-20 and E09-REQ-21 say about layers.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-5 (private position), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: what OpenTopoMap shows and requests, the regions and their tiles, and everything that the app calculates.
- Fixed here: `core` gets the outline of the winter map (AD-14), the port a third source of tiles named `winter`, and the settings the value `map`.
- Not in this story: ski routes, slopes over 30°, and a winter map that is downloaded with a region.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Shells" are the tests of the gate and the storage on Android and iPhone.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E09-REQ-01, E09-REQ-20 | All windows and text sizes of the tests before; the longest texts; offline; with the card | The three buttons stand where DESIGN.md says, cover nothing and are covered by nothing | Engines; pictures looked at |
| E09-REQ-02, E09-REQ-03, E09-REQ-15 | The card is opened, the other map chosen, and back | The other map at once; place, zoom and time as before; no more requests to the first server | Engines; Android; iPhone |
| INV-6, VIEW-2 | The card by keyboard, by a screen reader, with Escape, with the way back, with a tap beside it | It can be used and closed in each way, and the focus returns to the button | Engines |
| E09-REQ-04 | A restart; a value that is no map | The chosen map from the first request on; OpenTopoMap | Engines; Android; iPhone; unit tests |
| E09-REQ-05, E09-REQ-06 | Map zoom 10; map zoom 16.6 in Thun | Tiles of zoom 12; tiles of zoom 19 | Engines |
| E09-REQ-07 | Innsbruck at map zoom 9.6; Landeck at 11 and 12; a place beyond the border near Basel at 15 | Fog beside the cut tile and the notice, whose action leads to OpenTopoMap; the notice comes and goes; tiles of zoom 16, enlarged | Engines; unit tests for the outline; pictures with the real server |
| E09-REQ-08 | Each map; the winter map offline in an app | The line, the card and the page name exactly the sources shown | Engines |
| E09-REQ-14, INV-4 | More requests than 20 at once; more than the rate allows; a pause that the server asks for | Never more than allowed; the other servers go on | Unit tests; shells |
| E09-REQ-16 | A tile is looked at twice, after 7 days, after `Clear browsed tiles`, and with a full storage | One request; shown at once and renewed; a new request; the winter map takes no room from the others | Shells; Android |
| E09-REQ-17 | A region is downloaded while the winter map shows | The region holds the tiles that it held before, and none of swisstopo | Shells; engines for the page's text |
| E09-REQ-18 | The network goes while tiles of the winter map are missing and OpenTopoMap's are stored | OpenTopoMap in their place, and no request for it | Engines; Android; iPhone |
| E09-REQ-21 | The map is dragged along the edge of the winter map, and both maps are chosen in turn | No two frames more than 100 ms apart | Chromium, alone |

Verify: open the website in Adelboden, choose the winter map, switch sun and shade on, drag the sun through the morning, then search for Innsbruck.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-swiss-winter-map/epic-swiss-winter-map.md, section Requirements
- spec — spec/SPEC.md (EARTH-4, VIEW-6, VIEW-10, VIEW-11, VIEW-13 to VIEW-15, REG-1, REG-2, REG-4, REG-7, SRC-1, SRC-2, NETW-3 to NETW-5)
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/16-winter-map.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/19-third-button.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-4, AD-12, AD-14)
