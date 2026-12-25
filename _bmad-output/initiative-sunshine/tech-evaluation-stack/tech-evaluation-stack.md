---
title: "The stack of Sunshine"
template: tech-evaluation
version: 1.0.0
status: final
created: "2026-12-25"
updated: "2026-12-25"
sources:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
---

# The stack of Sunshine

## Executive summary

- **Decided by Q on 25 December 2026: S1, one web app for all three.** The website is the app; Android and iPhone get it in a small native shell.
- **Condition:** the pauses of the map stay within 100 ms on Q's phone by the end of E01. Otherwise the phone apps switch to S2.
- **Runner-up: S2, one shared phone app and a separate website.** Both reach 86 of 100 points. S2 has the better phone apps, S1 asks less of Q and gives one app instead of two.
- **What decides:** whether the map feels right on the phone in a web view. Q compared the same screen built both ways and felt no difference.
- **What does not decide:** the speed of the calculations. All languages are fast enough. Cost does not decide either, everything is free.

## Decision scope and disqualifiers

This settles OQ-1: what Sunshine is built with on Android, iPhone and the web. Q decides. Q allows one stack for all three. Agents write the code, so their effort does not count against an option; Q's own effort does (OKR-4).

An option is out when it fails one of these:

| | Must be possible |
| --- | --- |
| D1 | Android 10 and newer, iOS 26 and newer, and the latest two versions of Chrome, Edge, Firefox and Safari (ANDROID-1, APPLE-1, SITE-1) |
| D2 | A website of static files, with every calculation in the browser (SITE-1) |
| D3 | Free of charge, under an open licence, without an account or a paid service |
| D4 | The iPhone app builds and starts on GitHub's hosted Macs without an Apple account |
| D5 | The heavy calculations run beside the user interface on every platform (INV-3) |

The criteria, fixed before anything was measured or scored:

| Criterion | Weight | 1 means | 5 means |
| --- | --- | --- | --- |
| Phone apps: how good they can get | 25 | A user notices that something is off | Nothing to tell it from the best map apps |
| Website: how good it can get | 20 | Slow to open, breaks with keyboard, zoom or screen reader | A website as SITE-4 describes it |
| Q's effort | 20 | Q has to look at everything three times | Q approves a thing once, and it is the same everywhere |
| Calculation: right and fast | 20 | Written three times, or near the limits of BUDGET-4 | Written once, with much room below the limits |
| How long it lasts | 10 | One vendor or a beta part carries the app | Stable parts, easy to replace |
| Agents can check it | 5 | Only on a real device or a Mac | Almost everything runs in the cloud session |

## Candidates

Versions as of 25 December 2026, read from the package registries and release feeds.

