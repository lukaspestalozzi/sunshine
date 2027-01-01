---
id: 2
type: story
title: "Ski routes"
parent: epic-swiss-winter-map
covers: [E09-REQ-02, E09-REQ-03, E09-REQ-04, E09-REQ-08, E09-REQ-09, E09-REQ-12, E09-REQ-13, E09-REQ-14, E09-REQ-15, E09-REQ-16, E09-REQ-17, E09-REQ-19, E09-REQ-20, E09-REQ-21]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [1]
refined: true
hitl: false
risk: medium
---

# Ski routes

## Description

A ski tourer wants to know where the route goes and when the sun gets there. The sun is on the map already. This story lays the routes over either map.

**What the user sees.** The card behind `Map layers` gets the switch `Ski routes` under the two maps. It takes effect at once, behind the card. The routes are swisstopo's blue lines, above sun and shade.

**Where there is nothing to show.** Where the routes are missing, the map looks as if there were none. So wherever nothing is known of them, or their pictures are missing, the map is hatched as unknown, and a notice says what is missing: `No ski route data here`, `Ski routes unavailable`, or `Loading ski routes …` when it takes long.

**In the phone apps.** The pictures that were looked at are kept, with a limit of their own. Downloads hold none of them.

**What Q does.** Open the winter map in Adelboden, switch on the ski routes and sun and shade, and follow a route that Q knows through the morning. Then move to Innsbruck.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E09-REQ-02 — Card:** WHEN the user taps `Map layers`, the app shall open a card with the maps `OpenTopoMap` and `Swiss winter map` and the switch `Ski routes`.
- **E09-REQ-03 (OKR-1) — At once:** WHEN the user changes a choice, the app shall show it at once and leave place, time and overlay as they are.
- **E09-REQ-04 — Remembered:** The app shall keep the choices across restarts. OpenTopoMap without ski routes is the first state. (STATE-4)
- **E09-REQ-08 — Sources named:** The app shall name the sources of the map, of what is shown in its place, and of the ski routes while they are on, in the line of sources, on the card behind it and on the page `Sources and licences`. (VIEW-13, SRC-2)
- **E09-REQ-09 (OKR-1) — Ski routes:** WHILE `Ski routes` is on, the app shall draw swisstopo's ski routes over the map and over sun and shade, at the normal tile zoom. (VIEW-16, OVL-5, EARTH-4)
- **E09-REQ-12 — Nothing known:** WHILE `Ski routes` is on, the app shall mark the part of the map for which there is no data. IF the crosshair lies there, THEN the app shall also say `No ski route data here`. (PRIN-2, VIEW-17)
- **E09-REQ-13 — Ski routes that fail:** IF pictures of the ski routes can't be loaded while online, THEN the app shall say `Ski routes unavailable` until they are there. (PRIN-2, NETW-6, VIEW-17)
- **E09-REQ-14 — One gate:** The app shall request every picture of swisstopo through the gate, with limits of its own for `wmts.geo.admin.ch`. (NETW-1 to NETW-9)
- **E09-REQ-15 — Only what is on:** The app shall request pictures only of the chosen map, and of the ski routes only while they are on. (NETW-3)
- **E09-REQ-16 — Kept in the phone:** The phone apps shall keep swisstopo's pictures as browsed tiles with a limit of their own. (REG-1, REG-7, NETW-5)
- **E09-REQ-17 — Not in downloads:** A region shall hold no picture of swisstopo, and the page `Offline maps` shall say so. (REG-4)
- **E09-REQ-19 — Ski routes offline:** IF a picture of the ski routes isn't stored while the phone is offline, THEN the app shall say that they are missing. (PRIN-2, VIEW-17)
- **E09-REQ-20 — Look:** The app shall show the button, the card and the notices as DESIGN.md gives them, at every text size and window shape. (LOOK-1 to LOOK-5)
- **E09-REQ-21 — No pauses:** WHILE the map moves with the winter map and the ski routes on, no two frames shall be more than 100 ms apart. (BUDGET-3)

What the first story has built of these for the winter map stays as it is.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-5 (private position), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: what either map shows and requests, the regions and their tiles, and everything that the app calculates.
- Fixed here: `core` gets the area of the ski routes (AD-14), the port one more source of tiles named `routes`, and the settings the value `skiRoutes`. Both kinds of swisstopo share one gate, because they share one server.
- Not in this story: a legend of the routes' kinds of lines, what a route is called, ski routes in a download, and colours for the steepness of the slopes, which Q has dropped.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Shells" are the tests of the gate and the storage on Android and iPhone.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E09-REQ-02, E09-REQ-03, E09-REQ-15 | The switch on and off over each map | Shown and gone at once; place, zoom and time as before; no request for the ski routes while they are off | Engines; Android; iPhone |
| INV-6, VIEW-2 | The switch by keyboard and by a screen reader, in the lowest window and with the largest text | It can be reached and read, and says whether it is on | Engines |
| E09-REQ-04 | A restart; a first start; a value that is no switch | As it was; off; off | Engines; Android; iPhone; unit tests |
| E09-REQ-08 | Each map with and without the ski routes; the winter map offline in an app | The line, the card and the page name exactly the sources shown | Engines |
| E09-REQ-09 | The ski routes with sun and shade, all of one colour | From the top: routes, shade, map | Engines, by the colours of the screen |
| E09-REQ-09 | Adelboden with either map, in the sun and in the shade | The map and the routes can be read | Pictures with the real server, looked at and shown to Q |
| E09-REQ-12 | Across the edge of the area; Innsbruck | Hatched from the edge on; `No ski route data here` | Engines; unit tests; pictures with the real server |
| E09-REQ-13 | A server that answers 503 for one tile, for all, and then again with tiles | The notice while a tile on the screen is missing, and the tile hatched; neither afterwards | Engines |
| INV-1 | A server that doesn't answer for 1 s | `Loading ski routes …` until the tiles are there | Engines |
| E09-REQ-14, INV-4 | Both kinds of swisstopo at once, more than 20 requests; more than the rate allows; a pause that the server asks for | Never more than allowed for both together; the other servers go on | Engines; unit tests; shells |
| E09-REQ-16 | A tile is looked at twice, after 7 days, after `Clear browsed tiles`, and with a full storage | One request; shown at once and renewed; a new request; no kind takes room from another | Shells; Android |
| E09-REQ-17 | A region is downloaded while the ski routes show | The region holds the tiles that it held before, and none of swisstopo | Shells; engines for the page's text |
| E09-REQ-19 | The network goes while tiles of the ski routes are missing | The notice beside the one of the network; the missing tiles hatched, the stored ones shown | Engines; Android; iPhone |
| E09-REQ-20 | All windows and text sizes of the tests before; the longest texts; offline | Nothing covers anything else, and every text can be read | Engines; pictures looked at |
| E09-REQ-21 | The map is dragged with the winter map, the ski routes and sun and shade | No two frames more than 100 ms apart | Chromium, alone |

Verify: open the website in Adelboden, choose the winter map, switch on the ski routes and sun and shade, drag the sun through the morning, then search for Innsbruck.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-swiss-winter-map/epic-swiss-winter-map.md, section Requirements
- spec — spec/SPEC.md (EARTH-4, VIEW-10, VIEW-13, VIEW-14, VIEW-16, VIEW-17, OVL-5, REG-1, REG-2, REG-7, SRC-1, SRC-2, NETW-3 to NETW-5, STATE-4)
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/20-ski-routes.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-4, AD-12, AD-14)
