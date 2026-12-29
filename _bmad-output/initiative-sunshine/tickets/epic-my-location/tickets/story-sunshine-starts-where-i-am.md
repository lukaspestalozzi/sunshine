---
id: 2
type: story
title: "Sunshine starts where I am"
parent: epic-my-location
covers: [E06-REQ-05, E06-REQ-06, E06-REQ-07, E06-REQ-08, E06-REQ-27, E06-REQ-28, E06-REQ-29, E06-REQ-30, E06-REQ-32, E06-REQ-33]
okrs: [OKR-2, OKR-4]
invariants: [INV-1, INV-5, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [1]
refined: false
hitl: false
risk: low
---

# Sunshine starts where I am

## Description

The setting `Start at` offers `Last view` and `Alps overview` so far. With this story it also offers `My location`. The last view, which now often is the user's position, stays out of the phone's backup.

**What the user sees.** In the settings, `Start at` has a third choice. With it, Sunshine opens where it was left, the location button pulses, and the map goes to the user as soon as the phone knows where that is. If access is missing, a line under the setting says that the map opens at the last view.

**What Q does.** Choose `My location` for `Start at`, close the app, and open it somewhere else.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E06-REQ-05 (OKR-2) — More exact:** WHEN a clearly more exact position comes within 30 s after the app has gone to a rough one, the app shall bring it under the crosshair. (question 1; POS-1)
- **E06-REQ-06 — Never against the user:** WHEN the user moves the map or chooses a search result, the app shall neither go to the position any more nor correct the place. (VIEW-9, FIND-7)
- **E06-REQ-07 — End of waiting:** WHEN the user taps the waiting button, a page covers the map, the app leaves the screen or no position can come, the app shall end the waiting. (question 1; POS-1)
- **E06-REQ-08 (OKR-2) — Zoom:** IF the map is too far out for sun and shade when it goes to the position, THEN the app shall zoom in to 13. (question 2; POS-1, OVL-2)
- **E06-REQ-27 (OKR-2) — Starts here:** WHEN the app is launched with `Start at` `My location`, the app shall open the last view and wait for the position as after a tap. (questions 1 and 3; VIEW-9)
- **E06-REQ-28 — Quiet start:** IF access is missing or no position can come at such a launch, THEN the app shall stay at the last view, without a dialog or a notice. (VIEW-9, POS-2)
- **E06-REQ-29 — Choice:** WHEN the user chooses `My location` for `Start at`, the app shall ask for access if it is missing, and keep the choice whatever the answer is. (CFG-1, POS-2)
- **E06-REQ-30 — Note:** WHILE `My location` is chosen and access is missing, the settings shall say `Location access is off: the map opens at the last view.` (POS-2)
- **E06-REQ-32 — Not in a backup:** The phone apps shall keep the last view out of the phone's backup and of a transfer to a new phone. (question 3; PRIVACY-3, AD-10)
- **E06-REQ-33 — Look:** The app shall show the button, the notices, the dot and the note as DESIGN.md gives them, clear of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5, VIEW-11)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-5 (private position), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: a start with `Last view` or `Alps overview`, and a return after the system has ended the app. Neither goes to the position.
- Must not change: the last view and all settings of 0.12.0 are still there after the update.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are simulated Android phones (10 and 17) and the iPhone simulator.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E06-REQ-27, E06-REQ-05, E06-REQ-08 | A launch with `My location` and access; a rough and then an exact position; the last view at zoom 9 and at 15 | The last view and a pulsing button first; then the position, corrected as after a tap, at zoom 13 and at 15; no further move | Engines, both phones |
| E06-REQ-06, E06-REQ-07 | Before the position arrives: a drag, a pinch, a chosen search result, a tap on the button, the background | The map stays where it is, and the button is idle until a position is known | Engines |
| E06-REQ-27 | A return after the system has ended the app; a launch with `Last view` and with `Alps overview` | No move, no pulse | Engines, both phones |
| E06-REQ-28 | A launch with `My location` without access, with the location off, and without a position for 60 s | The last view; no dialog, no notice; an idle button for the first two, a pulsing one for the third | Engines, both phones |
| E06-REQ-29, E06-REQ-30 | `My location` is chosen; the dialog is answered with precise, approximate, refused and closed | The choice stays each time; the note stands under it only while access is missing, and goes when access is given in the phone's settings | Engines, both phones |
| E06-REQ-32 | A backup of each phone app, restored into an empty one | The settings are there, the last view isn't: the map opens at the Alps overview | An Android phone, tests of the iPhone app |
| E06-REQ-32 | An update from 0.12.0 | The last view and the settings are as before; the old place of the last view is empty | Both phones |
| E06-REQ-33 | The dialog `Start at` with three choices, the note at 100 %, 200 % and the largest text | As in the picture; no text is cut off | Engines; pictures from both phones |

Verify: on Q's phone with `Start at` `My location`, Sunshine opens at another place than before, and the map goes there by itself.

Tests never send a request to the real servers.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-my-location/epic-my-location.md, section Requirements
- spec — spec/SPEC.md, sections 3.2, 3.6, 3.9, 3.10 and 5.4
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/13-my-location.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-10, AD-11)

## Notes

- Today the snapshot of the page, with the last view in it, lies in the same file as the settings: `settings.xml` on Android and the standard defaults on the iPhone. Both go into the backup. It gets a file of its own that doesn't, and must still be there before the first picture of the map (STATE-4).
- Safari reports access only after the page has asked in the same visit. There, `My location` opens the last view (see the epic's Notes).
