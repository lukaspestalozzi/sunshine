---
title: "Sunshine starts where I am"
ticket: 2
status: done
interactive: true
review: medium
baseline_revision: "2ff96d2"
---

# Result: Sunshine starts where I am

`Start at` has a third choice, `My location`: Sunshine opens the last view, the button pulses, and the map goes to the user. The last view, which now often is the user's position, stays out of the phone's backup. Built and published together with story 1 as version 0.13.0. The runs on GitHub, the rulings and the review of both are in [the result of story 1](story-the-map-shows-where-i-am-result.md).

## Verification & AC Proof

Paths and runs as in the result of story 1.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E06-REQ-27, E06-REQ-05, E06-REQ-08 | `state/my-location.ts:95`, `state/kept.ts:30` | B "a launch opens the last view, waits, goes there and corrects itself", "in a phone app, after … the button is …" (a launch, and a return after the system has ended the app); U "a launch waits for the position as after a tap", "a return and the other choices do not wait"; A "startsWhereTheUserIs"; I`LocationUITests` "testSunshineStartsWhereTheUserIs" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-06, E06-REQ-07 | `state/my-location.ts:81` | The tests of story 1: a launch waits the same way as a tap | Passed in the three engines |
| E06-REQ-28 | `state/my-location.ts:95`, `:231` | B "without access it stays at the last view, silently"; A "startAtMyLocationAsksWhenItIsChosen"; I`LocationUITests` "testSunshineStartsWhereTheUserIs" | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-29, E06-REQ-30 | `state/my-location.ts:108`, `ui/Settings.tsx:26`, `:106` | B "the choice asks where access is missing, stays, and a note says what is missing"; the phone tests of E06-REQ-28 | Passed in the three engines and on the three Android phones; iPhone as said above |
| E06-REQ-32 | `android/app/src/main/res/xml/backup.xml`, `backup_and_transfer.xml`, `android/…/Sunshine.kt:20`, `ios/App/Kept.swift:12` | `android/restarts.sh`: a real backup of the Android app with a saved place and a last view, everything deleted, then restored; I`LocatorTests` "testTheLastViewLiesOutsideTheBackup" | On the three Android phones, the settings came back, but neither the last view nor a saved place; iPhone as said above |
| E06-REQ-32, an update from 0.12.0 | `android/…/MainActivity.kt`, `ios/App/Kept.swift:30` | A`SettingsTest` what 0.5.0 has kept in the place that was in use up to 0.12.0; I`LocatorTests` "testTheLastViewLiesOutsideTheBackup" | Passed on the three Android phones; iPhone as said above |
| E06-REQ-33 | `ui/Settings.tsx:39` | B`pages.spec.ts` and `dialogs.spec.ts` the settings and their dialogs in all windows and sizes of text; pictures of both phones | Passed in the three engines and on the three Android phones; iPhone as said above |

## Rulings

- Ruling: Safari doesn't say whether the page may know the location before the page has asked in the same visit. With `My location` it opens the last view there, silently, as the plan says - none.

## Findings

- A backup that 0.12.0 has made still holds the last view. A new phone that is set up from such a backup gets it once. The first backup by 0.13.0 replaces it.
