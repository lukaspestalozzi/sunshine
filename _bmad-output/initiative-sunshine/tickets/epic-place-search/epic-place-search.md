---
type: epic
title: "Place search"
parent: initiative-sunshine
covers: [CAP-5]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: []
refined: true
risk: medium
---

# Place search

## Description

So far a user drags the map to a place. The fifth epic lets them type its name instead: a village, a peak, a hut or a lake, or its coordinates. A tap on the result shows the place with its sun and shade. Sunshine remembers what was found, so that known places can be found without a connection.

## Outcome

A user types a few letters, taps a place, and sees at once until when the sun shines there.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | Q searches for a peak or hut of a tour and sees its sun and shade without moving the map | 1, 2 |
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

The rule in brackets holds the details and binds with them. "The app" means all three platforms, "online" and "offline" what STATE-2 says.

**The page**

- **E05-REQ-01 (OKR-4) — Open:** WHEN the user taps the search pill, the app shall open `Search` with an empty field that has the focus, and with the phone's keyboard. (FIND-1, VIEW-2, VIEW-10, LOOK-5)
- **E05-REQ-02 — Over the map:** On a narrow window, `Search` shall fill the window. On a wide one it shall grow out of the pill over the map, which stays usable. (VIEW-1, DESIGN.md Pages)
- **E05-REQ-03 — Leave:** WHEN the user leaves `Search` without a choice, the app shall show the map as it was. (VIEW-2, VIEW-3, SITE-3, SITE-4)
- **E05-REQ-04 — Clear:** WHILE the field holds text, the app shall offer a button `Clear` that empties it. (FIND-1, LOOK-5)
- **E05-REQ-05 — Text kept:** WHEN the user turns the phone or changes the size of the window, the app shall keep the typed text and its list. (VIEW-4)
- **E05-REQ-06 — Return:** WHEN the user returns after the system has ended the app on this page, the app shall open `Search` with an empty field that has the focus. (VIEW-4)

**Typing**

- **E05-REQ-07 — Saved places at once:** WHEN the user types a name, the app shall show the matching saved places at once, the nearest first. (FIND-2, FIND-4, FIND-5)
- **E05-REQ-08 — Asks after a pause:** WHEN a text of 3 or more characters has stood for a moment while online, the app shall get Photon's answer to it. (FIND-2, NETW-7)
- **E05-REQ-09 — Newest text:** WHEN the text changes, the app shall drop the work and the request for the text before. (FIND-2, NETW-4)
- **E05-REQ-10 — Internet comes or goes:** WHEN the device goes online or offline, the app shall handle the current text again. (FIND-2, NETW-8)
- **E05-REQ-11 — Says what it does:** WHILE a request runs, the device is offline or the last request has failed, the app shall say so above the list. (FIND-3, STATE-1)
- **E05-REQ-12 — Nothing found:** IF nothing matches, THEN the app shall say `No places found`. (FIND-3)

**The list**

- **E05-REQ-13 — Entries:** The app shall show for each place its name, what it is, where it lies, and its distance from the map centre. (FIND-4, EARTH-6)
- **E05-REQ-14 — Names as on the map:** The app shall show the names of Photon's results in the language of the place, on all three platforms. (NETW-7)
- **E05-REQ-15 — Which places:** The app shall show at most 10 places, each once, and none without a name or off the map. (FIND-4)
- **E05-REQ-16 — Photon's order:** WHEN Photon's answer arrives, the app shall show its places in its order, in place of the saved ones. (FIND-4)
- **E05-REQ-17 — Source:** WHILE the list has entries for a typed text, the app shall show the source of the search under them. (FIND-1, SRC-2)
- **E05-REQ-18 — Sources in About:** The app shall name the source of the search on the page `Sources and licences`. (CFG-3, SRC-2)

**Coordinates**

- **E05-REQ-19 — Coordinates:** WHEN the user types coordinates in one of the formats of FIND-6, the app shall show one entry for them without a request. (FIND-6, EARTH-5)
- **E05-REQ-20 — No coordinates:** IF typed numbers lie outside the bounds of FIND-6, THEN the app shall search for them as a name. (FIND-6)

**Choosing**

- **E05-REQ-21 (OKR-1) — Go there:** WHEN the user chooses an entry, the app shall close `Search` and show the place under the crosshair at once. (FIND-7, VIEW-7)
- **E05-REQ-22 (OKR-1) — Zoom:** WHEN the user chooses an entry, the app shall zoom so that sun and shade can be seen there. (FIND-7, OVL-2)
- **E05-REQ-23 — Time stays:** WHEN the user chooses an entry, the app shall leave the time and the overlay's switch as they were. (FIND-7)

