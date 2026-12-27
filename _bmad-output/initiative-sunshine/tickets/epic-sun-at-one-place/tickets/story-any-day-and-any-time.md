---
id: 2
type: story
title: "Any day and any time"
parent: epic-sun-at-one-place
covers: [E03-REQ-13, E03-REQ-14, E03-REQ-23, E03-REQ-24, E03-REQ-25, E03-REQ-26, E03-REQ-27, E03-REQ-28, E03-REQ-29, E03-REQ-30, E03-REQ-31, E03-REQ-32, E03-REQ-34, E03-REQ-35, E03-REQ-36, E03-REQ-37]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-6, INV-7, INV-8]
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

# Any day and any time

## Description

The panel of story 1 becomes something to use. A user drags the sun along its path, or picks a date and a time, and the panel answers for that moment at once. The details give the numbers behind it, and a card explains the map and the sun at the first start.

**What the user sees.** The sun follows the finger in steps of 5 minutes. Date and time are buttons that open a picker: the phone's own in the apps, a dialog of the website in the browser. A chevron beside the headline opens the details.

**What Q does.** Drag the sun through a day, pick a day in February for a ski tour, open the details, and read the longest pause in the debug box.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E03-REQ-13 — Following:** WHILE the map moves or the time changes, the app shall move the sun and the sun line along in every frame. (VIEW-8, INFO-11)
- **E03-REQ-14 — Crosshair free:** WHILE the details are closed, the app shall keep the ridge, the path and the time of the sun below the crosshair. (VIEW-7, VIEW-11, INFO-5)
- **E03-REQ-23 — Still no pauses:** WHILE the user moves the map or drags the sun, the app shall leave at most 100 ms between two frames. (BUDGET-3, BUDGET-7)
- **E03-REQ-24 — Drag the sun:** WHEN the user drags the sun, the app shall select the step of 5 minutes that is nearest to it. (INFO-5, CLOCK-4)
- **E03-REQ-25 — Tap on the picture:** WHEN the user taps the upper part of the panel, the app shall select the step nearest to the tapped point. (INFO-5)
- **E03-REQ-26 — Date:** WHEN the user confirms a date in the date picker, the app shall select that date at the same wall-clock time. (INFO-4, CLOCK-2)
- **E03-REQ-27 — Time:** WHEN the user confirms a time in the clock picker, the app shall select that time on the selected date. (INFO-4, CLOCK-2)
- **E03-REQ-28 — Picker closed:** WHEN the user leaves a picker in any other way than with `OK`, the app shall keep the selected time. (INFO-4)
- **E03-REQ-29 — Whose picker:** The phone apps shall open the pickers of the platform, the website dialogs of its own. (INFO-4, SITE-4, ANDROID-3, APPLE-3, DESIGN.md Do's and Don'ts)
- **E03-REQ-30 — Clock change:** On a day on which the clocks change, the app shall show and select each instant as CLOCK-2, CLOCK-3 and INFO-4 give it. (CLOCK-2, CLOCK-3, INFO-4, INFO-5)
- **E03-REQ-31 — Another date at once:** WHEN the date changes, the app shall show the answer and the picture of that date without computing the horizon again. (INFO-2, INFO-6, INFO-8, BUDGET-4)
- **E03-REQ-32 — Without a finger:** The app shall offer the sun to assistive technology and to the keyboard as the control `Time of day` with `Earlier` and `Later`. (INFO-5, SITE-4, APPLE-3, LOOK-5)
- **E03-REQ-34 — Details:** WHEN the user taps the details button, the app shall open or close the details of INFO-9. (INFO-3, INFO-9, SKY-3)
- **E03-REQ-35 — Details kept:** The app shall find the details open or closed after a restart, as the user left them. (INFO-9, STATE-4, VIEW-5)
- **E03-REQ-36 — First hint:** The app shall show the first-run hint from the first launch until the user taps `Got it`. (VIEW-10, VIEW-11, VIEW-12, STATE-4)
- **E03-REQ-37 — Look:** The app shall show the panel, the dialogs and the card as DESIGN.md gives them, inside the safe area and at every text size without cutting text off. (INFO-3, LOOK-1 to LOOK-5, SITE-6, ANDROID-3, APPLE-3)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: everything of story 1. The map can be used everywhere above the ridge, except at the sun and its time.
- Must not change: a change of date, time or zoom asks for no tile.
- Not in this story: the step of the overlay's resolution (E04). The step is 5 minutes.

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are a simulated Android phone and the iPhone simulator. The tests read the pinned tiles.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E03-REQ-24, E03-REQ-13 | The sun is dragged from noon to 15:20, beyond both ends of the path, and by a finger that leaves the panel | The nearest step of 5 minutes in every frame; the first or last step of the shown span; the finger keeps the sun; the map doesn't move | Engines; both phones |
| E03-REQ-24, E03-REQ-25 | The time is 12:03; the sun is touched and let go; a tap at 13:20 on the picture; a tap on the sun's label | 12:03 stands at its exact place and stays; 13:20; the time stays | Engines |
| E03-REQ-25, INV-3 | A tap, a drag and a pinch just above the ridge, and a tap just below it | The map answers above the ridge, the picture below it | Engines; both phones |
| E03-REQ-23 | The sun is dragged through the day while a horizon is computed | At most 100 ms between two frames | Engines; Q's phone |
| E03-REQ-26, E03-REQ-31 | 21 December 2025 at Interlaken with `OK`; then 21 June 2026 | Both sun periods of `ref-60` with the same wall-clock time, no request for a tile, no `Sun …`; the ridge and the path of that day | Engines; both phones |
| E03-REQ-27 | 15:30 with `OK` | 15:30 on the selected date | Engines; both phones |
| E03-REQ-28 | `Cancel`, Escape, a tap beside the dialog, the phone's Back, the swipe down of a sheet, and `OK` without a change | Nothing changes, to the minute | Engines; both phones |
| E03-REQ-29, PRIN-7, SITE-4 | Both pickers, in a phone set to German with a 12-hour clock | English texts, a week that starts as the platform's English does, 24 hours; `Cancel` and `OK` | Both phones |
| E03-REQ-26, E03-REQ-29 | The website's date dialog: month before and next, the lists of months and years, 2000 and 2100, a leap year, the arrow keys, Escape | The days of that month under the right weekday; today with its line; the ends at 1 January 2000 and 31 December 2100; the focus stays in the dialog and returns to the button | Engines, calculation tests |
| E03-REQ-27, E03-REQ-29 | The website's time dialog: typed digits, arrows, the ends 23 and 59, an empty field, `99` | Hours from 00 to 23 and minutes from 00 to 59; the arrows go round; `OK` can't select a time that doesn't exist on a clock | Engines |
| E03-REQ-30 | 29 March 2026 at 02:30, and 25 October 2026 at 02:30 in Europe/Zurich; the second 02:30 with `OK` unchanged; a zone that skips midnight | 03:30 `UTC+2`; the first 02:30 `UTC+2`; the instant stays; the day begins after the gap | Calculation tests, engines |
| E03-REQ-30, E03-REQ-10 | Those two days in the panel, dragged over the change | 23 and 25 hours, a label missing or repeated, the steps of real time | Calculation tests, engines |
| E03-REQ-32 | The keyboard on the sun: Left, Right, held down, at both ends of the day; the phones' screen readers: up and down, and the named actions | One step `Earlier` or `Later`, also into the night, never into another day; `Time of day` with `HH:mm` | Engines, both phones |
| E03-REQ-34 | The details opened and closed; every value for Interlaken on 21 December 2025 at 12:00; a day without sunrise; a day with a clock change; an unknown horizon | The values of INFO-9 against the cases `ref-1` and `ref-9` and the approved periods; `none this day` with the line of the whole day; the UTC offset; `Sun in total` unknown, the rest as always | Calculation tests, engines |
| E03-REQ-34, E03-REQ-14, E03-REQ-37 | The details open in all sizes of story 1, at 100 %, 200 % and the largest text | The panel grows as DESIGN.md says, what doesn't fit scrolls, the row with date, time and `Now` stays, and no text is cut off | Engines; pictures from both phones |
| E03-REQ-35, E03-REQ-36 | A restart with the details open; a restart before and after `Got it`; an update from 0.7.0; storage that refuses | As the user left them; the hint until `Got it`; the settings of 0.7.0 stay; defaults | Engines, both phones |
| E03-REQ-36 | The hint with the map information open, with the notice, and in low windows | The information stands in its place, and the hint is back afterwards; it hides before the notice or the pill give way | Engines |
| INV-6 | Every new control | At least 48 × 48 pt, contrast at least 7:1, an accessible name, reached with Tab, a visible focus | Engines |
| E03-REQ-37, LOOK-4 | Opening the details, with and without reduced motion | At most 300 ms; at once | Engines |
| INV-7 | The app returns after the system ended it with a picker open | The panel with the selected time, no picker; nothing chosen | Both phones |