| | What it is | Facts that matter here |
| --- | --- | --- |
| **S1 One web app** | The website in TypeScript. The phone apps are the same website in a small native shell, with native code for position, downloads and storage. | Web standards. The shell is Capacitor (9.2.1, MIT) or our own few hundred lines. Capacitor 9 needs Xcode 27, version 8 needs Xcode 26. Android's web view is updated apart from the system and still supports Android 10. |
| **S2 One phone app and a website** | Android and iPhone share one app in Compose Multiplatform. The website is TypeScript. Both use one calculation core. | Compose Multiplatform 1.13.0 (Apache 2.0), stable on Android and iPhone. A Kotlin core is stable on Android, iPhone and as JavaScript. |
| **S3 One core, three user interfaces** | Kotlin for Android, Swift for iPhone, TypeScript for the web, over one core. | Each interface is the platform's own. |
| **S4 Flutter everywhere** | One app in Dart for all three. | Flutter 3.50.4 (BSD). On the web it draws everything on one canvas. Accessibility there is off until a hidden button is pressed or the app switches it on. No isolates on the web, so calculations need a worker built separately. Safari and Firefox get the slower JavaScript build by default. |
| **S5 Compose everywhere** | One app in Kotlin for all three. | JetBrains lists the web part as Beta (page of September 2025; the notes to 1.13.0 don't say otherwise). It also draws on a canvas, with a runtime of 7.4 MB, on one thread. |
| **S6 React Native** | One app in TypeScript for the phones, on the web through react-native-web. | React Native 0.89.1 (MIT). react-native-web is reported to be in maintenance only. The calculations need a native module. |
| **S7 Three separate apps** | As before this round. | The baseline. Everything exists three times, the calculations included. |

None is out by D1 to D5. S4 and S5 pass D5 only with extra work on the web. SITE-4 asks for real HTML elements, which S4 and S5 don't give. SITE-4 is part of INV-6, so Q would have to change that rule for them.

## Evaluation matrix

**Speed does not decide.** The shade of one moment was calculated for a phone's screen: 85,000 cells around Lauterbrunnen on 21 December, real terrain, 25 moments of the day, one thread. It uses the plain method, a ray per cell, without any of the known shortcuts. Every version gave the same 1,569,541 shaded cells.

| Written in | Runs in | Time per moment |
| --- | --- | --- |
| Java, as a stand-in for Kotlin | Desktop JVM | 107 to 125 ms |
| Dart | Native | 151 to 205 ms |
| Rust | Native | 156 to 162 ms |
| Rust | Chromium 159, as WebAssembly | 176 ms |
| TypeScript's output, JavaScript | Chromium 159 | 208 ms |
| Dart | Chromium 159, as JavaScript | 228 to 240 ms |
| Dart | Chromium 159, as WebAssembly | 1,553 ms, not tuned |

BUDGET-4 allows 500 ms. The computer was a cloud server (Xeon, 2.1 GHz), not a phone. [ASSUMPTION: a mid-range phone takes two to three times as long on one core, and has several cores to share the work.] Rust gains 15 % over JavaScript in the browser, too little to justify a second language.

| Criterion | Weight | S1 web | S2 phone + web | S3 three UIs | S4 Flutter | S5 Compose | S6 React N. | S7 separate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Phone apps | 25 | 3 | 5 | 5 | 5 | 5 | 4 | 5 |
| Website | 20 | 5 | 5 | 5 | 2 | 2 | 3 | 5 |
| Q's effort | 20 | 5 | 3 | 2 | 4 | 4 | 4 | 1 |
| Calculation | 20 | 4 | 5 | 5 | 3 | 3 | 4 | 1 |
| How long it lasts | 10 | 5 | 3 | 4 | 3 | 3 | 2 | 4 |
| Agents can check it | 5 | 5 | 3 | 3 | 3 | 3 | 3 | 3 |
| **Total of 100** | | **86** | **86** | **84** | **70** | **70** | **71** | **64** |

The scores for the phone apps are a judgement, not a measurement. S1 gets a 3 there because a map in a web view can feel less direct under the finger, and because nobody has tried it with this design on Q's phone.

## TCO and lock-in

All candidates are free and open. A paid Apple account (USD 99 a year) is needed for real iPhones in every case, and Q has put that off.

| | Leaving it later costs |
| --- | --- |
| S1 | Little. The website stays as it is, and a native phone app can replace the shell with the same core behind it. |
| S2, S3 | One user interface at a time. |
| S4, S5, S6 | The whole app, the website included. |
| S7 | One app at a time. |

S1 can turn into S2 later, and the website is not lost. The other way round, the phone app is thrown away.

## Spike and verification

One question separates S1 from S2: does the map feel right on a phone? Only a phone can answer it.

**The trial.** The map screen of the approved design, built twice as a throwaway: once as a web page in a shell, once in Compose. Both show the area around Lauterbrunnen on 21 December with the shade, the ridge and the sun that can be dragged. Both use the same map library (MapLibre), the same terrain, the same calculation and the same number of threads, and both show their own measurements in the top line. Q installs both on their Android phone and compares them for five minutes. They are called Trial A and Trial B, and Q learns which is which after the comparison.

Both were checked on a simulated phone on 25 December 2026: the panel, the ridge and the sun periods agree to the minute or one minute apart. The map pictures and the shade of the web version were checked only in Chromium 159, because the web view of the simulated phone is six years old and had no access to the map server. A simulated phone says nothing about speed or feel.

| It must hold | If not |
| --- | --- |
| Q would use the web version without missing the other one | S2 |
| Shade of one moment at `Normal` within 500 ms | Try the shortcuts first, then S2 |
| Never more than 100 ms between two frames while the map moves or the sun is dragged | S2 |

The frame gaps are measured on each app's main thread. In the native app the map draws on a thread of its own, so a stutter of the map alone does not show in its number.

**Result on Q's Android phone, 25 December 2026.** Q: "I can't feel a difference." The numbers are the top lines in Q's two screenshots, one session with each app; the gestures were not identical.

| | Web version (Trial A) | Native version (Trial B) | Does the web version pass? |
| --- | --- | --- | --- |
| Q's comparison | no difference felt | no difference felt | yes |
| Shade of one moment, median | 287 ms | 228 ms | yes, limit 500 ms |
| Longest time between two frames | 142 ms | 17 ms | **no**, limit 100 ms |
| Average frames per second | 113 | 120 | no limit set |

By the table above, the missed limit points to S2. The limit was meant to stand for what Q feels, and Q felt nothing, so the two rows contradict each other. Q decided, see [Decision](#decision).

What is known about the pause: in Chromium on the cloud server, among the finger gestures only the first pinch after the start reached 100 ms (167 ms with the processor slowed down three times). Later pinches and pans stayed at 83 ms or less. A zoom that the map animates by itself, as after a double tap, started with a gap of 117 to 283 ms every time on the slowed-down processor, with or without the shade. The first pinch's pause also came with the shade switched off (67 ms), and in one run it went away when the map had been zoomed once beforehand. The cause is not found. [ASSUMPTION: Q's 142 ms is one of these two pauses. The phone's top line shows only the longest gap, not when it happened.]

What the trial cannot show: the iPhone.

## Decision

**S1, one web app for all three. Q decided this on 25 December 2026, after the trial.** Q tries every story by opening a link, on the phone or the computer, and approves one app instead of two or three. The website is a real website. The code is one language, and almost all of it can be checked in the cloud. If the phone apps disappoint, only their shell is replaced.

**The condition.** In the trial the web version paused once for 142 ms, above the limit of 100 ms. E01 finds the cause and repairs it. E01 passes when no two frames on Q's phone are more than 100 ms apart while the map is panned, pinched or zoomed by a double tap. If that can't be reached, the phone apps switch to S2 before E02 starts.

What Q accepts with S1: the phone apps depend on the quality of the system's web view, and the downloads in the background are written once in Kotlin and once in Swift.

Confidence is medium to high. Q's comparison supports a high score for the phone apps, and with a 4 there S1 leads by 5 points. Open are the cause of the pause and the iPhone, which nobody has tried.

The two trial apps are removed from the branch. Their source is in the commit 1976c92, under `trials/stack/`.
