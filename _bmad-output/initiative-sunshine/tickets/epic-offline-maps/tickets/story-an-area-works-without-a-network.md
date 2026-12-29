---
id: 1
type: story
title: "An area works without a network"
parent: epic-offline-maps
covers: [E07-REQ-01, E07-REQ-02, E07-REQ-03, E07-REQ-04, E07-REQ-05, E07-REQ-06, E07-REQ-07, E07-REQ-08, E07-REQ-09, E07-REQ-10, E07-REQ-11, E07-REQ-12, E07-REQ-13, E07-REQ-14, E07-REQ-15, E07-REQ-16, E07-REQ-17, E07-REQ-18, E07-REQ-19, E07-REQ-20, E07-REQ-25, E07-REQ-26, E07-REQ-27, E07-REQ-28, E07-REQ-29, E07-REQ-30, E07-REQ-31, E07-REQ-32, E07-REQ-33, E07-REQ-34]
okrs: [OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["4.2", "5.2", "6.2"]
refined: true
hitl: false
risk: high
---

# An area works without a network

## Description

The settings get a first entry, `Offline maps`. It opens a page with one button, which downloads the area that the map shows.

**What the user sees.** Under the button stands how large the area is, how much storage it takes and how long the download lasts. A tap adds it to the list below, where a bar grows until the region is complete. From then on Sunshine works in that area without a network. A pencil beside each region changes its name, and a bin deletes it, after a question.

**What Q does.** Move the map to the area of a tour, zoom to about 11 or 12, and tap `Download visible area` in the settings under `Offline maps`. Wait until the region is complete, switch on flight mode, close Sunshine and open it again. Look at the area at several zooms, move the sun, and switch on sun and shade.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E07-REQ-01 — Entry:** The settings of the phone apps shall have `Offline maps` as their first entry, and the website shall have no such entry. (CFG-1, REG-2, SITE-2)
- **E07-REQ-02 — Page:** The page `Offline maps` shall hold the button `Download visible area` with a line under it, the list of the regions and the storage used. (REG-2)
- **E07-REQ-03 — What it costs:** The line under the button shall say which area is downloaded, how large it is, and about how much storage and time that takes. (REG-3)
- **E07-REQ-04 — Not possible:** IF the map is further out than zoom 11 or the area crosses the 180° meridian, THEN the app shall disable the button and say why. (REG-3)
- **E07-REQ-05 — Which area:** The app shall download the area that the map showed when the settings were opened, and on a wide window the one that it shows now. (REG-3, VIEW-3)
- **E07-REQ-06 — Adding:** WHEN the user taps the button, the app shall add the region at the top of the list and say so in place of the line. (REG-3)
- **E07-REQ-07 (OKR-4) — As with a network:** WHILE there is no network, the app shall show the same map, heights, horizons, sun periods and overlay in a complete region as online, down to the zoom that REG-4 names. (REG-4, TERR-4, INV-1)
- **E07-REQ-08 — Zoomed in further:** WHILE there is no network, the app shall show an image of zoom 16 enlarged where the one of zoom 17 isn't stored. (REG-4, VIEW-6)
- **E07-REQ-09 — Nothing twice:** A download shall not ask a server for a tile that is stored or that the map or the sun are just loading. (REG-5, NETW-3, NETW-5)
- **E07-REQ-10 — Stays:** The app shall keep the tiles of a region until the user deletes it. (REG-7, KEEP-1)
- **E07-REQ-11 — Progress:** The app shall show how far each download is, and 100 % only when the region is complete. (REG-5, REG-6, INV-1)
- **E07-REQ-12 (OKR-4) — Name:** The app shall name a region after the place that was last chosen in the search, if it lies in the area, and after the coordinates of its centre otherwise. Two regions shall not have the same name. (REG-6, FIND-8)
- **E07-REQ-13 — Show it:** WHEN the user taps a region, the app shall show its area on the map, as after a chosen search result. (REG-6, VIEW-3, VIEW-7, POS-1)
- **E07-REQ-14 — Complete:** WHEN a region is complete, the app shall show the day and the size of the region. (REG-6, KEEP-4)
- **E07-REQ-15 — Delete:** WHEN the user deletes a region and confirms it, the app shall remove the region at once, stop its download, and keep the tiles that another region uses. (REG-6)
- **E07-REQ-16 — In order:** The app shall download one region at a time, in the order in which they were added, over any network. (REG-5)
- **E07-REQ-17 — Spares the servers:** The app shall send each server at most 2 requests at once and 5 in any second for downloads, and wait longer after each failure. (NETW-4, NETW-6, NETW-8, NETW-9, INV-4)
- **E07-REQ-18 — Never in the way:** The app shall load what the map and the sun need without waiting for a download, and no two frames shall be more than 100 ms apart. (NETW-4, BUDGET-3, INV-3)
- **E07-REQ-19 (OKR-4) — Goes on:** WHEN the network or enough storage is there again, or the app starts again, the app shall go on with the download by itself. (REG-5, KEEP-3, APPLE-3)
- **E07-REQ-20 — What it waits for:** WHILE a download can't go on, the region shall say what it waits for. (REG-6, INV-1)
- **E07-REQ-25 — Storage used:** The page shall show how much storage the images of the map and the heights take. (REG-2, KEEP-4)
- **E07-REQ-26 — Limit:** The limit for browsed tiles shall count only the tiles that belong to no region. (REG-7, CFG-1)
- **E07-REQ-27 — Clear:** `Clear browsed tiles` shall leave the regions as they are, and be disabled with a reason while a region downloads. (REG-7)
- **E07-REQ-28 — Whole tiles:** The app shall never use a tile that was stored in part, and go on working when nothing can be stored. (KEEP-2, REG-1)
- **E07-REQ-29 — After the update:** The app shall keep the tiles that earlier versions have stored. (KEEP-1)
- **E07-REQ-30 — Not in a backup:** The app shall leave regions and tiles out of the phone's backup and of a transfer to a new phone. (PRIVACY-3, AD-10)
- **E07-REQ-31 — Look:** The app shall show the page, its buttons and its question as DESIGN.md gives them, clear of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5)
- **E07-REQ-32 — Return:** WHEN the system has ended the app while the page was open, the app shall come back to the page with the same area. (VIEW-4, AD-11)
- **E07-REQ-33 (OKR-4) — Weak network:** WHILE the network is there but weak, the app shall show the tiles of a complete region at once and renew old ones afterwards. (NETW-5)
- **E07-REQ-34 — Rename:** WHEN the user gives a region another name, the app shall keep that name, whether the region is complete or not. (REG-6)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: what the app keeps of the places that the user has looked at, and its limit. A store that 0.13 has written keeps all its tiles.
- Must not change: how fast map, heights, horizon and overlay come while the user moves the map, with a download beside them.
- Must not change: the website. It has neither the entry nor the page.
- Not in this story: downloads while Sunshine isn't open, and the notification (story 2).

