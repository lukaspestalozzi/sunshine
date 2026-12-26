---
id: 1
type: story
title: "The map moves without pauses on all three platforms"
parent: epic-map-and-height
covers: [E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-26, E01-REQ-30, E01-REQ-31, E01-REQ-32, E01-REQ-34, E01-REQ-35, E01-REQ-36]
okrs: [OKR-4]
invariants: [INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - spec/cases/README.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: []
refined: false
hitl: true
risk: high
---

# The map moves without pauses on all three platforms

## Description

Sunshine opens with a map of the Alps that the user can move. A crosshair marks one point, and its coordinates stand in the pill at the top. Heights and sun come later.

**Why it comes first.** Two questions decide whether the chosen stack holds. Does the map move without pauses in the web view of Q's phone? In the trial, one pause took 142 ms. And does the iPhone's web view run the app the way the architecture plans it? Nobody has tried that yet.

**What Q does.**

1. Allow the branch to publish the website, once, in the repository's settings.
2. Uninstall the old Android app, then install the new one from the link.
3. Open the app, tap the pause number once, then move the map for a minute, beginning with a pinch and a double tap. Read the longest pause. Do the same in Chrome on the phone.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E01-REQ-01 — Map:** The app shall show the OpenTopoMap map over the whole window, north up, between map zoom 5 and 17. (VIEW-6, EARTH-2, EARTH-4)
- **E01-REQ-02 — Gestures:** WHEN the user drags, pinches, taps or double-taps the map, the app shall move the map as VIEW-6 describes. (VIEW-6, LOOK-4)
- **E01-REQ-03 — Mouse and keyboard:** WHEN the user turns the wheel, double-clicks, or presses an arrow key, `+` or `-` on the focused map, the website shall move the map as SITE-4 describes. (SITE-4)
- **E01-REQ-04 — Crosshair:** The app shall keep the crosshair at the place that the design gives for the window's shape. (VIEW-7, VIEW-11, DESIGN.md Layout)
- **E01-REQ-05 — Coordinates:** WHILE the map moves, the app shall show the crosshair's position in the format `Decimal` in every frame. (VIEW-8, VIEW-10, EARTH-5)
- **E01-REQ-06 — Sources named:** The app shall always show the line `© OpenStreetMap, OpenTopoMap, Mapterhorn` on the map. (VIEW-13)
- **E01-REQ-07 — Missing map tile:** IF a map tile is not available, THEN the app shall fill its place with the colour Fog. (VIEW-6)
- **E01-REQ-08 — Turning and resizing:** WHEN the window changes its size or shape, the app shall keep the selected location and the zoom. (VIEW-4)
- **E01-REQ-09 — Zoom without a gesture:** The app shall offer the actions `Zoom in` and `Zoom out` to assistive technology. (LOOK-5)
- **E01-REQ-10 — No pauses:** WHILE the user moves the map, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7, architecture AD-8)
- **E01-REQ-11 — Longest pause shown:** The app shall show the longest time between two frames since the last tap on that number, or since the launch, without the time in the background. (AD-8)
- **E01-REQ-12 — Within the limits:** The app shall keep its requests for map and elevation tiles within the limits of NETW-3 and NETW-4. (INV-4, AD-4)
- **E01-REQ-13 — Says who it is:** The phone apps shall send the User-Agent of NETW-2 with every request. (NETW-2)
- **E01-REQ-14 (OKR-4) — Links for Q:** WHEN a version has passed its tests, the build shall offer the website and the Android app under one link each. (architecture, Structural seed and operations)
- **E01-REQ-15 — iPhone pictures:** WHEN a version has passed its tests, the build shall offer pictures of the iPhone app from the simulator.
- **E01-REQ-26 — Patient with the servers:** IF a request fails or a server asks for a pause, THEN the app shall wait as NETW-8 and NETW-9 say before the next request. (NETW-6, NETW-8, NETW-9)
- **E01-REQ-30 — Devices and names:** The app shall run on the devices and browsers, and under the names, that ANDROID-1, APPLE-1 and SITE-1 give. (ANDROID-1, APPLE-1, SITE-1)
- **E01-REQ-31 — Not listed:** The website shall ask search engines on every page not to list it. (SITE-1)
- **E01-REQ-32 — Text size:** WHEN the user has set a larger text size, the app shall show every text at that size without cutting it off. (LOOK-5, SITE-6, ANDROID-3, APPLE-3)
- **E01-REQ-34 — Look:** The app shall show every text and control as DESIGN.md gives it, inside the safe area. (LOOK-1, LOOK-2, LOOK-5, VIEW-10)
- **E01-REQ-35 — Only these servers:** The app shall send requests only to the servers of SRC-1, over HTTPS, and to the website's own address. (NETW-1, NETW-2, SITE-1, AD-4)
- **E01-REQ-36 — Web view too old:** IF the phone's web view is too old to run Sunshine, THEN the Android app shall say so in place of the map. (architecture, Explicitly deferred decisions)

## Invariants & Boundaries

