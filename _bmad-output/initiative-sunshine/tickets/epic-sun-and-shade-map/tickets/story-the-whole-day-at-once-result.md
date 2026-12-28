---
title: "The whole day at once"
ticket: 2
status: in-progress
interactive: true
review: medium
baseline_revision: "548a165"
---

# Result: The whole day at once

After the shade of the selected time, Sunshine computes all other steps of the day, the nearest ones first, and keeps the last four days. `Shade resolution` and the page `Custom resolution` choose between coarse and quick, and fine and slow. Built, reviewed and published together with story 1 as version 0.11.0. The review and the runs on GitHub are in [the result of story 1](story-the-map-shows-sun-and-shade-result.md).

## Verification & AC Proof

Paths and runs as in the result of story 1.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E04-REQ-25 | `state/days.ts:10`, `:65`, `state/overlay.ts:133` | B`day.spec.ts` "every step of the day becomes ready, the nearest first, with the cells that it has by itself"; U`days.test.ts` "the steps of a day" (23 and 25 hours, without sunset, without sunrise) | PASS: unit, engines |
| E04-REQ-26 | `state/overlay.ts:122` | B`day.spec.ts` "a ready step is there within 100 ms and without a notice, also when the switch comes on" | PASS: engines. NOT VERIFIED on Q's phone |
| E04-REQ-20 | `work/overlay-worker.ts:105`, `ui/pause.ts` | B`overlay-time.spec.ts` "no pause of more than 100 ms while the overlay and the day are computed and …" (the map moves, the map zooms, the sun is dragged) | PASS: engines. NOT VERIFIED on Q's phone |
| E04-REQ-27 | `state/overlay.ts:133`, `:215` | B`day.spec.ts` "a time far away comes before the rest of the day, then those near it, and no kept step comes again"; U`overlay-state.test.ts` "the nearest steps first, and a chosen one before them", "those of the chosen step come before those of the rest of the day" | PASS: unit, engines |
| E04-REQ-28, E04-REQ-30 | `state/overlay.ts:115`, `state/days.ts:118` | B`day.spec.ts` "…, the work on the day stops, and it goes on where it was" (switch, date, resolution, move); U`overlay-state.test.ts` "another date stops it, and the day before is there again" | PASS: unit, engines |
| E04-REQ-29 | `state/overlay.ts:143` | A`OverlayTest` "theDayGoesOnWhileTheAppIsInTheBackground" (5 s and 65 s: 9, 24 and 101 of 101 steps); I`OverlayUITests` "testTheSwitchStaysOnAndTheDayGoesOnWhenTheUserComesBack" | PASS: Android. IPHONE. NOT VERIFIED on the website: a browser under test can't hide its page |
| E04-REQ-30, E04-REQ-21, INV-4 | `state/days.ts:95`, `:146` | B`day.spec.ts` "each of the last four days is there again within 100 ms, without a request", "a day is there again after a move away and back, without a request"; A`OverlayTest` "sixDaysAndBack", also on Android 10; U`days.test.ts` "beyond the limit the longest unused day goes, never the one in use" | PASS: unit, engines, Android: 99 MiB after six days |
| E04-REQ-31, E04-REQ-41 | `state/days.ts:56`, `state/overlay.ts:257`, `:286` | B`day.spec.ts` "when the network returns, unknown cells are computed again, on another day once it is shown"; U`overlay-state.test.ts` the same; U`days.test.ts` "a step with unknown cells is computed again once" | PASS: unit, engines |
| E04-REQ-32 | `work/overlay-worker.ts:163`, `state/days.ts:133` | B`day.spec.ts` "half a screen …, the day takes at most 80 % of the time, and no border can be seen"; U`days.test.ts` "after a move, a day takes the sun and the cells of the day beside it", "a day whose sun would be off by more than 0.1° begins anew" | PASS: unit, engines |
| E04-REQ-33 | `work/overlay-worker.ts` | B`day.spec.ts` "the whole day in … on …"; A`OverlayTest` "howLongTheOverlayTakes" | PASS: engines. Simulated phones: 9 to 18 s (limit 110 s). NOT VERIFIED on Q's phone |
| E04-REQ-34 | `ui/DebugBox.tsx:49`, `:80` | B`overlay.spec.ts` "what the debug box says about the overlay"; U`overlay-state.test.ts` "the last whole day and its state" | PASS: unit, engines |
| E04-REQ-35, E04-REQ-11 | `state/resolution.ts:12`, `:25`, `ui/Panel.tsx:293` | B`resolution.spec.ts` "each resolution has its cells and its steps", "every way to another time goes by the steps of …"; B`overlay-time.spec.ts` "the overlay of one time with …" (`Fast` 250 ms, `Detailed` 1 s) | PASS: engines. The times NOT VERIFIED on Q's phone |
| E04-REQ-36, E04-REQ-37, INV-3 | `ui/CustomResolution.tsx:10`, `:17` | B`resolution.spec.ts` "Custom starts with 2 pt and 5 min, and new values count once … leaves the page", "beside the page, the map computes with the old values until the page is left"; A`SettingsTest` "theCustomResolutionCountsFromTheMomentWhenBackLeavesItsPage" (with a turn and an end by the system); I`OverlayUITests` "testTheOpacityAndTheCustomResolution" | PASS: engines, Android. IPHONE |
| E04-REQ-36, INV-6 | `ui/Slider.tsx:11` | B`resolution.spec.ts` "one value a step, by the keyboard and by a finger, and turned, the page keeps them" | PASS: engines |
| E04-REQ-38 | `state/settings.ts:41` | U`settings.test.ts` "each of the new values falls back on its own"; the phone tests of E04-REQ-36 | PASS: unit, Android. IPHONE |
| E04-REQ-39 | `ui/app.css` | B`pages.spec.ts`, B`settings.spec.ts` the settings and their pages in all windows and sizes of text; pictures from both phones | PASS: engines; pictures of all phones looked at |

## Rulings

- Ruling: the time of a whole day is the sum of the times of its steps, without the time in which the app was in the background or worked on something else - only so do two days compare - the debug box says less than the clock when the user moves the map meanwhile.
- Ruling: a step that is half done when another time is chosen begins anew later - its worker does one step at a time - at most one step, 0.1 to 0.2 s.
- Ruling: after a move, a kept day beside the new area lends its cells only if its sun is off by at most 0.1° (OVL-8) - farther away it would no longer be the sun of the place - after a larger move the day begins anew.
