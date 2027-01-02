---
type: epic
title: "Swiss winter map"
parent: initiative-sunshine
covers: [CAP-9]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8]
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

# Swiss winter map

![The plan's picture](../../ux-system-sunshine/mockups/16-winter-map.png)

The coloured slopes in this picture are no longer part of the plan (see Notes).

## Description

So far the map is OpenTopoMap, which is made for summer. The ninth epic adds swisstopo's winter map as a second choice, and for either map the ski routes of swisstopo and the SAC. A new round button switches between them.

## Outcome

A user plans a ski tour on the map they know from swisstopo, with the routes and the sun in one place.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | Q follows a ski route on the map and reads when the sun reaches it | 1, 2 |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q tries both stories from their links | 1, 2 |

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

The rule in brackets holds the details and binds with them. "The app" means all three platforms.

**The choice**

- **E09-REQ-01 — Button:** The app shall show a round button `Map layers` under the location button, online and offline. (VIEW-11, LOOK-5)
- **E09-REQ-02 — Card:** WHEN the user taps `Map layers`, the app shall open a card with the maps `OpenTopoMap` and `Swiss winter map` and the switch `Ski routes`.
- **E09-REQ-03 (OKR-1) — At once:** WHEN the user changes a choice, the app shall show it at once and leave place, time and overlay as they are.
- **E09-REQ-04 — Remembered:** The app shall keep the choices across restarts. OpenTopoMap without ski routes is the first state. (STATE-4)

**The winter map**

- **E09-REQ-05 (OKR-4) — Source:** WHILE `Swiss winter map` is chosen, the app shall show swisstopo's `Landeskarte Winter`. (SRC-1, to be extended)
- **E09-REQ-06 — Sharpness:** The app shall show the winter map one tile zoom finer than OpenTopoMap, so that its names have a normal size on a phone.
- **E09-REQ-07 — Outside its area:** IF the crosshair lies where the winter map has no picture at this zoom, THEN the app shall say `No Swiss winter map here`, with the action `OpenTopoMap`. The part of the map outside its area shall be Fog, never white. (VIEW-6)
- **E09-REQ-08 — Sources named:** The app shall name the sources of the map, of what is shown in its place, and of the ski routes while they are on, in the line of sources, on the card behind it and on the page `Sources and licences`. (VIEW-13, SRC-2)

**The ski routes**

- **E09-REQ-09 (OKR-1) — Ski routes:** WHILE `Ski routes` is on, the app shall draw swisstopo's ski routes over the map and over sun and shade, at the normal tile zoom. (VIEW-16, OVL-5, EARTH-4)
- **E09-REQ-10, E09-REQ-11:** dropped with the coloured slopes.
- **E09-REQ-12 — Nothing known:** WHILE `Ski routes` is on, the app shall mark the part of the map for which there is no data. IF the crosshair lies there, THEN the app shall also say `No ski route data here`. (PRIN-2, VIEW-17)
- **E09-REQ-13 — Ski routes that fail:** IF pictures of the ski routes can't be loaded while online, THEN the app shall say `Ski routes unavailable` until they are there. (PRIN-2, NETW-6, VIEW-17)

**Servers and storage**

- **E09-REQ-14 — One gate:** The app shall request every picture of swisstopo through the gate, with limits of its own for `wmts.geo.admin.ch`. (NETW-1 to NETW-9)
- **E09-REQ-15 — Only what is on:** The app shall request pictures only of the chosen map, and of the ski routes only while they are on. (NETW-3)
- **E09-REQ-16 — Kept in the phone:** The phone apps shall keep swisstopo's pictures as browsed tiles with a limit of their own. (REG-1, REG-7, NETW-5)
- **E09-REQ-17 — Not in downloads:** A region shall hold no picture of swisstopo, and the page `Offline maps` shall say so. (REG-4)
- **E09-REQ-18 — Offline:** IF a picture of the winter map isn't stored while the phone is offline, THEN the app shall show the stored picture of OpenTopoMap in its place.
- **E09-REQ-19 — Ski routes offline:** IF a picture of the ski routes isn't stored while the phone is offline, THEN the app shall say that they are missing. (PRIN-2, VIEW-17)

**Look and speed**

- **E09-REQ-20 — Look:** The app shall show the button, the card and the notices as DESIGN.md gives them, at every text size and window shape. (LOOK-1 to LOOK-5)
- **E09-REQ-21 — No pauses:** WHILE the map moves with the winter map and the ski routes on, no two frames shall be more than 100 ms apart. (BUDGET-3)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** The Swiss winter map | Choose the winter map, look at a tour in the Bernese Oberland with sun and shade on, then move to Innsbruck | E09-REQ-01, E09-REQ-02, E09-REQ-03, E09-REQ-04, E09-REQ-05, E09-REQ-06, E09-REQ-07, E09-REQ-08, E09-REQ-14, E09-REQ-15, E09-REQ-16, E09-REQ-17, E09-REQ-18, E09-REQ-20, E09-REQ-21 | INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8 |
| **2** Ski routes | Switch on the ski routes over either map and follow one that Q knows | E09-REQ-02, E09-REQ-03, E09-REQ-04, E09-REQ-08, E09-REQ-09, E09-REQ-12, E09-REQ-13, E09-REQ-14, E09-REQ-15, E09-REQ-16, E09-REQ-17, E09-REQ-19, E09-REQ-20, E09-REQ-21 | INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8 |

## Done when

- With the winter map and the ski routes on, the map moves on Q's phone without a pause over 100 ms.
- In flight mode, a downloaded area still shows a complete map, and missing ski routes are named.
- No request goes to swisstopo for ski routes that are off.
- Q has tried the epic on Android and in the browser, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: colours for the steepness of the slopes, and a judgement of the avalanche danger. The crosshair gives the slope at a place (E08).
- Non-goal: the snow and avalanche bulletin, wildlife zones, snowshoe routes and the summer map. They come from the same server and can be added later.
- Non-goal: swisstopo's pictures in offline downloads.
- Touch point: the port gets two more sources of tiles (AD-3), and the content security policy one more server (AD-4); owner: epic-map-and-height.
- Touch point: the limits of browsed tiles count a third and a fourth kind; owner: epic-offline-maps.
- Touch point: the location button and notices share the column and the space with the new button; owner: epic-my-location.

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/16-winter-map.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md

## Notes

- Decision: 2027-01-01 — Q approved the plan with its picture ("1a,2b,3a,4a"). Nobody asks swisstopo about offline use. Downloads stay with OpenTopoMap for good.
- Decision: 2027-01-01 — SRC-1 and NETW-1 allow the server `wmts.geo.admin.ch`, SRC-2 and VIEW-13 name swisstopo and the SAC, NETW-4, REG-2, REG-7 and CFG-1 get its limits and storage, VIEW-6 and EARTH-4 allow a second map at a finer tile zoom, VIEW-10 and VIEW-11 get the button, OVL-5 gets the order of the layers, and PRIVACY-2 says that swisstopo sees which pictures are requested. AD-4 gets the fourth server. AD-12 gets the order, from the bottom: map, slopes, sun and shade, ski routes, my places, position dot. OVL-5 and AD-12 follow with the second story, which brings the layers; AD-14 has the order of the maps.
- Decision: 2027-01-01 — The order is the winter map first, because the new server and the coverage carry the risk. The layers reuse both.
- Decision: 2027-01-01 — The limits, after the [terms](https://www.geo.admin.ch/de/allgemeine-nutzungsbedingungen-bgdi) were read in full: they allow 1200 requests a minute. So each gate starts at most 900 in any 60 s and has 20 in progress. In the phones, the renewal of old tiles adds at most 5 a second. This replaces the numbers in the assumption below. When the limit holds a picture back for 2 s, the phones say so, as the website does (STATE-2). This decision and the next two were made while the story was built, and Q hears of them before the merge.
- Decision: 2027-01-01 — A tile of the winter map counts as fresh for 7 days in the phones, and an older one is shown at once and renewed afterwards (NETW-5). The server allows an hour only, and its answers are often older than that when they arrive. The map itself is renewed about once a year. In the mountains, a check before each picture would cost the time that the plan is about.
- Decision: 2027-01-01 — Where the map ends was measured on the server: a rectangle up to tile zoom 13 that gets smaller in three steps, whole map sheets from 14 to 16 together with the corners of the country that lie beyond them, and the border itself from 17 on. AD-14 says how the app knows it. When swisstopo adds a sheet, the app shows Fog there until its outline is measured again.
- Decision: 2027-01-01 — Q tried version 0.17.0 and accepted the first story ("works"). Before that, Q had heard of the 7 days, the 900 requests and the measured edge, and objected to none.
- Decision: 2027-01-01 — Q dropped the coloured slopes while the second story was built: "In fact, do not specially color the slopep steepness. it's nlt needed in this app." So E09-REQ-10 and E09-REQ-11 are gone, and with them the second layer, its legend, and the questions of its order and its opacity. The other notes that speak of slopes or of both layers are older than that. The order of the map, which AD-14 holds, is now, from the bottom: map, sun and shade, ski routes, my places, position dot.
- Decision: 2027-01-01 — Where the ski routes are known was measured on the server: in every field of 8.75 by 6 km of the Swiss grid that touches Switzerland or Liechtenstein or has a route. swisstopo gives no list of it. Elsewhere the map is hatched, because where the routes are missing, the map looks as if there were none. The winter map and the ski routes share the limits of their server, 900 requests in 60 s, and have storage of their own, where a tile is fresh for 7 days. This decision was made while the story was built, and Q hears of it before the merge.
- Decision: 2027-01-02 — The phone apps name `sunshine@pestalozzi.dev` in every request (NETW-2), on Q's word, after Q was asked about a contact. [swisstopo's rules of fair use](https://docs.geo.admin.ch/get-started/overview.html) ask every application for one. All servers get the same User-Agent. The website names itself by its address, as before.
- Assumption: Free to use. swisstopo's data is free with its source named ([terms](https://www.swisstopo.admin.ch/en/conditions-geodata)). For the ski routes, opendata.swiss asks for permission only for commercial use ([entry](https://opendata.swiss/en/dataset/skirouten1)). Sunshine is not commercial. Both are to be read again in full before the first story.
- Assumption: No downloads through this server. The [terms of the federal geodata](https://www.geo.admin.ch/en/general-terms-of-use-fsdi) (read on 31 December 2026) send "use in offline systems" to the download service. That service has the winter map only as large files per map sheet and no slope classes, so it doesn't fit a phone.
- Assumption: Keeping pictures that the user has looked at is allowed. [swisstopo's guide to this server](https://docs.geo.admin.ch/visualize-data/wmts.html) tells applications that keep tiles how to notice outdated ones. Should swisstopo ever object, the apps drop these pictures when they are no longer fresh, and offline they show OpenTopoMap.
- Assumption: The limits. For phones 20 requests in progress, as for OpenTopoMap. For a browser tab 600 in any 10 s and 10 000 in any 60 min, because the winter map and both layers need about 150 pictures for a laptop's window. The terms call a web app with 20 000 users a day fair use. Their table of numbers could not be read, so it has to be checked before the first story.
- Assumption: Checked on 31 December 2026: all three layers answer without a key, allow any website (CORS), come in the map's projection, and carry an ETag. The winter map goes to tile zoom 19, the two layers to 17. The winter map is JPEG, so both shells need a check for whole JPEG files.
- Risk: Where the map ends. At tile zoom 13, Chamonix, Livigno and Aosta have a map and Innsbruck is a white picture, although zoom 10 covers all of them. The server answers white or empty pictures there, not an error. An empty slope picture looks the same as harmless ground. The first story therefore finds out the outline of each layer and packs it into the app.
- Risk: On a phone on its side and with large text, the column has no room for a third button. The story draws that case first and shows it to Q.