- Binding invariants: INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the old website keeps its address `/sunshine/`. The new one stands under `/sunshine/next/`.
- Not in this story: heights and elevation tiles, the card behind the line of sources, the offline notice, kept tiles, the last view. The app starts at the Alps overview (VIEW-9).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator. "Our server" is a tile server that the tests start themselves.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E01-REQ-01 | Launch at 390 × 844, 844 × 390 and 1280 × 800 | The map fills the window at zoom 10. The point 46.8182° N, 8.2275° E is under the crosshair. | Engines, phones |
| E01-REQ-01 | Zoom out and in as far as possible, then pan to the north end | Zoom stops at 5 and 17, the latitude at 85.0511° | Engines |
| E01-REQ-01 | Map zooms 9.4, 9.5 and 17 | Tiles of zoom 10, 11 and 17 (EARTH-4). Case `ref-57` passes. | Engines, phones |
| E01-REQ-02 | Drag, pinch, tap, double tap | The map follows the finger. A tap brings the point under the crosshair. A double tap zooms in by one level about the point. | Engines, phones |
| E01-REQ-02 | Turn or tilt with two fingers | North stays up, the map stays flat | Engines, phones |
| E01-REQ-02 | Any gesture ends; the same with reduced motion on | The map rests within 300 ms; with reduced motion at once | Engines |
| E01-REQ-03 | Wheel, double click, arrow keys, `+`, `-` | As SITE-4 | Engines |
| E01-REQ-04 | The three sizes above, and 820 × 1180 and 390 × 420 | 41 %, 112 pt, 40 %, 41 % and 112 pt from the top, in the middle from side to side | Engines |
| E01-REQ-05 | Launch, then a drag of 200 pt at zoom 12 | `46.8182° N, 8.2275° E`, with the comma; then the crosshair's position in every frame | Engines |
| E01-REQ-06 | Any state of the map | The line is there and nothing covers it | Engines |
| E01-REQ-07 | Our server answers 404 or 500 for one tile | Fog in its place, the other tiles stay | Engines |
| E01-REQ-08 | Turn the phone, resize the window | Same position under the crosshair, same zoom | Engines, phones |
| E01-REQ-09 | Read the map with accessibility tools | Both actions are there and work | Engines, phones |
| E01-REQ-10 | Close and reopen, tap the number once, then one minute that begins with a pinch and a double tap | Longest pause at most 100 ms, in the app and in Chrome | Q's phone |
| E01-REQ-10, INV-3 | A drag while our server leaves every request hanging | The map follows; longest pause at most 100 ms | Engines |
| E01-REQ-11 | An artificial pause of 300 ms; a tap; a minute in the background | About 300 ms; back to 0; unchanged | Engines, phones |
| E01-REQ-11, INV-6 | The number as a control | At least 48 × 48 pt, with a name, reachable with Tab, focus visible; its tap doesn't move the map | Engines |
| E01-REQ-12 | Quick panning for 30 s; then an hour on a simulated clock | At most 20 requests at once; on the website also at most 150 in any 10 s and 3000 in any 60 min; a tile that left the view while waiting is never requested | Browser, both phone apps |
| E01-REQ-13, E01-REQ-35 | All requests that leave the app | Only to our server in place of OpenTopoMap and to the website's own address; User-Agent of NETW-2 from the phone apps; `Referer` from the website, no header of our own | Engines, phones |
| E01-REQ-14 | A push that passes; a push with a failing test | The website stands under `/sunshine/next/`, the old one is unchanged, and the Android app installs over the version before; after the failing push both links still give the version before | The links are opened before Q gets them |
| E01-REQ-15 | A push that passes | Pictures of the iPhone app, upright and on its side | Looked at before Q gets them |
| E01-REQ-26 | Our server answers 500, then 503 with `Retry-After: 5` | The first repeat comes after at least 1 s, the next waits are longer, and nothing is sent during the 5 s | Browser, both phone apps |
| E01-REQ-30 | Android 10 with an up-to-date web view, the newest Android, iPhone and iPad with iOS 26, the engines | The app starts and shows the map. It is called `Sunshine`, on Android with the id `com.sunshine.app`. | Simulated devices, engines. The report names each web view's version. |
| E01-REQ-31 | Every page of the website | It carries `noindex, nofollow` | Built files |
| E01-REQ-32 | 200 % text in the browser, the largest text size on both phones | Coordinates and sources can be read in full | Engines, phones |
| E01-REQ-34 | The map screen next to DESIGN.md and its pictures | Font, sizes, colours and distances as in DESIGN.md; nothing under the status bar or the camera | Measured in the engines; pictures from both phones |
| E01-REQ-36 | A simulated Android phone with web view 83 | The text about the web view, no empty screen | Simulated phone |
| Architecture, AD-4 and AD-5 | One of our own workers in the iPhone app asks for a tile | The worker gets it through the shell and answers | iPhone simulator |

Verify: on Q's phone, open the app and then the website in Chrome. In each, tap the number once and move the map for a minute, beginning with a pinch and a double tap. The longest pause is at most 100 ms in both.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-map-and-height/epic-map-and-height.md, section Requirements
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/1-days.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-5, AD-8)

## Notes

- Decision: 2026-12-26 — One check beyond the criteria, because the risk is high: if the iPhone's web view can't get its tiles or run its workers as planned, the story stops there and Q hears of it before anything else is built.
- Decision: 2026-12-26 — The coordinates are written with a comma (EARTH-5). The pictures leave it out.
- Assumption: The website's own limit of 150 requests in 10 s can slow the map on a wide window. The notice for that comes with story 3.
