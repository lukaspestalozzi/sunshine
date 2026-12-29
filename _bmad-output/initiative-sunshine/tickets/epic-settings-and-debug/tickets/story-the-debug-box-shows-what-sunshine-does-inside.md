---
id: 2
type: story
title: "The debug box shows what Sunshine does inside"
parent: epic-settings-and-debug
covers: [E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-15, E02-REQ-16, E02-REQ-19, E02-REQ-20, E02-REQ-21, E02-REQ-22, E02-REQ-23, E02-REQ-24, E02-REQ-25, E02-REQ-26, E02-REQ-27, E02-REQ-29]
okrs: [OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [1]
refined: true
hitl: false
risk: medium
---

# The debug box shows what Sunshine does inside

## Description

The settings get the section `Debug` with the switches `Timings` and `Tiles`. While one of them is on, a small box on the map shows the longest pause between two frames, and where the tiles for the height came from.

In the phone apps, the settings also get the section `Storage`. There the user sets how much of the map and of the heights the phone keeps, and removes what it has kept.

**Why it comes now.** The next epics compute the horizon and the shade. The box gets their lines and shows from the first day how fast they are and what they load. The kept tiles go with it, because the box shows whether clearing them worked.

**What Q does.** Switch on both, move the map and watch the numbers. In flight mode, start the app again and see the heights come from storage. Clear the kept tiles, start again and see them come from the network.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E02-REQ-07 — Entries:** The page `Settings` shall show each entry of CFG-1 whose feature exists, in the order of CFG-1 and with its current value. (CFG-1)
- **E02-REQ-08 — Choice:** WHEN the user taps an entry with several values, the app shall offer them in a dialog whose `Cancel` changes nothing. (CFG-1)
- **E02-REQ-09 — At once:** WHEN the user changes a setting, the app shall apply it without a restart. (CFG-1)
- **E02-REQ-15 — Settings persist:** The app shall keep the settings and the debug switches across restarts and updates, and shall apply them before the first frame of the map. (STATE-4, KEEP-1, PRIVACY-3, AD-10)
- **E02-REQ-16 — Bad storage:** IF a stored value is missing or invalid, or the storage can't be read, THEN the app shall start with the default for each value concerned. (STATE-4)
- **E02-REQ-19 — Limit:** WHEN the user changes `Browsed tiles limit`, the phone apps shall keep at most that much for the map and as much again for the heights, and shall remove the least recently used tiles beyond it at once. (CFG-1, REG-7)
- **E02-REQ-29 — Limit at the start:** WHEN a phone app starts, it shall know the chosen limit before it keeps a tile. (REG-7, AD-10)
- **E02-REQ-20 — Clear:** WHEN the user taps `Clear browsed tiles`, the phone apps shall remove every kept tile without asking and show `Browsed tiles cleared`. (REG-7, LOOK-5)
- **E02-REQ-21 — Clearing failed:** IF the kept tiles can't be removed, THEN the phone apps shall show `Browsed tiles could not be cleared`. (REG-7, LOOK-5)
- **E02-REQ-22 (OKR-4) — Debug box:** WHILE `Timings` or `Tiles` is on, the app shall show the debug box with the lines of that switch on the map, without covering the crosshair. (CFG-4, VIEW-10, VIEW-11)
- **E02-REQ-23 — Timings:** WHILE `Timings` is on, the debug box shall show the longest time between two frames since the last tap on that line, or since the launch, without the time in the background. (AD-8, replaces E01-REQ-11)
- **E02-REQ-24 — Tiles:** WHILE `Tiles` is on, the debug box shall show how many elevation tiles were read for the height from the network, from storage and from memory, how many were unavailable, and the memory they use, since the launch. (CFG-4)
- **E02-REQ-25 — Browser's own cache:** The website shall count elevation tiles from the network and from the browser's cache together as `network or cache`. (PRIN-2)
- **E02-REQ-26 — Still no pauses:** WHILE the user moves the map with the debug box on, the app shall leave at most 100 ms between two frames. (E01-REQ-10)
- **E02-REQ-27 — Look:** The app shall show every page, every dialog and the debug box as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (LOOK-1, LOOK-2, LOOK-5, SITE-6, ANDROID-3, APPLE-3)

The entries of this story are `Browsed tiles limit` and `Clear browsed tiles` (phone apps) under `Storage`, and `Timings` and `Tiles` under `Debug`. Both sections stand between `Map` and `About`.

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the tiles that a phone has kept since the first epic stay after the update to this version; a damaged file or a full phone never stops the app.
- Not in this story: the lines of the horizon and the sun periods (E03), those of the overlay and the day, `Day state` and `Agreement check` (E04), `Reuse searches for` and `Clear saved places` (E05), `Offline maps` and `Not available while a region is downloading` (E07).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E02-REQ-07 | The page `Settings` on the website and in the apps | Sections in the order `Display`, `Map`, `Storage` (apps), `Debug`, `About`; the limit reads `512 MiB each for map and elevation`, both switches are off | Engines, phones |
| E02-REQ-08, E02-REQ-09 | The dialog of the limit; `Cancel`; a value | 128, 256, 512, 1024 and 2048 MiB; `Cancel` changes nothing; a value stands in the row at once | Engines with a shell of the tests, phones |
| E02-REQ-15 | Limit and switches changed, then a restart; an update from 0.6.1 with its settings | All values are there and the box stands in the first view; the settings of 0.6.1 are kept | Engines, phones |
| E02-REQ-16 | Each new value missing, unknown or of the wrong type | Its default alone; the others are kept | Calculation tests, engines |
| E02-REQ-19 | More kept than a lower limit allows, with a known order of use | At once at most the limit for each server; the least recently used ones are gone and the others still there; the file on the phone has shrunk | Both shells |
| E02-REQ-19 | A higher limit | Nothing is removed, and more is kept from then on | Both shells |
| E02-REQ-29 | A limit chosen, the app ended; at the next start a tile arrives before the page has said anything | The chosen limit holds for it | Both shells |
| E02-REQ-20 | Tiles of the map and the heights and a stored 404 are kept; `Clear browsed tiles` | None is there any more and the room on the phone is free; the row says `Browsed tiles cleared`, a screen reader says it too, and the focus stays; the next tile is kept again | Both shells, phones |
| E02-REQ-20 | The storage is damaged; nothing is kept yet | It says `Browsed tiles cleared` and keeps the next tile | Both shells |
| E02-REQ-21 | The files can't be removed | `Browsed tiles could not be cleared`; the tiles that are still there can be used; a second tap tries again | Both shells, engines with a shell of the tests |
| E02-REQ-22, E02-REQ-27 | Each switch alone, both, none; 390 × 844, 844 × 390, 840 × 900 and 1280 × 800; 100 % and 200 % text; with a notice; with the card of the map's sources | The box of DESIGN.md under the line of sources and the notices; no line cut off; the crosshair and its height stay free; lines give way before anything else does; nothing scrolls | Engines; pictures from both phones |
| E02-REQ-23 | A pause made on purpose; a tap on the line; the app in the background and back | The line shows the pause; the tap starts anew; the background doesn't count | Engines |
| E02-REQ-24 | Tiles that come from the network, from storage and from memory, one that fails, one that can't be read, one that isn't published | Each counts once in its line; the memory is what the heights in memory take; a start begins at 0 | Calculation tests; phones after a restart in flight mode |
| E02-REQ-24, NETW-5 | A tile that the server confirms as unchanged; a kept tile after a failed request | `network`; `storage` | Both shells |
| E02-REQ-25 | The box on the website | `network or cache` in place of `network` and `storage` | Engines |
| E02-REQ-26 | The map moved with both switches on, over the borders of tiles | At most 100 ms between two frames | Engines |
| E02-REQ-27, INV-6 | A screen reader and the keyboard | The box's lines are read as name and value; the line of the pause is a button of 48 pt; the row of clearing keeps its name | Engines, phones |
| INV-4 | The limit changed and the tiles cleared while requests are on their way | The limits of the servers hold, and no request is sent for it | Both shells |

Verify: on Q's phone in flight mode, after closing and opening the app, an area seen before counts height tiles from storage. Online, after `Clear browsed tiles` and another restart, it counts them from the network. The longest pause with the box on is at most 100 ms.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-settings-and-debug/epic-settings-and-debug.md, section Requirements
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/9-settings-choice-and-debug.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-4, AD-8, AD-9, AD-10)

