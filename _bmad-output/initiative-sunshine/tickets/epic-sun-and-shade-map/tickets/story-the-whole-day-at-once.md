---
id: 2
type: story
title: "The whole day at once"
parent: epic-sun-and-shade-map
covers: [E04-REQ-11, E04-REQ-20, E04-REQ-21, E04-REQ-25, E04-REQ-26, E04-REQ-27, E04-REQ-28, E04-REQ-29, E04-REQ-30, E04-REQ-31, E04-REQ-32, E04-REQ-33, E04-REQ-34, E04-REQ-35, E04-REQ-36, E04-REQ-37, E04-REQ-38, E04-REQ-39, E04-REQ-40, E04-REQ-41]
okrs: [OKR-1, OKR-3, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [1]
refined: true
hitl: false
risk: medium
---

# The whole day at once

## Description

Story 1 computes one time after the other. This one computes the whole day ahead, so that the user looks through it like a film: when the sun reaches a slope, and when it leaves it.

**What the user sees.** Shortly after the shade of the selected time stands, the other times are ready too, the nearest ones first. Dragging the sun then moves the shade without waiting. A day that was there before is there again at once. In the settings, the user chooses between coarse and quick, and fine and slow.

**What Q does.** Lay the shade over a ski tour, wait until `Day state` says that the day is ready, and drag the sun from morning to evening. Go to the day before and back. Move the map by half a screen. Try `Detailed` and `Custom`.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E04-REQ-11 — On a step:** WHILE the switch is on, the app shall keep the selected time on a step of the resolution. (INFO-5, INFO-4, OVL-9)
- **E04-REQ-40 — Only at rest:** WHILE the map moves, the app shall request no tile for the overlay. (VIEW-8, NETW-3)
- **E04-REQ-41 — No repeats:** IF a tile for the overlay has failed, THEN the app shall ask for it again only after the map has come to rest at another place or in another area, or when the network returns. (NETW-8)
- **E04-REQ-20 — Still no pauses:** WHILE the user moves the map or drags the sun, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7)
- **E04-REQ-21 — Memory:** On a phone, the app shall hold at most 256 MiB of decoded heights and 128 MiB of kept days in memory. (BUDGET-6, OVL-8, AD-7)
- **E04-REQ-25 (OKR-1) — Whole day:** WHEN the overlay of the selected time is shown, the app shall compute the other steps of the selected day in the background, the nearer ones first. (OVL-7)
- **E04-REQ-26 (OKR-1) — At once:** WHEN the user selects a step that is ready, the app shall show it within 100 ms and without a notice. (OVL-7, BUDGET-4)
- **E04-REQ-27 — Selected time first:** WHILE the day is computed, the app shall compute a newly selected step before the remaining ones. (OVL-6, OVL-7)
- **E04-REQ-28 — End of the work:** WHEN the overlay is switched off, or the date, the resolution or the resting area changes, the app shall stop the work on the day and keep the steps that are ready. (OVL-7, OVL-8)
- **E04-REQ-29 — After leaving the app:** WHEN the user returns to an app that still runs, the app shall go on with the day where the platform has stopped it, and compute no ready step again. (OVL-7, ANDROID-3, APPLE-3, SITE-3, BUDGET-4)
- **E04-REQ-30 — Kept days:** WHEN the user returns to one of the 4 days used last, the app shall show its steps within 100 ms. (OVL-8, BUDGET-4, BUDGET-6)
- **E04-REQ-31 — Unknown days:** IF a kept day has unknown cells, THEN the app shall compute it again when it is shown while online. (OVL-8)
- **E04-REQ-32 — After a move:** WHEN the map has moved by half a screen, the app shall compute the day in at most 80 % of the time of a fresh one. (OVL-8, BUDGET-4)
- **E04-REQ-33 — Time for a day:** The app shall compute a whole day at a new place within 110 seconds when its tiles are stored. (BUDGET-4, BUDGET-7)
- **E04-REQ-34 (OKR-3) — Day shown inside:** The debug box shall show how long the last whole day took while `Timings` is on, and the state of the day while `Day state` is on. (CFG-4)
- **E04-REQ-35 — Shade resolution:** WHEN the user chooses a `Shade resolution`, the app shall compute the overlay with its cell size and its time step. (OVL-9, CFG-1)
- **E04-REQ-36 — Custom resolution:** WHERE `Custom` is chosen, the app shall offer the page `Custom resolution` with a slider for the cell size and one for the time step. (OVL-9, CFG-1, VIEW-1, VIEW-2)
- **E04-REQ-37 — Taken over on leaving:** WHEN the user leaves the page `Custom resolution`, the app shall take over its values. (CFG-1)
- **E04-REQ-38 — Settings kept:** The app shall find `Overlay opacity`, `Shade resolution` and the custom values after a restart as the user left them. (STATE-4)
- **E04-REQ-39 — Look:** The app shall show the switch, the notices, the sliders and the page as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (LOOK-1 to LOOK-5, VIEW-10, VIEW-11)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: everything of story 1. The overlay of the selected time doesn't get slower while the day is computed.
- Must not change: with the switch off, nothing of the day is computed or requested.
- Not in this story: days that outlive a restart.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are simulated Android phones and the iPhone simulator. The tests read the pinned tiles.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E04-REQ-25 | The switch is on at Interlaken on 21 December 2025 at 12:00 | Every step at which the sun is up becomes ready, the nearest to 12:00 first; each has the same cells as when it is computed alone | Calculation tests, engines |
| E04-REQ-25 | Days of 23 and 25 hours, a day without sunset and one without sunrise | The steps of the real day; where the sun is down there is nothing to compute | Calculation tests |
| E04-REQ-26 | The sun is dragged over ready steps, there and back; the switch is turned off and on | Each step within 100 ms, without a notice | Engines, by themselves; Q's phone |
| E04-REQ-20 | The map is moved and zoomed, and the sun is dragged, while the day is computed | At most 100 ms between two frames | Engines, by themselves; Q's phone |
| E04-REQ-40, E04-REQ-41, INV-4 | A drag of the map while the day is computed; a tile that answers 503 during the day's work, and a kept day with that tile's cells unknown that is shown again | No request for the overlay while the map moves; the tile is asked for once until the map rests elsewhere or the network returns | Engines |
| E04-REQ-27 | A time far away is chosen while the day is computed | It comes before the remaining steps and as fast as in story 1; then the steps near to it go on | Engines |
| E04-REQ-25, E04-REQ-27 | The time changes within the day | The work goes on and no ready step is computed again | Engines |
| E04-REQ-28 | The switch is turned off, the date is changed, the resolution is changed, the map is moved, each during the work | The work on that day stops; its ready steps are there when the user goes back | Engines |
| E04-REQ-29 | The app goes to the background while the day is computed and returns after 5 seconds and after a minute | The shade is there within 100 ms, and no ready step is computed again; on Android more steps are ready after a minute, elsewhere the work goes on at the latest after the return | Engines, both phones |
| E04-REQ-30, E04-REQ-21 | Six days one after the other, then back to each of the last four | Each within 100 ms and without a request; the heights and the kept days stay within the bounds | Engines, the simulated phone with Android 10 |
| E04-REQ-21, E04-REQ-28 | `Detailed` in the largest window of the tests, days in June until the bound is reached | The longest unused day goes, never the one that is shown | Engines |
| E04-REQ-30, INV-4 | A move away and back to the same area, on the same date | The day of the area is there at once, without a request | Engines |
| E04-REQ-31 | A day is computed with a tile missing; the network returns, first while the day is shown, then while another one is | It is computed again at once; it is computed again when it is shown | Engines |
| E04-REQ-32, INV-2 | The day at Interlaken is ready; the map moves by half a screen up, and by half a screen to the side | At most 80 % of the time of a fresh day; the border between old and new cells can't be seen; after a change of zoom nothing is used again; at least the share of OVL-4 of all cells agrees with LIGHT-1 at the overlay's sun, which is at most 0.1° from the one at the new centre | Engines, calculation tests |
| E04-REQ-33 | Both places and both days of BUDGET-1, tiles in storage | At most 110 s; twice that in the phone's browser | Measured in the engines and on a simulated phone; Q's phone by the debug box |
| E04-REQ-34 | `Timings` and `Day state` on, while a day is computed and after a move | How long the last whole day took; steps ready of all, cell and step, area and zoom, share of cells used again, kept days | Engines, one phone |
| E04-REQ-35, E04-REQ-11 | `Fast`, `Normal` and `Detailed`, chosen at 12:05 | Cells of 4, 2 and 1 pt and steps of 10, 5 and 5 minutes; with `Fast` the time becomes 12:10 (CLOCK-4); the old overlay stays until the new one is there | Engines, by the pixels of pictures |
| E04-REQ-11, E04-REQ-35 | `Earlier`, `Later`, the arrow keys, a drag and a tap with steps of 10 and of 30 minutes; the same with the switch off | One step of the resolution each; 5 minutes with the switch off | Calculation tests, engines, one phone |
| E04-REQ-35 | One time with `Fast` and with `Detailed`, tiles in memory | 250 ms and 1 s | Engines; Q's phone |
| E04-REQ-36, E04-REQ-37 | `Custom`, then its page: 1 pt and 8 pt, each step from 5 to 30 minutes; left by the arrow or the close button, the phone's Back, the browser's Back and Escape | It starts with 2 pt and 5 minutes; the new values compute nothing until the page is left; on a wide window, a move of the map beside it still computes with the old ones | Engines, both phones |
| E04-REQ-36, VIEW-4 | The phone is turned with the page open; the system ends the app with the page open | The sliders keep their values; the page is open again with the last values that were taken over | Engines, both phones |
| E04-REQ-36, INV-6 | The sliders with the keyboard and with a screen reader | One value a step; name and value are read, as `3 pt` and `10 min` | Engines, both phones |
| E04-REQ-38 | A restart; stored values that are wrong, such as 9 pt | As left; the default for each wrong value by itself | Engines, one phone |
| E04-REQ-39 | The settings and the page in all sizes of story 1, at 100 %, 200 % and the largest text; on a wide window beside the map | As in the picture; no text is cut off; the map can be used beside the page | Engines; pictures from both phones |

Verify: on Q's phone, a whole day in an area seen before is ready within 110 seconds. After that, dragging the sun shows each step at once, and the longest pause stays at most 100 ms.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-sun-and-shade-map/epic-sun-and-shade-map.md, section Requirements
- spec — spec/SPEC.md, sections 3.1, 3.4, 3.5, 3.9 to 3.11, 4 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/11-sun-and-shade.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-7 to AD-10)

## Notes

- From the trial of 28 December 2026 (story 1): one step takes 40 to 98 ms on the cloud server, so a day of 101 steps in December or 189 in June takes about 8 to 15 s there.
- A ready step needs one of three states for each cell. With 85 000 cells that is 21 kB, and up to 4 MB for a day in June with `Normal`. With `Detailed` it is four times as much, 16 MB, and in a window of 1440 × 800 pt 54 MB.
- Android lets the day go on in the background as long as the process runs (ANDROID-3). The iPhone and the browsers may stop the page; the work then goes on at the return (APPLE-3, SITE-3).
- Assumption: Cells that can be used again are found by a grid that is fixed to the terrain at each zoom, not to the screen.
- Assumption: With all four debug switches on, a phone doesn't have the room for every line. The box shows as many whole lines as fit and leaves out the last ones (VIEW-11), as before.
