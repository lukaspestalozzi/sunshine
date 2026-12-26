---
id: 3
type: story
title: "The map copes without network and after a restart"
parent: epic-map-and-height
covers: [E01-REQ-22, E01-REQ-23, E01-REQ-24, E01-REQ-25, E01-REQ-26, E01-REQ-27, E01-REQ-28, E01-REQ-29, E01-REQ-33, E01-REQ-34, E01-REQ-37]
okrs: [OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [2]
refined: true
hitl: false
risk: medium
---

# The map copes without network and after a restart

## Description

The phone apps keep every tile that they fetch. In flight mode or in a valley without reception, the map and the heights are there wherever the user has been before. A small notice says that the phone is offline. When the network returns, the notice goes and the gaps fill by themselves.

Sunshine opens where the user left it: after closing the app, after a restart of the phone, and when the system ended the app in the background. On the website, a new visit opens the last view too.

The website spares the free servers with its own limits. When those limits make the user wait, it says so.

**Why it comes now.** Sunshine is for the mountains, where the network is often missing. The kept tiles are also what the offline maps of a later epic build on.

**What Q does.** Look at an area, switch to flight mode, close the app and open it again. The same view is there with its map and its heights.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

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
- **E01-REQ-34 — Look:** The app shall show every text and control as DESIGN.md gives it, inside the safe area. (LOOK-1, LOOK-2, LOOK-5, VIEW-10)

E01-REQ-26 has held since story 1. What is new here is the kept tile that steps in when a request fails (NETW-6), and the network's return, which allows a failed tile a new request at once (STATE-2).

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the map moves as in stories 1 and 2, with at most 100 ms between two frames; the approved cases pass.
- Not in this story: offline maps of whole regions, the setting for the limit and `Clear browsed tiles` (E07); the choices of `Start at` other than the last view (E05). The website keeps no tiles of its own: they live in the browser's cache alone (NETW-5).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator. "Our server" is a tile server that the tests start themselves. It can give its tiles an age, a time to live, an `ETag` and a `Last-Modified`, and it can answer 304.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E01-REQ-22 | The network goes, and comes back | The notice is there, word for word, within 5 s; the map still moves; within 5 s of the network's return the notice is gone | Engines, phones |
| E01-REQ-22, E01-REQ-34, INV-6 | The notice at 390 × 844, 844 × 390 and 1280 × 800, at 100 % and 200 % text, with the card closed and open | Under the line of sources, with font, colours and distances of DESIGN.md; it covers neither the crosshair nor the height; it can be read in full; a screen reader hears it when it comes | Engines; pictures from both phones |
| E01-REQ-23, REG-1 | Tiles that are fresh; the app shows them again after a restart | No request | Phones |
| E01-REQ-23, NETW-5 | Tiles whose time has run out: with an `ETag`, with only a `Last-Modified`, with neither; the server answers 304 or 200. Tiles with `max-age` and `Age`, with only `Expires`, with none of them | A conditional request with the right header, or a plain one; after 304 the kept tile is shown and is fresh again, after 200 the new one replaces it; fresh for `max-age` less `Age`, until `Expires`, or for 7 days | Both apps' stores and gates against our server |
| E01-REQ-23, NETW-6 | A 404; a 500, a silent server and an answer that is no picture, for a tile that is kept and for one that isn't | The 404 is kept as "not published"; on a failure the kept tile is used, else the tile is unavailable; nothing of a failure is kept | Both apps' stores and gates |
| E01-REQ-23, REG-7 | More tiles than the limit holds, with a small limit; the limit of each kind | The least recently used ones go first; each kind has 512 MiB of its own | Both apps' stores |
| E01-REQ-23, KEEP-1, KEEP-2 | A store that is damaged, or has no space | The app starts and shows the map from the server; a tile is kept whole or not at all | Both apps' stores |
| E01-REQ-37 | The rules for backups and transfers | Only the last view goes into them; the tiles are in a folder that the phone leaves out | Both apps |
| E01-REQ-24 | No network; tiles that are kept and whose time has run out; the app started anew | Map and height are there | Phones |
| E01-REQ-25 | Tiles fail while there is no network; the network returns; the user does nothing | Within 5 s they are asked for again; map and height are there; nothing that is off the screen is asked for | Engines, phones |
| E01-REQ-27, INV-4 | More tiles than the limits allow within 10 s; the same while offline; the limits on a simulated clock | The notice comes when a needed tile has waited for 2 s because of the limits, and goes with the last such tile; offline, the other notice stands in its place; many requests at once or a pause of the server don't bring it | Browser |
| E01-REQ-28 | A new visit and a new start after the map was moved; stored values that are missing, damaged or out of range; a browser without storage | The last view; else the Alps overview; the app always starts; the card is closed | Engines, phones |
| E01-REQ-28, STATE-4 | The first frame of the map after a start | It shows the last view, never the Alps overview first | Engines |
| E01-REQ-29, VIEW-4 | The card is open, the user leaves the app, the system ends it, the user comes back. The same when the web view alone ends | The view that the user left, with the card open | Phones |
| E01-REQ-33 | Back on the map; then a new start | The app is left; the next start is a launch: last view, card closed | Android |

Verify: on Q's phone in flight mode, an area seen before still shows its map and heights. After closing and opening the app, the same view is there.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-map-and-height/epic-map-and-height.md, section Requirements
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-4, AD-10, AD-11)

## Notes

- Decision: 2026-12-26 — Q approved the epic's plan ("1a. 2 done go ahead") and tried story 2 ("works. go ahead"). This file only writes out what that plan says, so it needs no second approval.
- Assumption: Back leaves the app even while the card with the sources is open. VIEW-2 lets Back leave from the map, and the card is part of the map's screen, not a page of its own.
- Assumption: After the system ended the app, an open card is open again; after a launch it is closed. STATE-3 says so for a launch, VIEW-4 for a return.
- Assumption: The website's own limits are the ones over a time, 10 s or 60 min. Waiting for one of the 20 or 5 places at a server is normal loading, and a pause that a server asks for has its own rule.
- Assumption: The last view goes into the phone's backup, as settings do (PRIVACY-3). The tiles don't.
- Assumption: Two tabs of the website share one last view: the one moved last wins.
