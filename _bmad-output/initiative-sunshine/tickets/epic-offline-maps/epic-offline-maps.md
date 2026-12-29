---
type: epic
title: "Offline maps"
parent: initiative-sunshine
covers: [CAP-7]
okrs: [OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-6, INV-7, INV-8]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: []
refined: false
risk: high
---

# Offline maps

## Description

The phone apps keep what the user has looked at, but nobody looks at every slope of a tour at every zoom before leaving. The seventh epic adds the page `Offline maps`. One tap there downloads the area on the map with everything that Sunshine needs to work in it: the images of the map and the heights of all the mountains that can throw a shadow on it.

## Outcome

A user downloads the area of a ski tour at home. In the valley without a network, Sunshine shows the same map, heights, sun times and shade as at home.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q tries both stories from their link | 1, 2 |

## Invariants

Word for word from the [plan](../../prd-sunshine/prd-sunshine.md#invariants), which owns them.

- **INV-1 — Honest results:** IF a value is missing or still being computed, THEN the app shall show it as unknown or as loading. (PRIN-2)
- **INV-2 — Approved cases:** On each platform, the app's own calculation code shall pass every approved case in `spec/cases/` within the case's tolerance.
- **INV-3 — Never in the way:** The app shall accept input while a computation or a request runs. (PRIN-3)
- **INV-4 — Free servers:** The app shall stay within the request limits of NETW-3 to NETW-9.
- **INV-5 — Private position:** The app shall send the user's position to no server. (PRIN-5, PRIVACY-2)
- **INV-6 — Usable by everyone:** Every control shall meet LOOK-5 for touch size, contrast and accessible name. On the website, every control shall also meet SITE-4 for the keyboard.
- **INV-7 — One product:** The three platforms shall behave, read and look the same, apart from what the approved design or section 6 of the spec sets per platform. (PRIN-6)
- **INV-8 — Spec wins:** IF a story contradicts a part of the spec that binds, THEN the building agent shall ask Q before it builds that story.

## Requirements

The rule in brackets holds the details and binds with them. "The app" means the two phone apps. The website has none of this (SITE-2). A region is a downloaded area.

**The page**

- **E07-REQ-01 — Entry:** The settings of the phone apps shall have `Offline maps` as their first entry, and the website shall have no such entry. (CFG-1, REG-2, SITE-2)
- **E07-REQ-02 — Page:** The page `Offline maps` shall hold the button `Download visible area` with a line under it, the list of the regions and the storage used. (REG-2)
- **E07-REQ-03 — What it costs:** The line under the button shall say which area is downloaded, how large it is, and about how much storage and time that takes. (REG-3)
- **E07-REQ-04 — Not possible:** IF the map is further out than zoom 11 or the area crosses the 180° meridian, THEN the app shall disable the button and say why. (REG-3)
- **E07-REQ-05 — Which area:** The app shall download the area that the map showed when the settings were opened, and on a wide window the one that it shows now. (REG-3, VIEW-3)

**A region**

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

**Downloading**

- **E07-REQ-16 — In order:** The app shall download one region at a time, in the order in which they were added, over any network. (REG-5)
- **E07-REQ-17 — Spares the servers:** The app shall send each server at most 2 requests at once and 5 in any second for downloads, and wait longer after each failure. (NETW-4, NETW-6, NETW-8, NETW-9, INV-4)
- **E07-REQ-18 — Never in the way:** The app shall load what the map and the sun need without waiting for a download, and no two frames shall be more than 100 ms apart. (NETW-4, BUDGET-3, INV-3)
- **E07-REQ-19 (OKR-4) — Goes on:** WHEN the network or enough storage is there again, or the app starts again, the app shall go on with the download by itself. (REG-5, KEEP-3, APPLE-3)
- **E07-REQ-20 — What it waits for:** WHILE a download can't go on, the region shall say what it waits for. (REG-6, INV-1)
- **E07-REQ-21 (OKR-4) — In the background:** The Android app shall go on with a download in the background and with the screen off, also after a restart of the phone. (REG-5, ANDROID-2, ANDROID-3)
- **E07-REQ-22 — Notification:** WHILE a region downloads, the Android app shall show a silent notification with the progress. (REG-5, ANDROID-3)
- **E07-REQ-23 — Asks:** WHEN a download starts and Android still lets the app ask, the Android app shall ask whether it may show notifications, and download whatever the answer is. (REG-5, ANDROID-2)
- **E07-REQ-24 — iPhone:** The iPhone app shall go on in the background for as long as iOS allows, and then say `Paused · open Sunshine to continue`. (REG-5, REG-6, APPLE-3)

**Storage**

- **E07-REQ-25 — Storage used:** The page shall show how much storage the images of the map and the heights take. (REG-2, KEEP-4)
- **E07-REQ-26 — Limit:** The limit for browsed tiles shall count only the tiles that belong to no region. (REG-7, CFG-1)
- **E07-REQ-27 — Clear:** `Clear browsed tiles` shall leave the regions as they are, and be disabled with a reason while a region downloads. (REG-7)
- **E07-REQ-28 — Whole tiles:** The app shall never use a tile that was stored in part, and go on working when nothing can be stored. (KEEP-2, REG-1)
- **E07-REQ-29 — After the update:** The app shall keep the tiles that earlier versions have stored. (KEEP-1)
- **E07-REQ-30 — Not in a backup:** The app shall leave regions and tiles out of the phone's backup and of a transfer to a new phone. (PRIVACY-3, AD-10)
- **E07-REQ-31 — Look:** The app shall show the page, its buttons and its question as DESIGN.md gives them, clear of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5)
- **E07-REQ-32 — Return:** WHEN the system has ended the app while the page was open, the app shall come back to the page with the same area. (VIEW-4, AD-11)
- **E07-REQ-33 (OKR-4) — Weak network:** WHILE the network is there but weak, the app shall show the tiles of a complete region at once and renew old ones afterwards. (NETW-5)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** An area works without a network | Download the area of a tour, switch on flight mode, and use Sunshine there as at home | E07-REQ-01 to E07-REQ-20, E07-REQ-25 to E07-REQ-33 | INV-1, INV-3, INV-4, INV-6, INV-7, INV-8 |
| **2** The download goes on by itself | Start a download, put the phone away, and find the region complete | E07-REQ-17, E07-REQ-19 to E07-REQ-24, E07-REQ-28, E07-REQ-31 | INV-1, INV-3, INV-4, INV-6, INV-7, INV-8 |

