---
id: 2
type: story
title: "Searches are remembered"
parent: epic-place-search
covers: [E05-REQ-05, E05-REQ-07, E05-REQ-10, E05-REQ-11, E05-REQ-12, E05-REQ-24, E05-REQ-25, E05-REQ-26, E05-REQ-27, E05-REQ-28, E05-REQ-29, E05-REQ-30, E05-REQ-31, E05-REQ-32, E05-REQ-33, E05-REQ-37, E05-REQ-39]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-6, INV-7, INV-8]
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

# Searches are remembered

## Description

Story 1 forgets a place as soon as the search closes. This one keeps what Photon has answered, on the device only.

**What the user sees.** The search opens with the last five places and texts. Known places appear with the first letter, before Photon answers and without a connection. In the settings, the user chooses how long an answer counts as fresh, and clears everything.

**What Q does.** Find three places, close the app, open it and look at `Recent`. Switch to flight mode and search for one of them. Tap `Clear saved places` and look again.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E05-REQ-05 — Text kept:** WHEN the user turns the phone or changes the size of the window, the app shall keep the typed text and its list. (VIEW-4)
- **E05-REQ-07 — Saved places at once:** WHEN the user types a name, the app shall show the matching saved places at once, the nearest first. (FIND-2, FIND-4, FIND-5)
- **E05-REQ-10 — Internet comes or goes:** WHEN the device goes online or offline, the app shall handle the current text again. (FIND-2, NETW-8)
- **E05-REQ-11 — Says what it does:** WHILE a request runs, the device is offline or the last request has failed, the app shall say so above the list. (FIND-3, STATE-1)
- **E05-REQ-12 — Nothing found:** IF nothing matches, THEN the app shall say `No places found`. (FIND-3)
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
- **E05-REQ-37 — Look:** The app shall show the pill, the page and the entries as DESIGN.md gives them, clear of the keyboard and of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5, VIEW-10, VIEW-11)
- **E05-REQ-39 — Fast with many places:** WHILE 20 000 places are saved, the app shall show the matches for each typed letter within 100 ms. (BUDGET-3, FIND-5)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: everything of story 1. A storage that is slow, full or damaged never holds up the typing, and the search then works without it.
- Must not change: what the old website has stored in the same browser.
- Not in this story: the entries of the storage for tiles, which stay as they are.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are simulated Android phones and the iPhone simulator. Photon's answers are recorded or made up.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E05-REQ-07, E05-REQ-24 | `Lauterbrunnen` was found; then `lau`, `brun`, `LAU`, `lauter x`, `zuri` for `Zürich` | There at once for the first and the third, and for `zuri`; not for the others; sorted by distance; Photon's answer then takes their place | Calculation tests, engines |
| E05-REQ-07, E05-REQ-11 | The same offline; one and two characters | Saved places and `Offline · showing saved places` | Engines, both phones |
| E05-REQ-05, E05-REQ-10 | The phone is turned over saved matches; the network goes and returns | The same list; the text is handled again | Engines |
| E05-REQ-24 | The same place in two answers, later with another name | Saved once, as in the last answer | Engines, tests of both stores |
| E05-REQ-25, INV-4 | The same text again at the same place, 2 km and 30 km away, after 29 and after 31 days, and with each value of the setting | No request while it is young enough and the rounded centre is the same; an empty answer counts, too; offline it isn't used | Engines |
| E05-REQ-26 | 20 001 places and 20 001 answers | The oldest of each is gone | Tests of the three stores |
| E05-REQ-27, E05-REQ-28 | A place, a text and coordinates, each with and without a choice; the same place and the same text again in capitals | At most 5, the newest first, each once; never coordinates; an empty list without a heading at the start | Engines |
| E05-REQ-28 | Closed by Back, Escape, the arrow and by the system | A record for each way of closing; none when the system ends the app | Engines, one phone |
| E05-REQ-29 | A recent place; a recent text | The map goes there; the text stands in the field and is searched | Engines, both phones |
| E05-REQ-30 | A restart, an update from 0.11.0, a damaged store, a browser that refuses to store | As before; empty and working; the search works without saving | Engines, both phones |
| E05-REQ-31 | A backup of each phone app, restored into an empty one | The settings are there, no place is | Android phone, tests of the iPhone app |
| E05-REQ-32, E05-REQ-12 | The dialog `Reuse searches for`; a stored value that is wrong | The five values of CFG-1 in the settings under `Storage`, 30 days at first; the default for the wrong value by itself | Engines, one phone |
| E05-REQ-33 | `Clear saved places`, then with a store that fails | `Saved places cleared` and an empty search, after a restart as well; `Saved places could not be cleared. Try again.` | Engines, both phones |
| E05-REQ-37 | The page with `Recent` and the settings at 100 %, 200 % and the largest text | As in the pictures; no text is cut off | Engines; pictures from both phones |
| E05-REQ-39, INV-3 | 20 000 places are saved; ten letters are typed | Each list within 100 ms; at most 100 ms between two frames | Engines, by themselves; a simulated phone |

Verify: on Q's phone, the last places stand under `Recent` after a restart. In flight mode, a place found before is found by a few letters of its name.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-place-search/epic-place-search.md, section Requirements
- spec — spec/SPEC.md, sections 3.7, 3.9, 3.10, 5.3, 5.4 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/12-search.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-4, AD-8, AD-10, AD-11)

## Notes

- Android's backup takes the file of the settings alone (`full-backup-content` and `data-extraction-rules`), so a database of its own is out of it already. On the iPhone the file is marked as excluded, as the tiles are.
- Assumption: The recent entries live beside the saved places, not in the settings, because a backup includes the settings (PRIVACY-3).
- Assumption: All saved names are read into memory when the search opens for the first time, about 2 to 3 MB for 20 000. Matching then needs no storage.