## Verification

"Engines" are Chromium, WebKit and Firefox, with a made-up phone behind the port. "Phones" are simulated Android phones (10 and 17) and the iPhone simulator. "Store tests" run on both phones without the page. All tiles come from the test's own server.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E07-REQ-01 | The settings of the phone apps and of the website | The first entry with its line; nothing on the website | Engines, both phones |
| E07-REQ-02, E07-REQ-31, INV-6 | The page without a region, with one in each state, with 20 regions; 360 × 640, 390 × 844, 844 × 390 and 1280 × 800 pt; at 100 %, 200 % and the largest text; a screen reader | As in the picture; nothing cut off; every button 48 pt and with a name; the progress is read as a value | Engines; pictures from both phones |
| E07-REQ-03 | Areas at zoom 11 to 17 near Lauterbrunnen, at 70° N, at the equator and in the southern half | Width and height as calculated; the number of tiles within 2 % of what the download then asks for; the time from that number; the storage within a third of what a complete region takes, with sizes of real images | Unit tests of `core`; one download on a phone |
| E07-REQ-04 | Zoom 10.99 and 11; an area across 180°; one 50 km from it | The button is grey with its reason; at 11 it can be tapped; the area near 180° loads the heights on both sides | Engines, unit tests of `core` |
| E07-REQ-05 | The settings opened, then the page; on a wide window the map is moved beside the page | The area from before the settings; on the wide window the new one | Engines |
| E07-REQ-06 | A tap; a second tap; the page left and opened again | The region stands first in the list, the button is grey with `Added to the list below.`; no second region; after the return it can be tapped again | Engines, both phones |
| E07-REQ-07, INV-1 | A complete region without a network, in a store that was empty before: the map at zooms 5 to 15 with the crosshair in the middle and just inside each corner; height, horizon, sun periods and overlay there, compared with the same online | Inside the region the same picture and the same numbers, nothing unknown; no answer from a server is needed | Unit tests of `core` for every tile that horizon and overlay read; both phones for the whole |
| E07-REQ-08 | The same region at zooms 15.4, 15.6 and 17, without and with a network; a place of which nothing is stored | Without: from 15.5 on the images of zoom 16, enlarged; with: those of zoom 17; grey where nothing is stored | Engines, both phones |
| E07-REQ-09 | Two regions that overlap; an area that was looked at before; a tile that the map asks for while the download reaches it | Each tile is asked for once | Store tests |
| E07-REQ-10, E07-REQ-26 | A region larger than the limit; some of its tiles are renewed by looking at them online; then browsing beyond the limit; then a lower limit | All tiles of the region stay, the renewed ones too; the least recently used others go | Store tests |
| E07-REQ-11, INV-1 | A download with some tiles that the server doesn't have, and one that fails | Per cent rounded down; missing tiles count as done; 99 % and not 100 % while one is open | Store tests, engines |
| E07-REQ-12 | Among the recent entries a place inside the area, only one outside, two inside, none, only coordinates and texts; the same after a restart without opening the search; a second region at the same place | The place, the coordinates, the later place, the coordinates, the coordinates, in the chosen format; the second one gets a number, `Lauterbrunnen 2` | Engines |
| E07-REQ-34 | A region with a place's name and one with coordinates, renamed while it downloads and when complete; `Cancel`; the same name saved again; spaces around the name, only spaces, 61 characters, a name that another region has; then the app is started again and the coordinates get another format | The new name in the list and in the question before deleting; nothing changes with `Cancel` or the same name; trimmed, not possible, at most 60, with a number; the names stay, and only coordinates follow the format | Unit tests, engines, both phones |
| E07-REQ-13 | A tap on a region, upright and on a wide window, also while the location button waits | The map shows the area as it was when it was downloaded; page and settings are closed, on the wide window they stay; the button waits no longer | Engines |
| E07-REQ-14 | A region becomes complete | The day in the phone's time zone and the size of its tiles in MiB | Store tests, engines |
| E07-REQ-15 | Deleting: `Cancel`; `Delete` while it downloads, while it waits, when complete; two regions that overlap; a phone that is full | The question; it disappears at once and its requests stop; the tiles of the other region stay, the rest count towards the limit | Store tests, engines, both phones |
| E07-REQ-16 | Three regions; the first one is deleted on the way; mobile data; the page is left | One after the other in the order in which they were added; it goes on | Store tests, both phones |
| E07-REQ-17, INV-4 | A download beside browsing; a server that is fast, slow, fails, and answers 429 and 503 | Never more than 2 at once and 5 in any second for the download, for each server; waits of 5 s, 10 s and so on up to 5 min, for the whole server and not for each tile; no request during the pause; a half answer is a failure | Store tests against a server that notes the times |
| E07-REQ-18, INV-3 | A drag of the map and of the sun during a download; tiles needed for the map | At most 100 ms between two frames; the map's requests don't wait for the download | A simulated phone, by itself; store tests |
| E07-REQ-19 | The network goes and comes back; the app is ended and opened again at 30 % | It goes on by itself; no stored tile is asked for again | Both phones |
| E07-REQ-20 | No network; storage low (iPhone: below 500 MiB); a server that refuses for a minute | `Incomplete (<p> %) · waiting for network`, `· waiting for storage`, `· waiting for the server`; the others say `Waiting` | Both phones, engines |
| E07-REQ-25 | Storage used before, during and after a download, after clearing | The sum of the tiles' data in MiB, brought up to date while the page is open | Store tests, engines |
| E07-REQ-27 | `Clear browsed tiles` with a complete region, during a download, and while one only waits; on a phone without any free storage, with and without a region | Only the browsed tiles go; not available with its reason; available; on the full phone it works or says that it didn't | Store tests, engines |
| E07-REQ-28 | The app is killed 50 times during a download; a write that fails; a damaged database | No half tile is ever used; the download goes on; the app never ends; after the damage the regions are still in the list, incomplete, and load again | Store tests |
| E07-REQ-32 | The system ends the app while the page is open, before and after a tap on the button | The page with the same area and the same list | Engines, both phones |
| E07-REQ-33 | A complete region whose tiles are all out of date, with a server that answers after 9 s and one that never does | Map, heights and sun periods as fast as without a network; the tiles are renewed afterwards where the server answers | Store tests, a phone |
| E07-REQ-30 | A backup of each app with a region, restored into an empty one | No region, no tile; the settings are there | An Android phone; tests of the iPhone app |
| E07-REQ-29 | A store written by 0.13 | All tiles are there and count as browsed | Store tests |