## Notes

- Decision: 2026-12-27 — Q approved the epic's plan ("looks good. go ahead") and, after trying story 1, this start ("works, continue"). This file only writes out what the plan says, so it needs no second approval.
- Decision: 2026-12-27 — A tile that the server only confirms as unchanged counts as `network`, because a request was needed. A kept tile that is used after a failed request counts as `storage`. (From the epic.)
- Checked on 27 December 2026: Mapterhorn's answers have no `Timing-Allow-Origin`, so a browser doesn't tell the page whether a tile came from its cache. The epic's assumption holds, and E02-REQ-25 stays.
- Assumption: A tile counts once each time the crosshair comes to need it, and not in every frame. The altitude reads up to four tiles at once.
- Assumption: A tile that isn't published counts in no line, because no tile was read. A tile that arrives but can't be read counts as `unavailable` (TERR-1).
- Assumption: `memory used` is what the decoded heights in memory take, 1 MiB for each tile.
- Assumption: The message about clearing stands in the row until the settings are closed or the row is tapped again.
- Before the first publishing run: every phone three times and every browser and the iPhone twice at the same time. Website and Android are published without waiting for the iPhone (Q, 27 December 2026).
- Code: `TileAnswer` doesn't say where a tile came from. The port has no entry for the limit or for clearing. The limit is a constant in both shells, and both stores swallow every error. The Mono cut of the font isn't in the app yet. 16 elevation tiles stay in memory, so an area counts as storage or network only after a restart.