Verify: on Q's phone and in the browser, Interlaken on 21 December 2025 shows two sun periods, about 10:09 to 14:51 and 15:11 to 15:52, and dragging the sun leaves at most 100 ms between two frames.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-sun-at-one-place/epic-sun-at-one-place.md, section Requirements
- spec — spec/SPEC.md, sections 2.3 to 2.5, 3.2, 3.4, 3.10, 3.11 and 6
- cases — spec/cases/README.md, sections 3.1 to 3.4
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md, sections Layout & Spacing and Components
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/3-zoomed-out-first-start-information-search.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/10-panel-dialogs-details.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-8, AD-10, AD-11)

## Notes

- Decision: 2026-12-27 — Q asked to build this story together with story 1 ("builg 0.8.0 and 0.9.0 together"). Both come as version 0.9.0, and Q tries them together. The panel therefore has its buttons, its details and the sun as a handle from the start.
- Assumption: The hint asks to drag the sun, so it comes with the story that makes the sun a handle. It shows once for everybody who comes from 0.7.0, because it was never there before.
- Assumption: A touch on the sun that doesn't move it changes nothing, also when the time is between two steps.
- Code, pickers: the pickers are the first screens of the platform that the page opens. The port and both shells get one entry for each. Android's own `DatePickerDialog` and `TimePickerDialog` take their texts from the app's language, so the app's language is set to English; the iPhone's `UIDatePicker` takes a locale.
- Code, state: the details and the hint are kept beside the settings (`app/src/state/settings.ts`), because the same rules hold for them (STATE-4). The selected time is in the state for a return (`kept.ts`).
- Risk: The iPhone's sheet can be closed by a swipe down, which has to count as `Cancel`.