## Done when

- On Q's phone in flight mode, a downloaded area shows the same map, heights, sun periods and overlay as online (the plan's check for CAP-7), with the images that question 1 decides.
- A download that Q has started ends by itself, with the screen off and after the network was gone for a while.
- During a download, no server gets more than 5 requests for it in any second.
- Q has tried the whole epic on Android, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: offline maps on the website (SITE-2).
- Non-goal: searching without a network. Saved places and coordinates are found offline since the fifth epic.
- Non-goal: areas drawn by hand, a limit for the size of a region, and updates of a region that is complete. Its tiles are renewed when the user looks at them online.
- Non-goal: outlines of the regions on the map, and names that the user types (REG-6).
- Touch point: the settings get their first entry, and `Clear browsed tiles` and the limit leave the regions alone; owner: epic-settings-and-debug.
- Touch point: the store of the tiles learns which tiles belong to a region (AD-4); owner: epic-map-and-height.
- Touch point: the recent entries give a region its name; owner: epic-place-search.
- Touch point: a tap on a region moves the map and ends the waiting for the position, as a search result does; owner: epic-my-location.
- Touch point: the port gets an entry for the regions (AD-3), and the snapshot of the page the area of the open page (AD-11).

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 2.2, 3.2, 3.8 to 3.11, 5 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/4-offline-maps-large-text-landscape.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/14-offline-maps.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3 to AD-5, AD-10, AD-11)

## Notes

