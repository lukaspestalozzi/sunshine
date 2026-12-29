---
title: "The bottom area is for the sun"
ticket: 3
status: done
interactive: true
review: none
baseline_revision: "0c075e103fe4fbcaaf58b328040eddd71689236f"
---

# Result: The bottom area is for the sun

Every drag and every tap from the sun's path down to the hours is for the time now, and the map stays where it is. The line from the crosshair to the sun shows how high the sun stands: long in the morning and the evening, short at noon in summer. Version 0.15.0.

- Website: https://lukaspestalozzi.github.io/sunshine/
- Android app: https://lukaspestalozzi.github.io/sunshine/sunshine.apk

## Verification & AC Proof

Paths of tests: B = `app/tests/browser/`, A = `android/app/src/androidTest/java/com/sunshine/app/`, I = `ios/`. "Engines" are Chromium, WebKit and Firefox (`pnpm --dir app browser --project=…`), "Android" the simulated phones with Android 10, 13, 15 and 17 (`:app:connectedCheckedAndroidTest`), "iPhone" the simulator (`xcodebuild test`).

Published on 29 December 2026 at 18:53 UTC by [run 52585829792](https://github.com/lukaspestalozzi/sunshine/actions/runs/52585829792) (commit `890b70c`): 651 unit tests, 769 tests in Chromium and 768 in WebKit and in Firefox (each skipped one, which only Chromium can run), and 462 tests on five Android versions, of which 10 were skipped because they need another Android. The files behind both links are byte for byte those that the run tested.

The iPhone app followed in the second attempt of the same run at 20:04 UTC: 104 tests inside the app, 35 of its operation on an iPhone (one skipped, which needs the wide window of an iPad) and 3 on an iPad. I have looked at the pictures of both.

The new browser tests failed with 0.14.0 for the reasons that Q had named, before anything was built.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-39, E03-REQ-24, INV-3 | `app/src/ui/time-drag.ts:28`, `app/src/ui/Panel.tsx:117`, `app/src/ui/picture.ts:102`, `app/src/ui/app.css:1855`, `:1881` | B`time.spec.ts` "from the path down to the hours every drag of a mouse / a finger moves the sun, and none the map" (the finger in Chromium only); A`SunTest` and I`SunUITests`: a drag that begins beside the sun | PASS: engines, Android, iPhone |
| E03-REQ-39, SITE-4 | `app/src/ui/Panel.tsx:260` | B`time.spec.ts` "above the picture the map answers, and the wheel zooms wherever the map shows" | PASS: engines |
| E03-REQ-25 | `app/src/ui/time-drag.ts:51` | B`time.spec.ts` "a tap in the sky under the path selects the time there, a swipe up nothing" | PASS: engines |
| E03-REQ-39, SITE-3 | `app/src/ui/time-drag.ts:57` | B`time.spec.ts` "a gesture that the system takes for itself, such as the way back at the edge, leaves the time as it was" | PASS: engines |
| E03-REQ-40 | `app/src/ui/SunLine.tsx:11`, `:57` | B`sun.spec.ts` "at … × … the line is … pt long at the horizon and shorter the higher the sun stands" (three windows, five times of 21 June); pictures looked at | PASS: engines |
| The stories before work as before | | All tests | PASS: engines, Android, iPhone |

## Rulings

- Ruling: the line loses a ninetieth of its length with each degree, as on a map of the sky with the zenith in its middle - a stick in the ground would give the cosine, which differs by only 6 % between sunrise and noon of a Swiss winter day, so that nobody would see it - none known.
- Ruling: at the horizon the line is a third longer than before (120 in place of 88 pt on a phone) - otherwise the shorter one at noon would be too short to show its direction - it reaches farther over the map.
- Ruling: a finger that comes down on the sun or its time takes it along and keeps its distance, one beside it brings the sun to the finger - a tap on the sun would otherwise move it - none known.
- Ruling: the wheel of a mouse still zooms the map between ridge and path - Q spoke of what moves, and the map shows there - none known.
- Ruling: a gesture that the phone takes for itself, such as the way back at the edge, gives the time back that was selected before - it was not meant for the sun - none known.

## Findings

- The first full run ([52580898281](https://github.com/lukaspestalozzi/sunshine/actions/runs/52580898281)) found a fault that no browser test had shown: on three Android phones a drag that began beside the sun stopped after a few points, and the old time came back. Chromium passes over `touch-action` on the paths of an SVG and took the drag for its own panning. The rule now stands on the element around the picture (`890b70c`). `app/tests/browser/finger.ts` lets a test touch the page as a phone does; the test with it failed before the correction.
- One test of the overlay (`overlay.spec.ts` "a phone app starts with the overlay as it was left") asked once too early whether the computing had begun. It waits for it now.
- On Q's own phone the drag and the line work, too ("cool works", 29 December 2026).
