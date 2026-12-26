---
id: 2
type: story
title: "The crosshair shows the height"
parent: epic-map-and-height
covers: [E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-19, E01-REQ-20, E01-REQ-21, E01-REQ-26, E01-REQ-34]
okrs: [OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - spec/cases/README.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [1]
refined: true
hitl: false
risk: medium
---

# The crosshair shows the height

## Description

A small white label beside the crosshair gives the height of the ground there. It follows the map while the user moves it. Where the height is not known yet, the label says `…`, and where it can't be known, `unknown`.

The line `© OpenStreetMap, OpenTopoMap, Mapterhorn` becomes a button. It opens a card that says where the map and the heights come from, with links.

**Why it comes now.** Every later number of Sunshine is worked out from the same height data: the ridge, the sun periods and the shade. This story reads that data for the first time and checks it against the approved values on all three platforms.

**What Q does.** Put the crosshair on a summit and compare the height with the one on the map. Then tap the line of sources and open a link.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E01-REQ-16 — Height:** The app shall show the ground height under the crosshair beside it in whole metres. (INFO-1, TERR-1, TERR-3, BUDGET-4)
- **E01-REQ-17 — Being determined:** WHILE the height is being determined, the app shall show `…` in its place. (INFO-1, INV-1)
- **E01-REQ-18 — Unknown height:** IF an elevation tile that the height needs is unavailable, THEN the app shall show `unknown` in its place. (INFO-1, TERR-2, NETW-6)
- **E01-REQ-19 — Open sea:** IF the elevation server answers 404 at zoom 12, THEN the app shall take the height there as 0 m. (TERR-2)
- **E01-REQ-20 — Few tiles:** The app shall read at most 4 elevation tiles for one height. (BUDGET-5)
- **E01-REQ-21 — Map information:** WHEN the user taps the line of sources, the app shall open the card with the full attributions and their links. (VIEW-13, SRC-2, VIEW-2)
- **E01-REQ-26 — Patient with the servers:** IF a request fails or a server asks for a pause, THEN the app shall wait as NETW-8 and NETW-9 say before the next request. (NETW-6, NETW-8, NETW-9)
- **E01-REQ-34 — Look:** The app shall show every text and control as DESIGN.md gives it, inside the safe area. (LOOK-1, LOOK-2, LOOK-5, VIEW-10)

Story 1 brought the rules for requests for map tiles. Here they hold for elevation tiles too: E01-REQ-12 (at most 5 at once; on the website also 400 in any 10 s and 2000 in any 60 min), E01-REQ-13 and E01-REQ-35.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the map moves as in story 1, with at most 100 ms between two frames.
- Not in this story: heights that come back by themselves with the network, and kept tiles (story 3); coarser tiles for places without data at zoom 13 and 14 (E03); the rows `Shade` and `Unknown` of the card (E04).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator. "Our server" is a tile server that the tests start themselves. It answers with the pinned tiles of `spec/testdata/`, and elsewhere with a tile that has one height all over.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E01-REQ-16, INV-2 | The 24 approved cases on heights and map scale (`ref-25` to `ref-42`, `ref-57`) | Every case passes with the app's own code. No case is left out, and none reads a tile outside its set. | Engines, phones |
| E01-REQ-16 | The crosshair at the points of `ref-31`, `ref-32` and `ref-33` | 4148 to 4159 m, 3957 to 3968 m and 4263 to 4274 m; the label and the case give the same height | Engines, phones |
| E01-REQ-16 | A drag inside a tile that is there | The height changes in the same frame as the coordinates | Engines |
| E01-REQ-16 | One height with its tiles in memory | Less than 0.1 ms, as the median of 3 runs | Chromium |
| E01-REQ-16, INV-3 | A drag over many elevation tiles while they are read | The longest pause stays at most 100 ms | Engines |
| E01-REQ-17 | Our server waits 2 s with its answer; the map moves to a new tile | `…`, then the height; never the height of the place before | Engines |
| E01-REQ-18 | Our server answers 500 or 403, or hangs up; a tile that is no picture, has 256 px, or holds a height of 20 000 m | `unknown`, no number | Engines |
| E01-REQ-18, NETW-8 | The map rests on a place whose tile failed, for 10 s; then it moves on inside the same tile | No second request while it rests; one after the next rest | Engines |
| E01-REQ-18, NETW-6 | Our server never answers | `unknown` after 20 s without data | Browser, both phone apps |
| E01-REQ-19 | Our server answers 404 | `0 m` | Engines, phones |
| E01-REQ-20 | The crosshair where four tiles meet (`ref-30`) | Four requests, 1131 to 1133 m | Engines |
| E01-REQ-12, INV-4 | Quick panning for 30 s at zoom 12; the limits on a simulated clock | At most 5 requests at once; on the website at most 400 in any 10 s and 2000 in any 60 min; no tile twice while it is in memory; a tile that the crosshair has left is dropped | Browser, both phone apps |
| E01-REQ-13, E01-REQ-35 | All requests that leave the app | Only to our server in place of OpenTopoMap and Mapterhorn; User-Agent of NETW-2 from the phone apps | Engines, phones |
| E01-REQ-26 | Our server answers an elevation tile with 503 and `Retry-After: 5` | Nothing goes to the elevation server for 5 s, and the map tiles go on | Browser, both phone apps |
| E01-REQ-21 | A tap on the line; a tap on the card; a tap on the line; the card open and a tap on the map | The card opens with the two lines of SRC-2 word for word; it stays; it closes; it closes and the map stays where it is | Engines, phones |
| E01-REQ-21, VIEW-2 | A tap on each of the four links | The address of SRC-2 opens in a new tab, from the phone apps in the phone's browser. The app stays as it was. | Engines, phones |
| E01-REQ-21, VIEW-11 | The card at 390 × 844, 844 × 390, 1280 × 800 and 390 × 480, at 100 % and 200 % text | It covers neither the crosshair nor the height, and every line can be reached, if need be by scrolling | Engines |
| E01-REQ-34, INV-6 | The label, the line and the card | Font, sizes, colours and distances as DESIGN.md; the line can be tapped on at least 48 × 48 pt, a link on at least 24 × 24 pt; all of it works with the keyboard; a screen reader hears `Altitude 2126 m` and that the card is open | Measured in the engines; pictures from both phones |
| E01-REQ-34 | 200 % text in the browser, the largest text size on both phones | Height, line and card can be read in full | Engines, phones |

Verify: put the crosshair on the summit of the Jungfrau at map zoom 15 or more, on the website and in the Android app. The label shows between 4148 and 4159 m.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-map-and-height/epic-map-and-height.md, section Requirements
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3 to AD-9)

## Notes

- Decision: 2026-12-26 — Q approved the epic's plan ("1a. 2 done go ahead") and tried story 1. This file only writes out what that plan says, so it needs no second approval.
- Assumption: A tap on the map that closes the card doesn't also move the map. VIEW-13 says that the tap closes the card, VIEW-6 that a tap centres the map; both at once would surprise.
- Assumption: While the map moves, a new elevation tile is asked for once the crosshair has needed it for a tenth of a second. A quick pan over many tiles then costs the free server nothing, and a slow one keeps showing heights.
- Assumption: While the card is open, it takes the place of the longest pause, which goes on counting. VIEW-11 lets the debug lines give way first.