Verify: on Q's phone in flight mode, a downloaded area shows the same map, heights, sun periods and overlay as at home.

Tests never send a request to the real servers. The usual sizes of the images come from a few dozen real ones, fetched once by hand.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-offline-maps/epic-offline-maps.md, section Requirements
- spec — spec/SPEC.md, sections 2.2, 3.2, 3.8 to 3.11 and 5
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/14-offline-maps.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3 to AD-5, AD-10, AD-11)

## Notes

- `core` works out the tiles of a region as one rectangle for each zoom and server (AD-5). Near 180° it is two. The shells keep these rectangles, so a tile needs no list of the regions it belongs to. Whether it belongs to one stands in a column of its own, which decides what the limit may remove.
- The heights of a region reach 150 km beyond its edge at zoom 10, 25 km at 11, 6 km at 12 and 1.5 km at 13 and 14 (TERR-4). These are at least 200 tiles or about 30 MiB, also for the smallest area.
- Every change to a store stays a single statement (AD-4). A region that was deleted halfway, for example because the phone was switched off, is cleaned up at the next start.
- The gate gets a second line for downloads with limits of its own, so that browsing never waits (NETW-4). The pause of a server holds both (NETW-9).
- The list of the regions lies in a file of its own. Whether a region is complete follows from the tiles that are there, so that a lost store of tiles leads to a new download and not to a wrong `complete`.
- After a failure the download waits for the server as a whole. If it waited for each tile alone (NETW-8), a server in trouble would still get 5 requests a second.
- The name of a region is made in `core`: from the recent entries, the coordinates or the user's text. The shells only keep it. A region without a name of its own keeps none, so that its coordinates follow the setting.
- The recent entries are read when the search opens for the first time. The page `Offline maps` needs them, too.
- A download of the smallest region takes about 40 s because of the limit of 5 a second. The tests of the page use a made-up phone, and only few tests on the phones download a whole region.
