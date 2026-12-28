---
title: "Any day and any time"
ticket: 2
status: built
interactive: true
review: medium
baseline_revision: "07446e0d1036da3c240a8743b4bdf8bd6cf8eb6f"
---

# Result: Any day and any time

The sun is a handle for the time, date and time open pickers, the details unfold, and a hint explains the first steps. Built, reviewed and published together with story 1 as version 0.9.0. The review and the runs on GitHub are in [the result of story 1](story-the-panel-says-when-the-sun-shines-here-today-result.md).

## Verification & AC Proof

Paths and runs as in the result of story 1.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-24, E03-REQ-13 | `ui/Panel.tsx:290`, `state/time.ts:34` | B`time.spec.ts` "the sun follows the pointer by steps of 5 minutes, also outside the panel, and the map stays"; A`SunTest` "theSunFollowsTheFingerAndTheMapStays"; I`SunUITests` the same | PASS: engines, Android, iPhone |
| E03-REQ-25, INV-3 | `ui/Panel.tsx:229`, `state/time.ts:34` | B`time.spec.ts` "a touch leaves a time between two steps, a tap on the picture selects the time there", "above the picture the map answers, and on it the picture" | PASS: engines |
| E03-REQ-23 | `ui/picture.ts`, `ui/pause.ts` | B`debug.spec.ts` "no pause of more than 100 ms while a horizon is computed and the sun is dragged" | PASS: engines. NOT VERIFIED on Q's phone |
| E03-REQ-26, E03-REQ-31 | `state/time.ts:43`, `ui/DateDialog.tsx:24` | B`dialogs.spec.ts` "from December to June and back, at the same wall-clock time and without a request", "the months, their first weekday, and the first and the last one", "the date by the keyboard"; A`SunTest` "thePhonesPickersSelectTheDateAndTheTime"; I`PageTests` the same | PASS: engines, Android, iPhone |
| E03-REQ-27 | `state/time.ts:49`, `ui/TimeDialog.tsx:15` | B`dialogs.spec.ts` "15:30, typed or chosen with the arrows", "`OK` waits for a time that a clock can show"; the phone tests as above | PASS: engines, Android |
| E03-REQ-28 | `ui/Dialog.tsx`, `Pickers.kt:59`, `PickerSheet.swift:95` | B`dialogs.spec.ts` "ways out of the dialog …"; A`SunTest` (Cancel, Back, a tap beside it); I`SunUITests` "testThePhonesPickers" (Cancel, the swipe down) | PASS: engines, Android, iPhone |
| E03-REQ-29 | `Pickers.kt`, `PickerSheet.swift`, `platform/shell.ts` | A`SunTest` "thePickersAreEnglishOnAGermanPhoneWithATwelveHourClock", "theTurnedPhoneKeepsTheOpenPicker"; I`SunUITests` "testThePickersOnAGermanPhoneWithATwelveHourClock", "testThePickersOnTheSide"; B`dialogs.spec.ts` "in a phone app, the phone's own pickers ask, and the page takes their answer" | PASS: engines, Android, iPhone |
| E03-REQ-30 | `core/time.ts:51`, `:60`, `:83`, `:94`, `:111` | U`time.test.ts` (29 March and 25 October 2026, a zone that skips midnight, half an hour, every instant of two years); B`dialogs.spec.ts` "a time that a clock change skips or repeats"; B`time.spec.ts` "steps are real time where the clock changes" | PASS: unit, engines |
| E03-REQ-32 | `ui/Panel.tsx:290`, `state/time.ts:38` | B`time.spec.ts` "the keyboard moves the sun by one step …"; A`SunTest` "aScreenReaderReadsTheAnswerFirstAndMovesTheSunByOneStep"; I`MapUITests` "testVoiceOverFindsTheZoomControls" (`Earlier`, `Later`) | PASS: engines, Android, iPhone |
| E03-REQ-34 | `ui/Panel.tsx:52`, `core/sun.ts:88` | B`details.spec.ts` "the details at Interlaken on 21 December 2025 at noon", "a day without sunrise, and one without sunset", "a time of the other clock says its offset, and without heights only the total is unknown" | PASS: engines |
| E03-REQ-35, E03-REQ-36, STATE-4 | `state/settings.ts`, `ui/Hint.tsx:6` | U`settings.test.ts` "the settings of 0.7.0 stay, and what is new begins with its default"; B`details.spec.ts` "the details stay as they were left …", "the hint of the first start stays until `Got it`", "details and hint start with their defaults where a value is wrong"; A`SunTest` "theHintStaysUntilGotItAndTheDetailsAsTheyWereLeft"; I`SunUITests` the same | PASS: unit, engines, Android, iPhone |
| E03-REQ-14, E03-REQ-37 | `ui/boxes.ts`, `ui/app.css` | B`details.spec.ts` "the panel with its details at …", "the hint at … is whole or not there"; B`dialogs.spec.ts` "the dialogs at … can be used in full" | PASS: engines; pictures of all phones looked at |
| LOOK-4 | `ui/app.css` | B`details.spec.ts` "the details open within 300 ms, and at once with reduced motion" | PASS: engines |
| INV-6 | `ui/keys.ts`, `ui/DateDialog.tsx`, `ui/TimeDialog.tsx` | B`details.spec.ts` "the controls of the panel are large, named, and seen while focused"; B`dialogs.spec.ts` "the date by the keyboard"; B`time.spec.ts` "what belongs to the browser or the system leaves the sun where it is" | PASS: engines |
| INV-7 | `state/kept.ts`, `Pickers.kt:79` | A`SunTest` "aReturnShowsTheSelectedTimeWithoutThePicker"; I`PageTests` the same | PASS: Android, iPhone |

## Rulings

- Ruling: the pickers of the phones have the look of the phone, English words, and the first day of the week of the phone's region - INFO-4 asks for the pickers of the platform - in Switzerland the week begins on Monday, on a phone set to the USA on Sunday.
- Ruling: what a screen reader says for a day in Android's picker is in the phone's language - Android builds this text itself from the phone's language, and an app can't change it - a German phone reads the days in German.
- Ruling: a picker that is open when the phone is turned opens anew with what was chosen in it - its layout suits one direction only - a flicker while turning.
- Ruling: on an iPhone on its side, the date is chosen with wheels - the calendar doesn't fit there - none known.
- Ruling: a second tap on the date while the picker opens does nothing - two pickers would lie on each other - none known.
- Ruling: open details scroll below the row with date, time and `Now` where a window is low or the text large; headline and sun periods stay beside the row where there is room, else they scroll along - the row is what the user needs most often (DESIGN.md) - in such windows the headline can scroll away.
- Ruling: with large text, the date dialog shortens the weekdays to two letters - seven columns have to fit 320 pt - none known.
- Ruling: the browser's `Forward` opens a closed dialog again - dialogs are steps in the browser's history, as the settings of E02 are - none known.
- Ruling: the hint is not there where it has no room, for example with the largest text on an iPhone (VIEW-11) - it explains what can also be found without it - these users don't see it until they choose a smaller text.
- Ruling: with web view 149, TalkBack says the time of the slider without its name `Time of day` - Chromium drops the name of a slider that has a spoken value - older and newer web views may say it; the test asks for the name only below 149.
- Ruling: a long press on a button doesn't select its text - Android opened its toolbar for text over the date - none known.
