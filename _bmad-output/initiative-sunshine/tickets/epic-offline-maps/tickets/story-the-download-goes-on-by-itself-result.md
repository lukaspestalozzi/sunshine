---
title: "The download goes on by itself"
ticket: 2
status: done
interactive: true
review: medium
baseline_revision: "c9853a8"
---

# Result: The download goes on by itself

On Android a download ends by itself with the screen off, after the network was gone, after the phone has ended the app and after a restart of the phone, and a silent notification shows how far it is. An iPhone goes on for as long as iOS allows. Built and published together with story 1 as version 0.14.0. The runs on GitHub, the rulings and the review of both are in [the result of story 1](story-an-area-works-without-a-network-result.md).

## Verification & AC Proof

Paths and runs as in the result of story 1. A is `BackgroundTest` where no file is named. It runs on the phones with Android 10, 13, 15 and 17.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E07-REQ-21, E07-REQ-17 | `android/…/Background.kt:27`, `DownloadJob.kt:10`, `DownloadWork.kt:14` | A "aDownloadEndsByItselfWithTheScreenOff": two regions in a row in the phone's deepest sleep, never more than 5 requests in a second | Passed on the four Android phones |
| E07-REQ-21, E07-REQ-19 | `android/…/Background.kt:64`, `Regions.kt:215` | `android/restarts.sh`: the process killed hard during a download, then the phone restarted, both without opening the app; then a force stop, and the app opened | Passed on the phones with Android 10, 15 and 17. On each phone it went on by itself after both ends. Opening the app completed the region after the force stop. 12 requests were sent again, the 4 that were on their way at each of the 3 ends |
| E07-REQ-21, a job that has become an ordinary one | `android/…/DownloadJob.kt:19`, `DownloadWork.kt:26` | A "asAnOrdinaryJobTheDownloadGoesOnToo" (from Android 14 on); on Android 13 the background test of E07-REQ-19 | Passed on the four Android phones |
| E07-REQ-19, E07-REQ-20, E07-REQ-28 | `android/…/Regions.kt:150`, `Storage.kt:10` | A "inTheBackgroundItWaitsForTheNetworkAndForStorageAndGoesOn": each tile is asked for once | Passed on the four Android phones |
| E07-REQ-19, a stop by the user | `android/…/Background.kt:37` | A "afterAStopTheAppInFrontAsksForTheJobAgain" (from Android 14 on); `android/restarts.sh` for the force stop | Passed on the four Android phones |
| E07-REQ-20, a server that fails for long | `android/…/Background.kt:87` | A "whileTheServerFailsForLongThereIsNoNotification": the job ends after 30 s, comes again by itself, and the region becomes complete | Passed on the four Android phones |
| E07-REQ-22 | `android/…/DownloadNotice.kt:12` | A "aDownloadEndsByItselfWithTheScreenOff" (silent, per cent and bar, never two, gone at the end), "theNotificationOpensSunshine"; a picture on Android 10 | Passed on the four Android phones |
| E07-REQ-23 | `android/…/MainActivity.kt:237` | A`NoticeTest` "theDownloadRunsWhateverTheAnswerIsAndTheQuestionEndsAfterTwoRefusals", "onceItIsAllowedTheNotificationComesWithTheRunningDownload" | Passed on the phones with Android 13, 15 and 17. Android 10 asks no such question |
| E07-REQ-21, ANDROID-2 | `android/app/src/main/AndroidManifest.xml:5` | `aapt2 dump permissions` on the published APK | As planned: network, location and notifications as before or asked for, and new `RUN_USER_INITIATED_JOBS`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, `RECEIVE_BOOT_COMPLETED` and `WAKE_LOCK`. The APK has 9199389 bytes |
| E07-REQ-24 | `ios/App/Background.swift:25`, `Regions.swift:96`, `Loader.swift:96` | I`BackgroundTests` with a made-up scheduler; `LoaderTests` "testTheDownloadWaitsForTheNetworkForStorageAndForTheAppAndGoesOn"; I`RegionUITests` "testAnAreaIsDownloadedRenamedAndDeleted" (after a return from the background it goes on; iOS ends the app, and the next start goes on). That the line says `Paused · open Sunshine to continue` is checked in `LoaderTests` and `BackgroundTests` only | Passed on the iPhone with 0.15.0. NOT VERIFIED: the download in the background on a real iPhone, because the simulator gives no time for it |
| E07-REQ-31, INV-6 | `ui/OfflineMaps.tsx`, `android/…/DownloadNotice.kt:15` | Pictures of the page on the phones, the largest text in the engines (story 1); the notification's text holds the per cent, which a screen reader reads | Looked at on the simulated phones with Android 10, 13, 15 and 17: nothing cut off, nothing overlaps. The same on the iPhone with 0.15.0 |

## Rulings

- Ruling: from Android 14 on, the download is a job that the user has started. Before that it is a foreground job of WorkManager - Android 16 stops all other jobs after about 20 minutes an hour - two ways to test.
- Ruling: when a server has failed for 30 s, the job ends, and Android begins it again 10 s later at the earliest, then 20 s, 30 s and so on, at most 5 hours. While the app is open, the server is asked every 5 minutes at the latest - the phone would otherwise stay awake for a server that may be down all night - after a long failure at night, the download may go on only when the app is opened in the morning.
- Ruling: after the user has stopped the download with the phone's own button for running apps, it goes on when the app is opened the next time - the user can delete the region to stop it for good - none.
- Ruling: the iPhone app asks iOS for one task for all regions that wait - iOS shows each task to the user - none.

## Findings

- Android 12 and 13 may refuse the notification when the job begins while the app isn't open, for example after a restart of the phone. The download goes on without it.
- iOS alone decides how long a download goes on in the background, and its simulator has no such tasks. The tests put a made-up iOS in its place.
- Android 15 looks at a job that waits for its next try only when it has another reason to look at its jobs (`TimeController.java`, read on 29 December 2026). On the simulated phones, where no other app has jobs, that took more than two minutes. The test therefore begins the job itself (`cmd jobscheduler run`). How long it takes on a phone in daily use wasn't measured.
- With web view 124 (Android 15), the whole app ended in 3 of 230 closings (first and second full run). A message about a region or the network was still on its way to the page while the app closed, and this web view reads from address 0 when it hears of a script for a page that is gone (function `RemoveDocumentStartJavaScript`, found in its machine code and in Chromium's source). My first repair, `a300892`, went by a guess and was wrong. Now the app forgets the page when it closes, and "aMessageThatComesAfterTheEndOfThePageIsLost" sends such a message on purpose: on a simulated Android 15 it ended the app of `a300892` at the same address as before, and the one of `2acae79` passed. Such an end interrupted a download for a moment, and nothing was lost.
- The user can't take away the app's right to a job that the user has started, on Android 14 to 16: it has no switch (Android's `AndroidManifest.xml`, read on 29 December 2026). The code and the test for that case are gone again.