- Decision: 2026-12-29 — No separate product or architecture document for this epic. Spec section 3.8 has the behaviour, and AD-4 and AD-5 have the frame.
- Decision: 2026-12-29 — Two stories. The first downloads while Sunshine is open, the second also without it. They are built together and tried as one version, 0.14.0, as Q chose for the last four epics.
- Source conflict: REG-4 wants the images of all zooms up to 17. The people behind OpenTopoMap welcome apps ["as long as our server isn't strained too much, for example by mass downloads"](https://opentopomap.org/about) (translated). Since January 2026 it has been running on a smaller server. Three quarters of all images of a region belong to zoom 17.
  - Open question: **1.** Recommended (1a): a region holds the images up to zoom 16. From zoom 15.5 on, the map without a network shows these enlarged: the same paths and contour lines, but blurred and without house numbers (both are at the end of the picture). An area as large as Q's phone shows at zoom 11, 11 × 23 km, then takes 2100 images in place of 8100, and about 8 minutes in place of 28. Else (1b): up to zoom 17, as in the spec.
  - With 1a, VIEW-6 changes, too: without a network, an image of zoom 17 that isn't stored is no longer grey if the one of zoom 16 is there. This also helps outside the regions.
  - In both cases, before anybody but Q gets the app, the operators should get a short message about it, as they ask for on the same page. That belongs to the release and not to this epic. Q sends it, and the text will be ready.
- Source conflict: REG-6 calls each region after the coordinates of its centre, and regions show nowhere on the map. With three or four of them, nobody knows which is which.
  - Open question: **2.** Recommended (2a): a region gets the name of the place that the user last chose in the search, if it lies in the area, and the coordinates otherwise. A second one at the same place gets a number. A tap on a region shows it on the map, which VIEW-3 and VIEW-7 then allow. Else (2b): coordinates and no tap, as in the spec.
- Source conflict: Four small places of the spec don't fit any more.
  - Open question: **3.** Recommended (3a): change all four. Else (3b): Q names those that stay as they are.
  - The line under the button counts tiles (REG-3), which says nothing to a user. Change: it says which area it is and how much storage and time the download takes, `Lauterbrunnen, 5.1 × 11.1 km, about 55 MiB, about 2 min`.
  - A stored tile that is out of date is asked for again before it is used (NETW-5). In a valley with a weak network the app would wait for each of them, up to 20 s, although all are there. Change: tiles of a region show at once and are renewed afterwards.
  - A region says that it waits for the network or for storage (REG-6), but not that a server refuses. It would read `Downloading 99 %` for ever, and `Clear browsed tiles` would stay disabled. Change: it says `Incomplete (99 %) · waiting for the server`, and counts as waiting.
  - ANDROID-2 lists every permission of the app, and ANDROID-3 names the kind of background work. Change: from Android 14 on, the app has one more permission, for downloads that the user has started (see the assumption about Android 14). Android gives it without asking the user.
- Assumption: A region starts with the coarse images and ends with the fine ones, so that an unfinished one is already of use.
- Assumption: The size in the line under the button is worked out from the usual size of the images at each zoom, and can be off by about a third. The list shows the real size once a region is complete.
- Assumption: On a wide window the page stands beside the map, and the line under the button follows the map (VIEW-3).
- Assumption: A region keeps its name when `Clear saved places` removes the search that gave it.
- Assumption: A tap on the notification opens Sunshine. A download is stopped by deleting its region.
- Assumption: From Android 14 on, a download runs as what Android calls a [user-initiated data transfer](https://developer.android.com/develop/background-work/background-tasks/uidt). The architecture names WorkManager, but since Android 16 such work may run for about [20 minutes in an hour](https://developer.android.com/topic/performance/power/power-details), also with a notification. A large region would stand still in between. On Android 10 to 13 WorkManager does it, as planned. (Android's pages, read on 29 December 2026.)
- Risk: The server of the map belongs to volunteers. It could slow down or block requests for regions. The download then waits and tries again (NETW-8, NETW-9), and the region says what it waits for. They also plan to [switch to vector tiles](https://opentopomap.org/about) and promise to keep serving images.
- Risk: On iPhones a download in the background can't be tested by us. The simulator has no background work, and nobody here has an iPhone. Apple's own support has confirmed a [fault with a locked screen](https://developer.apple.com/forums/thread/796138), and users still report it for iOS 26.2. The app therefore treats every stop by iOS alike: the region says `Paused · open Sunshine to continue`.
- Risk: Android's own list of running apps has a button to stop Sunshine. It ends the app at once, and Android then starts no download by itself. The region goes on when Sunshine is opened the next time.
- Risk: The kept tiles of 0.13 have to survive the change of the store. The test takes a store that 0.13 has written.