**Remembered**

- **E05-REQ-24 — Places kept:** The app shall save the places and the text of every answer. (FIND-5)
- **E05-REQ-25 — Reuse:** IF a saved answer to the same text and area is younger than `Reuse searches for`, THEN the app shall show it without a request. (FIND-5, CFG-1)
- **E05-REQ-26 — Limits:** The app shall keep at most 20 000 places and 20 000 answers, the newest ones. (FIND-5)
- **E05-REQ-27 — Recent:** WHILE the field is empty, the app shall show the 5 most recent entries under `Recent`. (FIND-8)
- **E05-REQ-28 — Record:** WHEN `Search` closes, the app shall record the chosen place, or else the text in the field, as the most recent entry. (FIND-8)
- **E05-REQ-29 — Choose a recent one:** WHEN the user chooses a recent place, the app shall go there. WHEN it is a text, the app shall search for it. (FIND-8, FIND-7)
- **E05-REQ-30 — After a restart:** The app shall find saved places, answers and recent entries after a restart and an update. (KEEP-1, FIND-8, STATE-4)
- **E05-REQ-31 — Not in a backup:** The phone apps shall keep saved places, answers and recent entries out of the phone's backup and of a transfer to a new phone. (PRIVACY-3, AD-10)
- **E05-REQ-32 — Setting:** The app shall offer `Reuse searches for` in the settings and find it after a restart as the user left it. (CFG-1, STATE-4)
- **E05-REQ-33 — Clear saved places:** WHEN the user taps `Clear saved places`, the app shall remove saved places, answers and recent entries, and say whether that worked. (CFG-2)

**Server and privacy**

- **E05-REQ-34 — What is sent:** The app shall send Photon nothing but the text, the map centre rounded to 0.1°, the number of results and the choice of language. (NETW-7, PRIVACY-2)
- **E05-REQ-35 — Limits of the server:** The app shall send Photon one request at a time, and on the website at most those of NETW-4. (NETW-4, NETW-6, NETW-9)
- **E05-REQ-36 — No repeats:** IF a search request has failed, THEN the app shall ask again only when the text changes or the network returns. (NETW-8, FIND-2)

**Look and speed**

- **E05-REQ-37 — Look:** The app shall show the pill, the page and the entries as DESIGN.md gives them, clear of the keyboard and of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5, VIEW-10, VIEW-11)
- **E05-REQ-38 — Sources of the map:** WHILE `Search` is open on a wide window, the app shall show the map's line of sources under it. (VIEW-13)
- **E05-REQ-39 — Fast with many places:** WHILE 20 000 places are saved, the app shall show the matches for each typed letter within 100 ms. (BUDGET-3, FIND-5)
- **E05-REQ-40 — Up to the edge:** The map shall reach every edge of the window on every screen. (VIEW-6)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** A search finds the place | Tap the pill, type `lau` or coordinates in the Swiss grid, tap a result, and read its sun and shade | E05-REQ-01 to E05-REQ-06, E05-REQ-08 to E05-REQ-23, E05-REQ-34 to E05-REQ-38, E05-REQ-40 | INV-1 to INV-8 |
| **2** Searches are remembered | Open the search again and find the last places under `Recent`; switch to flight mode and find a place from before | E05-REQ-05, E05-REQ-07, E05-REQ-10 to E05-REQ-12, E05-REQ-24 to E05-REQ-33, E05-REQ-37, E05-REQ-39 | INV-1, INV-3, INV-4, INV-6, INV-7, INV-8 |

## Done when

