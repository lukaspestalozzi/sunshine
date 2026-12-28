---
id: 1
type: story
title: "A search finds the place"
parent: epic-place-search
covers: [E05-REQ-01, E05-REQ-02, E05-REQ-03, E05-REQ-04, E05-REQ-05, E05-REQ-06, E05-REQ-08, E05-REQ-09, E05-REQ-10, E05-REQ-11, E05-REQ-12, E05-REQ-13, E05-REQ-14, E05-REQ-15, E05-REQ-16, E05-REQ-17, E05-REQ-18, E05-REQ-19, E05-REQ-20, E05-REQ-21, E05-REQ-22, E05-REQ-23, E05-REQ-34, E05-REQ-35, E05-REQ-36, E05-REQ-37, E05-REQ-38, E05-REQ-40]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - spec/cases/README.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["2.2"]
refined: true
hitl: false
risk: medium
---

# A search finds the place

## Description

The pill at the top has shown the coordinates until now. With this story it also opens the search. Photon, a free server that searches the data of OpenStreetMap, answers it.

**What the user sees.** A tap on the pill opens an empty field with the keyboard. After three letters and a short pause the places appear, each with what it is, where it lies and how far away. A tap on one shows it under the crosshair. Typed coordinates are understood in all three formats of the settings, without a request.

**What Q does.** Search for a peak, a hut and a village of a ski tour and tap each. Paste coordinates of the Swiss grid. Leave the search without a choice. Switch to flight mode and type a name.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E05-REQ-01 (OKR-4) — Open:** WHEN the user taps the search pill, the app shall open `Search` with an empty field that has the focus, and with the phone's keyboard. (FIND-1, VIEW-2, VIEW-10, LOOK-5)
- **E05-REQ-02 — Over the map:** On a narrow window, `Search` shall fill the window. On a wide one it shall grow out of the pill over the map, which stays usable. (VIEW-1, DESIGN.md Pages)
- **E05-REQ-03 — Leave:** WHEN the user leaves `Search` without a choice, the app shall show the map as it was. (VIEW-2, VIEW-3, SITE-3, SITE-4)
- **E05-REQ-04 — Clear:** WHILE the field holds text, the app shall offer a button `Clear` that empties it. (FIND-1, LOOK-5)
- **E05-REQ-05 — Text kept:** WHEN the user turns the phone or changes the size of the window, the app shall keep the typed text and its list. (VIEW-4)
- **E05-REQ-06 — Return:** WHEN the user returns after the system has ended the app on this page, the app shall open `Search` with an empty field that has the focus. (VIEW-4)
- **E05-REQ-08 — Asks after a pause:** WHEN a text of 3 or more characters has stood for a moment while online, the app shall get Photon's answer to it. (FIND-2, NETW-7)
- **E05-REQ-09 — Newest text:** WHEN the text changes, the app shall drop the work and the request for the text before. (FIND-2, NETW-4)
- **E05-REQ-10 — Internet comes or goes:** WHEN the device goes online or offline, the app shall handle the current text again. (FIND-2, NETW-8)
- **E05-REQ-11 — Says what it does:** WHILE a request runs, the device is offline or the last request has failed, the app shall say so above the list. (FIND-3, STATE-1)
- **E05-REQ-12 — Nothing found:** IF nothing matches, THEN the app shall say `No places found`. (FIND-3)
- **E05-REQ-13 — Entries:** The app shall show for each place its name, what it is, where it lies, and its distance from the map centre. (FIND-4, EARTH-6)
- **E05-REQ-14 — Names as on the map:** The app shall show the names of Photon's results in the language of the place, on all three platforms. (NETW-7)
- **E05-REQ-15 — Which places:** The app shall show at most 10 places, each once, and none without a name or off the map. (FIND-4)
- **E05-REQ-16 — Photon's order:** WHEN Photon's answer arrives, the app shall show its places in its order, in place of the saved ones. (FIND-4)
- **E05-REQ-17 — Source:** WHILE the list has entries for a typed text, the app shall show the source of the search under them. (FIND-1, SRC-2)
- **E05-REQ-18 — Sources in About:** The app shall name the source of the search on the page `Sources and licences`. (CFG-3, SRC-2)
- **E05-REQ-19 — Coordinates:** WHEN the user types coordinates in one of the formats of FIND-6, the app shall show one entry for them without a request. (FIND-6, EARTH-5)
- **E05-REQ-20 — No coordinates:** IF typed numbers lie outside the bounds of FIND-6, THEN the app shall search for them as a name. (FIND-6)
- **E05-REQ-21 (OKR-1) — Go there:** WHEN the user chooses an entry, the app shall close `Search` and show the place under the crosshair at once. (FIND-7, VIEW-7)
- **E05-REQ-22 (OKR-1) — Zoom:** WHEN the user chooses an entry, the app shall zoom so that sun and shade can be seen there. (FIND-7, OVL-2)
- **E05-REQ-23 — Time stays:** WHEN the user chooses an entry, the app shall leave the time and the overlay's switch as they were. (FIND-7)
- **E05-REQ-34 — What is sent:** The app shall send Photon nothing but the text, the map centre rounded to 0.1°, the number of results and the choice of language. (NETW-7, PRIVACY-2)
- **E05-REQ-35 — Limits of the server:** The app shall send Photon one request at a time, and on the website at most those of NETW-4. (NETW-4, NETW-6, NETW-9)
- **E05-REQ-36 — No repeats:** IF a search request has failed, THEN the app shall ask again only when the text changes or the network returns. (NETW-8, FIND-2)
- **E05-REQ-37 — Look:** The app shall show the pill, the page and the entries as DESIGN.md gives them, clear of the keyboard and of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5, VIEW-10, VIEW-11)
- **E05-REQ-38 — Sources of the map:** WHILE `Search` is open on a wide window, the app shall show the map's line of sources under it. (VIEW-13)
- **E05-REQ-40 — Up to the edge:** The map shall reach every edge of the window on every screen. (VIEW-6)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-5 (private position), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the pill shows the coordinates at every movement of the map and never cuts them off. The Settings button in it stays.
- Must not change: the size of the map. The keyboard covers a part of the window, and the map behind it isn't laid out anew.
- Not in this story: saved places, `Recent` and the two settings of the search (story 2).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are simulated Android phones and the iPhone simulator. Photon's answers are recorded or made up.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E05-REQ-01, INV-6 | A tap on the pill, beside its Settings button too; Enter on the pill; a screen reader | `Search` opens, empty, with the focus in the field; the pill is called `Search places` and still reads the coordinates | Engines, both phones |
| E05-REQ-01 | A tap on the pill on a phone | The keyboard is there | Both phones |
| E05-REQ-02, E05-REQ-38 | Windows of 390 × 844, 844 × 390, 840 × 600 and 1280 × 800 pt | A page over the window; on the wide ones a card at the pill that stays clear of the crosshair, with the line of sources under it; the map beside it can be dragged | Engines, pictures |
| E05-REQ-02 | On a wide window the settings are open and the pill is used, and the other way round | The one closes and the other opens; one Back leads to the map | Engines |
| E05-REQ-03 | Left by the arrow, Escape, the browser's Back, the phone's Back | The map as before, the focus on the pill | Engines, both phones |
| E05-REQ-04 | Text, then `Clear` | An empty field that has the focus; no button | Engines |
| E05-REQ-05 | The phone is turned; a window goes from narrow to wide and back | The same text and list; no new request | Engines, both phones |
| E05-REQ-06 | The system ends the app while text stands in the field | `Search` is open, empty, with the focus in the field | Engines, both phones |
| E05-REQ-08, E05-REQ-34 | ` Lauter  BRUNNEN ` typed at 46.5800° N, 7.9640° E | One request after the pause, with `lauter brunnen`, 46.6, 8.0, 10 results and `lang=default`, and with nothing else that the app adds; none for two characters | Engines, both phones |
| E05-REQ-09, E05-REQ-35, INV-4 | Ten letters, one after the other, with slow answers | At most one request at a time; an old answer never shows; on the website at most one start in a second, ten in ten seconds and 120 in an hour | Engines, tests of the gates |
| E05-REQ-35 | An answer 429 with and without `Retry-After`, 503, an answer that takes longer than 10 s, an answer that is no JSON | The pause of NETW-9; `Search unavailable · showing saved places` | Engines, tests of the gates |
| E05-REQ-10, E05-REQ-11, E05-REQ-36 | A failed request, then the network goes and returns, then the text changes | The words of FIND-3 each time; one new request at the return and one for the new text, none in between | Engines, one phone |
| E05-REQ-12 | An answer without places; offline without a match | `No places found` | Engines |
| E05-REQ-13, E05-REQ-15 | Recorded answers for `lau`, `oeschinensee`, `genf` and `wildstrubel`; made-up ones without a name, with a street only, with a house number, with `yes`, at 89° N | Title, second line and distance of FIND-4; the same place once; at most 10 | Calculation tests, engines |
| E05-REQ-13, INV-2 | `ref-80`; distances of 4, 995, 9949, 9950 and 15 500 m | As in the case; `0 m`, `1.0 km`, `9.9 km`, `10 km`, `16 km` | Calculation tests |
| E05-REQ-14 | A browser set to German, a phone set to French | The request asks for the names of the place | Engines, both phones |
| E05-REQ-16 | An answer whose nearest place isn't its first | Photon's order | Engines |
| E05-REQ-17, E05-REQ-18 | A list with entries; `Sources and licences` | The line of SRC-2 with both links, which open outside | Engines, one phone |
| E05-REQ-19, INV-2 | `ref-74`, `ref-75`, `ref-78`, `ref-79`; every format, sign, letter and mark of FIND-6 | One entry with the typed words, `coordinates` and the distance; no request | Calculation tests, engines |
| E05-REQ-20 | 91° N, 181° E, 60 minutes, LV95 outside its area, a single number | Searched as a name | Calculation tests |
| E05-REQ-21, E05-REQ-23 | A place, a street, coordinates chosen while the map still glides, with a time and the switch set | The place is under the crosshair in the next picture, without a flight; the time and the switch as before | Engines, both phones |
| E05-REQ-22 | Zoom 9, 14 and 17 before, on a phone of 411 × 891 pt: a peak, which has no extent, and `Oeschinensee`, which fits at zoom 13; then `Lauterbrunnen` and `Genève`, which don't | 13, 14 and 17 for the first two; 12 for the last two each time; on a window of 1280 × 800 pt `Genève` gets 12.3 | Calculation tests, engines |
| E05-REQ-37, INV-6 | The page at 100 %, 200 % and the largest text, on all sizes, with the keyboard open | As in the picture; every entry can be reached above the keyboard; the keyboard alone does everything on the website | Engines; pictures from both phones |
| E05-REQ-37 | The pill in each format of the coordinates at the largest text | Nothing is cut off | Engines |
| E05-REQ-40 | A window of 411.43 × 914.29 pt with 2.625 pixels per pt | The last column and the last row of pixels belong to the map | Engines, pictures of a phone |

Verify: on Q's phone, `lau` finds Lauterbrunnen, and a tap on it shows the village under the crosshair with sun and shade around it. Coordinates copied from map.geo.admin.ch are found, too.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-place-search/epic-place-search.md, section Requirements
- spec — spec/SPEC.md, sections 2.1, 3.1, 3.2, 3.7, 3.10, 3.11, 5 and 6
- cases — spec/cases/README.md, sections 3.13, 3.15 and 3.16
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/12-search.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-4, AD-8, AD-10, AD-11)

## Notes

- What Photon answers today (28 December 2026): `extent` is west, north, east, south. A peak has none. `state` can hold several languages, such as `Bern/Berne`. The same object can come twice with another `osm_value`, such as a hotel that is also a restaurant.
- The layout follows the size of the window, and a window lower than 480 pt counts as a phone on its side (`layoutOf` in `app/src/ui/layout.ts`). The keyboard must not count as such a change.
- Android's shell keeps what it knows about covered edges to itself (`setOnApplyWindowInsetsListener` in `MainActivity.kt`), so it also tells the page about the keyboard.
- E05-REQ-40: On Q's phone the window is 411.43 pt wide and the map's canvas 411 pt, so the last column of pixels stays light (seen in Q's picture of 0.11.0).