- The last 5 approved cases, `ref-74`, `ref-75`, `ref-78`, `ref-79` and `ref-80`, pass in Chromium, WebKit and Firefox and in the web views of both phone apps. With them, all 96 cases have code.
- A search for `Oeschinensee` shows the lake under the crosshair (the plan's check for CAP-5).
- On Q's phone, a peak, a hut, a village and a pair of coordinates of a ski tour are found, each with a few letters and one tap, and sun and shade show there.
- On Q's phone in flight mode, a place that was found before is found again.
- Q has tried the whole epic on Android and in the browser, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: a pin or a name on the map for the chosen place. The crosshair marks it, and the spec has no pin.
- Non-goal: a search along a route, favourites, and names for own places. The spec doesn't have them.
- Non-goal: the user's own position as a start for the search (E06). Distances run from the map centre (FIND-1).
- Touch point: the page `Settings` gets the section `Storage` on the website, too, with the two entries of the search; owner: epic-settings-and-debug.
- Touch point: the gates in the page, in Kotlin and in Swift get Photon as their third server; owner: epic-map-and-height.
- Touch point: the port gets a second box beside the one for settings, for places and searches (AD-10).

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 2.1, 3.1, 3.2, 3.7, 3.9 to 3.11, 5 and 6
- cases — spec/cases/README.md, sections 3.13, 3.15 and 3.16
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/12-search.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-4, AD-8, AD-10, AD-11)

## Notes

- Decision: 2026-12-28 — After trying the fourth epic, Q chose to go on (OKR-4). The epic map puts this epic next.
- Decision: 2026-12-28 — No separate product or architecture document for this epic. Spec section 3.7 has the behaviour, and AD-3, AD-4 and AD-10 have the frame.
- Decision: 2026-12-28 — Where saved places live: in the phone apps in a database of its own, apart from the settings and the tiles, which no backup includes. On the website in the browser's database (IndexedDB) under a name that starts with `sunshine2:`. The browser's simple storage holds about 5 MB for both websites together, and 20 000 places with 20 000 answers can need more.
- Decision: 2026-12-28 — Two stories. The first finds places, the second remembers them. They are built together and tried as one version, 0.12.0, as Q chose for the last two epics.
- Decision: 2026-12-28 — Q approved the plan with its picture ("All a) go ahead"): the three choices below, and both stories as one version, 0.12.0. Spec draft 0.22 holds the rules, DESIGN.md the look.
- Decision: 2026-12-28 — The language of the names: the one of the place (`lang=default`, NETW-7), as on the map. Without it, Photon takes the language that the request carries by itself ([its documentation](https://github.com/komoot/photon/blob/master/docs/api-v1.md), read on 28 December 2026). A browser and an iPhone send theirs and Android sends none, so `Genf` would stand on one and `Genève` on the other. That would break INV-7.
- Decision: 2026-12-28 — The zoom at a large place: never further out than zoom 12 (FIND-7). For a village, Photon gives the extent of the municipality: with it, `Lauterbrunnen` would land at zoom 10.5 on Q's phone and `Davos` at 9.9 (calculated from Photon's answers of 28 December 2026), and sun and shade show from zoom 11 on.
- Decision: 2026-12-28 — The second line of an entry leaves the county out (FIND-4). With it, `Lauterbrunnen` would read `village · Verwaltungskreis Interlaken-Oberhasli, Bern/Berne, CH`.
- Decision: 2026-12-29 — Q tried version 0.12.0 and accepted both stories, and with them this epic ("0.12.0 worked, yes.").
- Assumption: The picture `12-search.png` shows what no approved picture did: `Recent`, coordinates, the notice line, and the search on a wide window with the map's line of sources under it. In picture 5 the search covered that line, which VIEW-13 always wants to show. Q approved it with the plan, and DESIGN.md has the rules.
- Assumption: On a wide window the arrow at the left closes the search, as on a phone, and the cross only clears the field. In picture 5 one cross stood for both, and VIEW-2 wants a close button there.
- Assumption: Two entries with the same name within 500 m are one (FIND-4 allows 200 to 500 m). At Lauterbrunnen, the signpost and the station 496 m from the village would else stand in the list with the same name.
- Assumption: Photon is asked 400 ms after the last letter (FIND-2 allows 250 ms to 1 s). The keyboard's search key asks at once and puts the phone's keyboard away.
- Assumption: On a wide window, `Search` and the settings are open one at a time. A tap on the map beside the search centres the map and leaves the search open.
- Risk: Photon gives no guarantee. On 28 December 2026 one of eight requests got the answer 503, and the cloud server couldn't reach it directly. The app then says so and shows saved places. Tests use recorded answers, so the first search with the real server in the app is Q's.
- Risk: The keyboard. Web views from version 139 on tell the page how much of the window the keyboard covers ([Android's documentation](https://developer.android.com/develop/ui/views/layout/webapps/understand-window-insets)); older ones don't, so the shell tells it. On the iPhone the keyboard opens after a tap only. After the system has ended the app, the field has the focus there, and the keyboard comes with the next tap.
