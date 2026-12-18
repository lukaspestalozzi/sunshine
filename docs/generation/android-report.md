# Generation report: the Android app (GEN-16)

The Android app of Sunshine, version `0.1.0`, generated from spec draft 0.12 by the change
`android-app`. Generation branch `claude/android-generation`, pull request
[46](https://github.com/lukaspestalozzi/sunshine/pull/46), first stacked on the website's branch and
retargeted to `main` after the website's pull request 45 was squash-merged (16 December, 08:37
UTC). This run used the shared requirements, scenarios and checks that the website's run wrote,
and changed none of them.

Package 41 wrote this report at round 10; the lead completed it after the fresh review and the three
CI runs of the final code commit `9d46c64` (17 December).

**In short**

- The final code commit `9d46c64` ran three times in CI (pull-request run 50068221377, attempts 1
  to 3, 13:50 to 15:24 UTC). Each time 96 of 96 cases and 25 of 25 timing scenarios passed, the
  JVM 959 of 960, and the emulator failed the same 4 scenarios: W, which the platform cannot meet
  (section 4.1), and 3 whose steps CI's emulator cannot perform (step 26 twice, step 203). Each run
  also had one problem that comes and goes: a slow runner cut one shard (run 1), the harness
  proof's order of two answers (run 2), the southern limit's scenario over 60 s (run 3, reported
  after its two fixes); section 7.
- The app built by CI shows `Sunshine 10:09–14:51, 15:11–15:52` at Interlaken on 21 December 2025
  on the pinned tiles, the periods of `ref-60`, in every run; the delivered APK starts offline on
  the emulator and shows the map within 4 to 6 s.
- Full pull-request CI took 26.4 min (median of the three; 36.9 min with the slow runner) against
  DX-3's 20 min: you accepted about 25 min on 17 December 06:14 UTC. The fast jobs keep the 5 min
  (medians of the three runs 3.7 to 5.0 min; the harness's unit tests 4.98 min, at the limit).
- You decided W and AR on 17 December (21:09 UTC): W by a change of POS-2 and the scenario,
  drafted apart from this pull request (pull request 47); AR by keeping the harness as STEPS 5.4
  says, with design D5.4 and
  the harness proof corrected. Still for you: run 30 manual checks and the 3 checks that CI cannot
  make; review the trust-critical files; review and merge pull request 46 (section 8).

## 1 State against GEN-15

| Point of GEN-15 | What CI and the local runs showed (up to round 10) | CI, three runs on `9d46c64` (run 50068221377, attempts 1 to 3) |
| --- | --- | --- |
| Every scenario and case passes, apart from conflicts (QA-2) | Round 10: the report check says `COMPLETE, RED: 4 of 1296 tests failed (1200 scenarios, 96 cases)`. The JVM run: 959 of 960 (the same W; the JVM leaves out the `@emulator`, case and timing scenarios). The 4 left: W, a conflict of QA-2 (section 4.1); step 26 in two my-location scenarios and step 203 in one, which CI cannot perform (section 6). The self-test of the harness on the emulator: 586 of 601 as expected (section 7). | Emulator: 1136 of the 1141 that ran (run 1: shard 9 cut by a slow runner, AT, and on it the swatch of unknown on Fog), 1196 of 1200, 1195 of 1200 (run 3: the southern limit, AN); the other 4 in each run: W, step 26 twice, step 203. Cases 96 of 96, timing 25 of 25 and the JVM 959 of 960 (W) in each. The self-test on the emulator: 595, 594 and 594 of 603 as expected, the 8 documented limits each time and once the proof's order (AR) and once step 253 (AU). So GEN-15's first point is not met by 4 scenarios, none of them a conflict with the spec (review A-R7). |
| Strict validation, scenario check, rule check, report check, lock | Round 10: `Specs and spec tooling` (validation, scenario check, rule check), `Locked expectations` (the lock, QA-5) and `Trust-critical files and scenarios changed` passed; the report check found the report complete and red for the 4 above. Locally on this package's branch: strict validation, the trust list's check and the quick check pass (section 6). | `Specs and spec tooling`, `Locked expectations` and `Trust-critical files and scenarios changed` passed in each run; the report check said `INCOMPLETE` in run 1 (shard 9) and `COMPLETE, RED: 4 of 1296` and `5 of 1296` in runs 2 and 3. `BASE_REF=origin/main ./scripts/verify-local.sh` on a fresh clone of `9d46c64` (13:50 to 15:03 UTC, 72.7 min): 32 of 34 steps passed; the 2 red are the JVM scenarios and their report check, both on W only; D7's note: the emulator runs in CI only. |
| The tests are shown stable in CI's configuration | Rounds 6 to 10 (section 7): the same commit was never run twice; failures went down from 20 to 4, each one explained, and the timing verdicts were 25 of 25 in rounds 9 and 10. | Three runs on `9d46c64`: 36.9, 25.9 and 26.4 min. The same 4 scenarios by name each time; what differed is one problem a run, each explained in section 7: AT (a runner whose emulator booted in 211 s), AR (the harness proof), AN and AU. Earlier, round 14 (`3533052`) gave the same 4 and its rerun found AS in a unit test, fixed in `9d46c64`. |
| The app shows the two sun periods of `ref-60` at Interlaken on 21 December 2025, on the pinned tiles | `sun-and-sunshine: The headline shows the two sun periods of Interlaken on 21 December` (`Sunshine 10:09–14:51, 15:11–15:52`, each time ±5 min) passed on the emulator in rounds 6 to 10 (3.7 to 5.5 s; round 10 in shard 8) and on the JVM; so did `time-and-sun-information: The headline gives Interlaken's two sun periods of 21 December`. On the emulator this is the APK that CI built, under the harness's application with the pinned tiles; no run started the app with its real platform on a device (section 6). | Passed in each run (4.9 to 5.6 s; on the JVM too). The delivered APK, started offline by its launcher intent (`app-start.mjs`), showed the map screen 4.3, 5.7 and 4.1 s after its start, with no crash and no ANR. |
| A fresh-context review, each finding fixed or reported | Task 8.2: a reviewer with no context of the run (Fable, 17 December 07:25 to 07:47) found A-R1 to A-R10 (section 6). Fixed in the app, the harness or CI: A-R1, A-R2, A-R3, A-R4, A-R9, A-R10; partly fixed: A-R5 (CI starts the delivered APK offline on the emulator; the rest is for a phone); fixed in this report: A-R6; taken: A-R7; kept with its reason: A-R8. | The fixes ran from round 13 on and in each of the three runs. After the pull request was ready, GitHub's automated review found C-R1 to C-R19 (section 6); C-R1 to C-R18 are fixed with tests in fifteen commits after `9d46c64`, and C-R19 is not a defect (a test pins the order it doubted). Their CI runs (section 7, reviews 1 to 11) failed on the same 4 scenarios and the self-test's limits, plus AG, AR, AV (a unit test's wait, fixed in `2995ec0`), AW (a runner's damaged download), and three timing faults of the emulator's harness on a busy device, each fixed: AX (`27d7dd3`), AY (`c1c5511`) and AZ (`76b4875`). Review 7, the run on the last of these fixes, failed only on the 4 scenarios and the 8 limits; review 8, on a change of this report, also on AH once; review 9, on AR's decision, review 10, on C-R9 to C-R12, and review 11, on C-R13 and C-R14, also on AG once. |
| CI has built the deliverable (an APK) | Every push: the job `Android: APKs` uploads `sunshine-android-0.1.0.apk`. In round 10 it is artifact 17087095746, 10 645 694 bytes as GitHub stores it (zipped), digest `sha256:bfa9884f…f29143`. Every emulator job downloads it, copies it to `app-release.apk`, and `emulator-run.mjs` installs it with `adb install -r -t`, which fails the job without `Success`; then each scenario starts it. On the default profile shard 1's first scenario, `data-sources: The attribution card shows exactly the two attribution lines`, started it and passed (9.5 s). The identity is checked on the installed app: `platform-android: The installed app has the application id and the name of the spec` (shard 3), `… declares Android 10 as its lowest version` (9), `… requests only the permissions of the spec` (10), `The version has the form 0.generation.0` (13), all passed. Built here from the same code: 29 325 916 bytes, `apk.mjs`'s checks pass. | Run 50068221377's last attempt: artifact 17130008761 `sunshine-android-0.1.0.apk`, 10 647 125 bytes (zipped), digest `sha256:a067bad1…fe3c60`; installed and started in every emulator job of the three runs. |
| The documents match the implementation | This package wrote Android's parts and decision column into `docs/implementation-overview.md`, its manual checks and targeted runs into `android/README.md`, and Android's state into `CLAUDE.md`, `docs/README.md` and `docs/roadmap.md`; `node tools/checks/trust.mjs --check` passes. | The reviewer's findings on documents are fixed: what no test shows (A-R5), step 213 (A-R6), the overview's row A6 (A-R9), the README's claim on the network (A-R1); decision A21 records where the last view is kept (A-R3). |
| The pull request is open, ready for review, CI green apart from conflicts | Pull request 46 is open as a draft. CI is red on the 4 scenarios of the first row, on the job that checks the JVM's parts (W) and on the self-test's union check (section 7). | Marked ready for review after this report. CI stays red on the 4 scenarios, on the JVM's report check (W) and on the self-test's union check (its 8 limits). |
| The generation report is written | This file. | — |

## 2 Time and usage

Times are UTC, from the merge commits of git (`merge: android package NN`); a helper's start is
not recorded, so a step runs from the merge before it to its own last merge. The Android run began
after the website's report (15 December, about 23:10); its architect had worked on 15 December.

| Step | When | Wall clock | Helpers | Usage recorded (tokens, tool uses, minutes) |
| --- | --- | --- | --- | --- |
| Design: D1 to D10, six spikes, 41 package briefs (architect a00, Fable) | 15 Dec, merged 16 Dec 00:12 | start not recorded | 1 | not recorded |
| Wave 1: toolchain and seam (01); draft pull request 46 | 00:12–01:18 | 1 h 6 min | 1 | not recorded |
| Wave 2: scenario harness, case runner, skeleton (02 to 04) | 01:18–02:39 | 1 h 21 min | 3 | not recorded |
| Wave 3: step definitions, calculations, network, look, emulator run (05 to 18, 33), in four batches; emulator round 1 | 02:39–08:19 | 5 h 40 min | 15 | not recorded |
| Wave 4: cells, engine, map, settings (19 to 22); the website's squash merge merged in; e1, time panel, search, map chrome (23 to 25); emulator rounds 2 and 3 | 08:19–12:00 | 3 h 41 min | 8 | not recorded |
| Wave 5: emulator device parts (32), sunshine at the crosshair, overlay, location (26 to 28), debug box, download, Offline maps (29 to 31) | 12:00–16:24 | 4 h 24 min | 7 | not recorded |
| Wave 6: closers by cause (e2, 34 to 39) and the CI speed-up (ci1); CI rounds 4 and 5 | 16:24–23:23 | 6 h 59 min | 8 | not recorded |
| Wave 7: package 40 on the emulator, rounds 1 to 4; CI rounds 6 to 9 | 23:23–17 Dec 06:06 | 6 h 43 min | 4 | 1.32 M, 1156, 271 min (rounds 1 to 4: 214 k/352/106, 382 k/249/58, 372 k/269/48, 353 k/286/59) |
| Wave 8: release (41, this package) beside package 40 round 5; CI round 10 | 06:10–07:18 | 1 h 8 min | 2 | not recorded (lost in a summary of the orchestrator's context) |
| Fresh review (8.2, Fable) beside the fast jobs' split (ci2); the review's fixes (rfix) beside package 40 rounds 6 and 7; CI rounds 11 to 14 and the three runs of `9d46c64` | 07:22–15:45 | 8 h 23 min | 5 | 1.32 M, 689, 218 min (review 79.7 k/110/20, ci2 195 k/49/29, rfix 303.5 k/265/93, 40 round 6 357 k/240/56, 40 round 7 383 k/25/21) |

To round 10's commit (`6a71c72`, 06:10 on 17 December) the run took about 31 hours of wall clock
with no pause for a usage limit, to the end of the three final runs (15:24) about 40 hours. Recorded: 1.32 M tokens and 1156 tool uses of package 40's four
rounds, and 1.32 M and 689 of the last step's five helpers. Not recorded: the orchestrator's own usage, the helpers of the design and of waves 1 to 6
(about 40 runs; the orchestrator's context of them was summarised), package 40's round 5 and
package 41 (lost in a summary), CI minutes. CI used 349 to
373 runner-minutes per full pull-request run in rounds 6 to 10, of which Android's jobs took 302
to 324. The session's worker process restarted at least twice during wave 7 (after package 40's
first delivery and while CI round 9 ran); the work resumed each time from the worktrees, the
progress record and CI's runs, and nothing was lost. Earlier restarts are in
`docs/generation/progress.md`; their number is not known.

## 3 The questions of phase 1, and your decisions during the run

Phase 1 covered both platforms; the questions were asked on 14 December about 21:10 and answered
by Q at 21:17 ("all answers a)"), go at 21:18. The website's report lists them in full.

| # | Question | Answer, as it applies to Android |
| --- | --- | --- |
| 1 | How to run web and Android | Two runs one after the other in one thread, web first; Android's helpers never read `web/`. |
| 2 | Pull requests | Android on `claude/android-generation` (pull request 46), stacked on the website's branch; retargeted to `main` after the website's merge. |
| 3 | Budget | No cap; at a usage limit stop at a consistent state and resume from the progress record. |
| 4 | Models for helpers | Changed by Q on 15 December 06:42: Opus 5.5 for helpers, Fable only for focused design work (Android's architect and the final fresh review). |
| 5 | Attribution | No attribution lines in commits; see section 9 for the pull request's footer. |
| 6 | Versions | Android `0.1.0`. |
| 7 | A further spec probe | None. |

During the run: on 16 December 22:04 you asked why CI takes so long and let the run decide
whether to speed it up now; package ci1 did, beside wave 6 (35.7 → 25.0 min, section 9). On 17
December 06:14 you chose "Accept about 25 min" on the card "How should Android CI close the gap
from 25 to 20 minutes?". On 17 December 21:09, after the pull request's review, you answered
"1a, 2a": W (section 4.1) by a change of POS-2 and the scenario, drafted apart from this pull
request (pull request 47), and AR (section 7) by keeping the harness as STEPS 5.4 says.

## 4 Contradictions, everyday gaps and conflicts

Defects of the harness or of the run's own files are no gaps of the spec; they are in sections 6
and 7. The website's report lists the contradictions and gaps that hold for every platform
(its 4.1 to 4.3); Android takes the same readings, through the decisions of
`docs/implementation-overview.md`. Below are those that are Android's own or that Android meets
differently.

### 4.1 W: a scenario the platform cannot meet (QA-2)

| # | Rules and scenario | Who meets it | What happens | Tests |
| --- | --- | --- | --- | --- |
| W | POS-2 with STEPS step 27 (`the device reports the position …`) and the scenario `my-location: A tap on the ready button with approximate access centres the map and shows the approximate notice` (`openspec/specs/my-location/spec.md`, line 322) | Every user who allows approximate access only. | With approximate access Android gives the app a coarse position, not the one the device reported: the scenario reports Grindelwald with an accuracy of 2 km and expects the map centre at Grindelwald within ±0.0001°; the emulator gave the app 46.630631° N, 8.054223° E in round 10, 0.0064° and 0.0128° away (the latitude lies on the platform's grid of 2000/111 000°). No app can centre there. The spec does not say that approximate positions are exact; the scenario assumes it. | Red on the emulator in rounds 6 to 10; red on the JVM since package 40's first round, whose model now coarsens approximate positions as the platform does (`JvmPositions`). Stays red (QA-2). Proposed: a tolerance of the platform's coarsening in this scenario (about 2 km), or a sentence in STEPS 4.8 on approximate access. |

### 4.2 Gaps a user meets in normal use

| # | Rules | Who meets it | Reading taken | Tests that pin it |
| --- | --- | --- | --- | --- |
| G1 | POS-2 "a withdrawn access, found … on return to the app", ANDROID-3 | Whoever withdraws location access in the system settings while Sunshine is in the background: Android ends the app's process, so the return is a new start, restored from the saved state. | At every start and return the app asks the platform for its access; without it there is no dot and no notice. | `my-location: An access withdrawn while the app was in the background removes the dot without a notice` and `… found at a tap …`: pass on the JVM's model, fail on the emulator, where the end of the process ends the instrumentation (design D9 gap 1). |
| G2 | POS-2 "It offers precise and approximate access", ANDROID-1 (Android 10) | Users of Android 10 and 11, whose permission dialog has no choice of precision. | The app asks for both precisions in one request on every version (decision A6); the platform shows what it can. | `platform-android: On Android 10 the request for location names precise and approximate access` (reads the app's request, rounds file group V). |
| G3 | VIEW-2 against FIND-1 and ANDROID-3 | Everyone who leaves Search with the keyboard shown: Android's habit is a first back that hides the keyboard. | One back leaves Search (decision A2). | `screens-and-navigation: The platform's back leaves Settings and Search as their back arrows do` |
| G4 | REG-5, ANDROID-2 | Users of Android 13 and newer at their first download. | The permission to notify is asked at each tap on `Download visible area` while it is not granted, and the download does not wait (decision A5). | `platform-android: On Android 13 the permission to notify is asked only when a download starts`; `offline-regions: Without the permission to notify the region downloads anyway` |
| G5 | REG-4 against TERR-4 | Whoever downloads a region and then goes offline at its edge. | The elevation tiles of design D9 gap 5 (decision A17); REG-3's ±2 % estimate is checked for map tiles, and for elevation tiles it rests on this list. | `offline-regions: The line gives the size, the tile counts and the minutes of a small area` and its sibling |
| G6 | ANDROID-3 "resumes after … the device restarts", REG-5 | Whoever restarts the phone during a download. | WorkManager resumes the work after a boot (`RECEIVE_BOOT_COMPLETED` is in the manifest); the scenarios drive the restart inside the process (D9 gap 1). | `platform-android` scenarios with steps 60 and 219 pass on the emulator by this model; a real restart is shown by nothing (section 6). |
| G7 | LOOK-1 with LOOK-5 | Whoever deletes a region. | The destructive button's text is the red `Here` (#D42A20). | `offline-regions` delete scenarios (REG-6) |
| G8 | TIME-* with ANDROID-3 (the platform's date dialog, decision 8) | Whoever picks a date with the phone turned to landscape on a small window. | Material 3's date dialog shows only two rows of the month there; days of the hidden rows are reached through its text input (the pencil). Seen in the harness's self-test on the emulator (rounds file, group AP), which uses the same component; not checked in the app by a scenario. | None in landscape: no scenario of the specs picks a date in landscape. A manual check on a phone would show it. |

### 4.3 Gaps of `openspec/STEPS.md` that shaped Android's tests

- **Step 27 under approximate access** (W): STEPS does not say what the app receives.
- **Step 26 on the emulator:** withdrawing a permission that the app holds ends its process, and
  with it any instrumentation; STEPS 4.8 does not list step 26 among the steps the emulator cannot
  perform. Its two scenarios fail on the emulator by design D9 gap 1.
- **Step 203 on the emulator:** the emulator's compass is set only from its console on the host
  (`adb emu sensor set`), which an instrumentation cannot reach (`EmuPositions`). The scenario
  `my-location: A reported heading shows no direction at the dot` fails on the emulator and passes
  on the JVM.
- **Step 209** (an update with a higher version code) cannot be installed under the running
  instrumentation; its self-test keeps a documented fall-back (D9 gap 1).
- **Step 124** measures visible bounds; on pages taller than the window the run measures in the
  page's content (the reading of checker c8, package 37).
- **4.1's default window** is 400 × 850 dp; on the emulator profile `default` it is 800 × 1700 px
  at 320 dpi, and `@window-…` scenarios get their size by `wm size`, with the default profile's
  insets (D9 gap 9).

### 4.4 Readings of the design and of the packages

Design D9 (each also in the design): gap 1, process end and restart in the process; gap 2,
connectivity simulated at the seam on the emulator; gap 3, the emulator's CI through the draft pull
request; gap 4, Maven Central's `429` (Google's mirror first); gap 5, a region's elevation tiles;
gap 6, the tile store's layout; gap 7, lock files pin versions, not checksums; gap 8, GEN-9 cannot
run the emulator locally; gap 9, window sizes by `wm size`; gap 10, steps no Android scenario
uses still get definitions and self-tests.

Readings of the packages (`/home/user/deliveries/android-notes.md` held them during the run; the
code is the truth):

- Cases (03): `points` only for the kinds elevation, height-bound and wgs84-to-lv95; an overlay
  check that finds no cell fails the case; offsets written `UTC+01` or `UTC+1:00` are read.
- Back on the map finishes the activity: ANDROID-3 wins over design D8 4's "task to the
  background" (10). On Android 37 the platform itself finishes the root activity on back; the JVM's
  model follows it (40, round 3).
- Map readings (13): a floating element's shadow, 8 pt beyond its box, is not map; the sun line
  is left out as its segment ±5 pt; a launch is an activity created without saved state; a cold
  run's tiles are elevation requests plus stored tiles read.
- Network (17): a request while offline fails at once without being sent; a 429 is passed back,
  not sent again; a 304 counts as a tile from storage in the debug box.
- A stored view beyond the latitude limit is clamped (EARTH-2), as on the website (21).
- The emulator's own (32, 40): step 213 refuses the foreground job by failing the app's
  `startForegroundService` as Android 12 and newer fail it in the background (risk R6's fall-back,
  the default since package 40's fifth round; the app op `START_FOREGROUND ignore` was no failed
  start, rounds file group AJ); step 259 fails
  when no file holds the data; step 212 asks `pm path` as the shell; step 244 checks the ongoing
  flag; split screen through the shell's `WMShell splitscreen`; the timing scenarios wait up to
  15 s for an idle device before they measure, and never fail on that wait.

### 4.5 Scenario corrections, added cases and missing steps

- **No conflict of QA-2 but W.**
- **Nothing under `openspec/specs/`, `openspec/STEPS.md` or `spec/` changed** during the Android
  run (`git diff` from `a2e9d09`, the commit before the Android change, is empty there). The
  self-test's own scenarios under `android/harness/src/main/assets/selftest/` were corrected where
  they asked the harness for something the platform does not do; each correction is in
  `docs/generation/android-emulator-rounds.md`.
- **No case added** in `spec/extra-cases/`; **no step added** to STEPS.md: the design found none
  missing, and no package reported one. 232 Android steps have definitions, every one run on the
  emulator by the self-test (`--complete`).

## 5 Decisions a user could notice

All are in `docs/implementation-overview.md`, "Decisions a user could notice": the website's 36
with a column that says how Android follows each one, and Android's own A1 to A20. The most visible
on Android:

- Material 3's date picker and 24-hour time picker (decision 8), dialogs, switches and sliders
  (A1); no colours from the wallpaper.
- Back: one back leaves any page or dialog; on the map it ends the activity, so the next start is a
  launch (A2). Edge to edge (A3). No splash of the app's own (A9); a placeholder icon (A10).
- The notification permission is asked at the download, never at the start (A5); the download
  notification (A7).
- Location: both precisions in one request; the switched-off notice opens the location settings
  (decision 25, A6).
- Tiles are stored on the device, so a later launch uses them (decision 24); a tile still loading
  may show a lower zoom's tile enlarged (decision 23, A12).

**Binding decisions of earlier generations that Android does not follow** (GEN-3; design D8 says
the website's decisions bind Android where the platform does not differ). Each is a difference of
the platform, recorded in the column: 1 (the version, ANDROID-1), 8 (Material's pickers,
ANDROID-3), 10 (no keys of its own; the map's actions instead), 13 (the compute threads), 20 (the
panel at large text in dp), 21 (no slowed notice: STATE-2 gives it to the website), 24 (the memory
bounds and the tiles on the device: NETW-5 and KEEP for apps), 25 (the switched-off notice: the app
sees the switch), 33 (no focus ring: no keyboard focus) and 36 (the platform's tracing tools).

## 6 Checks not run, builds not made, tests thought wrong

**Checks the run could not make**

- **The emulator, here.** This machine has no KVM, so every emulator scenario, the self-test on the
  emulator, the device profiles and the timing tests run in CI only (design D9 gap 8). Locally the
  JVM run, the cases, the unit tests, the builds, Lint and Licensee run; `verify-local.sh` says so
  in a note.
- **Steps CI cannot perform:** step 26 (withdrawing a granted permission ends the process and the
  instrumentation: 2 scenarios), step 203 (the emulator's compass: 1 scenario, and in the self-test
  203 ×2 and 235), step 209 (an update with a higher version code), and a real process end and
  device restart, which steps 54, 58 to 61, 219 and 254 model inside the process (D9 gap 1). Each
  is a check for you on a device (section 8).
- **What no test shows:** the delivered app with its real platform doing more than starting (every
  emulator scenario runs the APK under the harness's application; since the review, the job
  `Android: cases on the emulator` ends by installing the delivered APK, turning the emulator's
  network off and starting it by its launcher intent: `android/scripts/app-start.mjs` checks that
  the process lives, no crash or ANR is logged and the map screen is shown; on the JVM,
  `AppStartTest` starts it offline); validated internet from the platform (the scenarios use the
  harness's connectivity, D9 gap 2); WorkManager with its real constraints, delays and resumption
  (the emulator drives it in test mode); the platform's own refusal of a foreground job (step 213
  injects it); `OkHttpEngine` against a real server; real positions from GPS and the fused provider;
  a real compass; a real restart after which the platform resumes the download; installing from a store,
  signing and updating over an earlier install; the live servers (QA-6 keeps them out of tests);
  Android 11 and 14 to 36 (the profiles are 10, 12, 13 and 37); devices of other sizes than the
  default profile's (D9 gap 9); the 6 hours a day that Android gives a data-sync foreground job
  (risk R11).
- **The manual checks:** 30 of the 50 in `docs/manual-checks.md` name Android: the reference
  phone, the device budgets of BUDGET-2 to BUDGET-6, the native and Material controls, motion, the
  debug switches and the tape's fling. How to run each: `android/README.md`, "The manual checks".
  Three cannot be run as written, because the app writes no timing records of its own (decision
  36: no trace sections, a build that is not profileable) and has no way to fill saved places:
  the sun position within 5 ms (shorter than a frame; CI's timing job checks it on the emulator),
  a tape step's colour within 100 ms of its state (when the state is known is inside the app), and
  the matching of 20 000 saved places within 50 ms (a unit test measures it). Three more are read
  as upper bounds, from an input to the frame that shows the result. A later change could add
  trace sections for these quantities.
- **Builds CI could not make:** none for Android.

**The models of the JVM run** (STEPS 4.8; each documented beside its code in
`android/app/src/test/kotlin/sunshine/jvm/device/` and `android/harness/`): the location permission
dialog of Android 37 with its choices and a remembered refusal; the location switch and the
platform's positions, coarsened under approximate access as the platform does; validated internet
through Robolectric's `ConnectivityManager`; the system bars with gesture navigation (status 24 dp,
navigation 48 dp), rotation and window changes as configuration changes; the end of the process
(the graph dropped, the saved state parcelled or dropped), the recent apps and a force stop; the
job scheduler's constraints through WorkManager's test driver (its delays and back-off are not
modelled); the clearing of the cache; the settings and the browser that the app opens (recorded in
order); the screen turning off; the on-screen keyboard; the touch slop of 8 dp; back on the root
activity finishing it as Android 37 does; the screenshot composed from each window's own drawing
with its position and dimming (spike S6); the cores of the host machine, where the emulator has 2.
The emulator's run is the report; a model counts only as far as it is right (risk R3).

**The fresh review's findings and their state** (task 8.2)

A reviewer with a fresh context (Fable, 22 min, 17 December 07:25 to 07:47 UTC) checked `7e304d3`
against the spec: the code, the harness, the case runner, the report checks, CI round 10's
artifacts, and its own runs (`unit` three times, `cases`, the ref-60 headline, the capabilities
my-location, privacy, platform-android and data-sources, the APK with `aapt2` and `apksigner`, the
trust check), with a logging proxy in front of the test JVMs. It found nothing against the case
runner and its tolerances, the scenario runner (no retry; the first failure ends a scenario), the
report writer and checks, the CI wiring, the permissions, the APK's identity and version, the
backup rules of tiles, places and regions, or the dependencies. The `ref-60` headline is the app's
own code (decoder, engine, Compose UI), not the case runner's.

| Id | Kind | Finding | State |
| --- | --- | --- | --- |
| A-R1 | QA-6 | `AppStartTest` started the real platform online and sent 16 requests to OpenTopoMap and 4 to Mapterhorn on every unit run; `android/README.md` said no unit test reads the network. | Fixed in `f51a819`: the test starts offline and fails on any request the guard refused; a Java agent (`android/testguard/`) in every test JVM of every module refuses any host that is not loopback, before the name lookup; `NetworkGuardTest` in core, harness and app shows the refusal. Raw NIO channels are not covered (none in the code; the README says so). |
| A-R2 | stability | `ElevationStoreTest.closeReleases…` failed 1 of 2 runs: `close()` set its flag outside the lock, so a waiting calculation could get a missing tile as null. | Fixed in `ec2b7c5` (the app's code: close and the answers to the open tiles in one locked step); the new test failed before and passed 1000 rounds. |
| A-R3 | privacy | The last view, which can be the user's position, was stored with the settings, which backups and device transfers copy (PRIN-5, PRIVACY-2 against PRIVACY-3). | Fixed in `73bcba7`: the last view, the details state and the hint state are in `local.xml`, which no backup rule includes; decision A21 records the reading. |
| A-R4 | harness | Step 157's default tolerance was half a pixel where that is wider than STEPS 3.8's 0.0001°. | Fixed in `44a6443`: 0.0001° at every zoom; a self-test scenario at zoom 9 fails with the old step; the 15 JVM scenarios with step 157 pass before and after. |
| A-R5 | risk, documents | The delivered app with its real platform ran on no device; the report did not name connectivity, WorkManager in test mode or the injected refusal. | Partly fixed in `050721b`: CI starts the delivered APK offline on the emulator (`app-start.mjs`). The rest is listed above under "What no test shows" and is for you on a phone (section 8). |
| A-R6 | documents | This report said step 213 refuses by `appops`. | Fixed in this report (section 4.4). |
| A-R7 | classification | W is a gap between the scenario and the platform; steps 26 and 203 are harness limits; none is a conflict with the spec, so GEN-15's first point is not met by 4 scenarios. | Taken: section 1 says so in these words. |
| A-R8 | behaviour | `LocationState` drops a position less than 1000 ms after the last. | Kept: POS-5 asks for positions "at most once per second"; a shorter margin would break it. |
| A-R9 | minor | The User-Agent's version was a literal; overview row A6 did not match the code; step 205 reads an app constant. | Fixed in `36aacf9` (the version from `:app`'s build; A6 corrected). Step 205 reads the platform's own location requests (Robolectric on the JVM, `dumpsys location` on the emulator), as STEPS row 205 says: no change. |
| A-R10 | behaviour | After Back and a launch in the same process the location button kept WAITING, the old dot and a notice (STATE-3). | Fixed in `968765e`: `LocationState.launch()`, called with the camera's; a unit test. |

**The automated review of the pull request** (GitHub's Copilot, after the pull request was marked
ready: 17 December 15:42 UTC on `a232d26`, C-R1 to C-R4; 16:07 UTC on `4881a68`, C-R5; 17:09 UTC
on `d96374a`, C-R6; 17:41 UTC on `53e7976`, C-R7 and C-R8; 21:27 UTC on `74d08f2`, C-R9 to C-R12;
22:18 UTC on `d2cb53d`, C-R13 and C-R14, which its overview named without an inline comment, C-R14
also in two earlier overviews; 23:27 UTC on `071710c`, C-R15 to C-R19): nineteen findings, eighteen
taken and C-R19 checked and found not to be a defect. Each fix has a test that failed before it
and passes after it. The overviews also asked a person to look at points that need no
change: package briefs that differ from the spec (light only, LOOK-1; a selected time that does
not follow the clock, INFO-4), where the app follows the spec, as GEN-1 says and the scenarios
show; and the platform's behaviour on a real phone, which A-R5 lists.

| Id | Kind | Finding | State |
| --- | --- | --- | --- |
| C-R1 | robustness | The elevation decoder decoded a tile's pixels before it checked the size, so a small file whose header claims a large size could fill the heap (TERR-1). | Fixed in `7bc8730`: the size is read from the header first. The test's file claims 8192 × 8192 px; before the fix its decode allocated 268 MB, after it less than 16 MiB. |
| C-R2 | robustness | The same for map tiles, whose size was not checked at all. | Fixed in `7bc8730`: a map tile of another size than SRC-1's 256 px is unreadable (NETW-6), read from the header. No scenario serves a map tile of another size. |
| C-R3 | behaviour | A start without saved state in a process that outlived its activity (removed from the recent apps while a download runs) kept the router's page and dialog, so this launch showed `Settings` instead of the map (ANDROID-3, VIEW-5). | Fixed in `47afdfa`: a launch puts the router on the map before a notification's route; a unit test. The JVM scenarios of screens-and-navigation and platform-android pass. |
| C-R4 | tests | The unit tests' vocabulary helper read node's whole output before its 60 s wait began, so a stalled node blocked the tests instead of failing them. | Fixed in `9d54065` (test code only): the output goes to a file, so the wait runs at once. |
| C-R5 | behaviour | A region added after the newest region was removed got the removed region's id (`MAX(id) + 1`), so the list hid it as removed until the next start, and a late download answer for the removed region could mark the new region's tile done (REG-3, REG-6). | Fixed in `a635ff5`: the table `region` takes `AUTOINCREMENT` in the app and in the harness's `StoredFormats` (a trust-critical file), the database gives the id, and the harness's next id follows `sqlite_sequence`. The app is not released, so no stored database needs a change. The JVM scenarios of offline-regions and storage pass. |
| C-R6 | behaviour | A kept tile's read took its row and its body without the tile's lock that writes and removals hold, so a download that kept a newer answer between the two could pair the new body with the old validators, or have the read drop the 404 row it had just kept as a row without its file (REG-1, NETW-5). | Fixed in `fe6edbb`: the read holds the tile's lock from its row to its body (the lock order of writes is kept). Two unit tests let a write come between the row and the body; both failed before (v2's body with v1's `ETag`; the 404 row gone) and pass after. The JVM scenarios of offline-regions and storage pass. |
| C-R7 | tooling | `run.mjs`'s lock of the worktree was created empty before its holder was written, so a second command could read it empty, take it for an ended command's lock, remove it and run Gradle beside the first; and a command that had read an ended holder could remove a lock that another command took meanwhile. | Fixed in `881ba53`: the holder's line is written to a file of its own, which becomes the lock by a hard link made only where none is (atomic); an ended holder's lock is removed under a guard and only where it still holds that holder. A new script test runs five commands at once, 40 takes each, and half of its rounds start from an ended command's lock: before the fix 4 of 5 commands found another holder, after it none (3 runs; also 6 commands × 300 takes, 3 runs). |
| C-R8 | behaviour | A region download kept and counted any 200 without decoding it, so an unreadable answer completed its tile and the region could be complete with tiles that are no use offline; NETW-6 makes an unreadable answer a failure. (Copilot's overview had named it in an earlier review, without an inline comment.) | Fixed in `9502f7b`: the downloader keeps a 200 only where its body decodes, with the same decoders that browsing uses (the map tile's 256 px image; TERR-1's elevation tile), else the tile is a failure, asked for again after NETW-8's waits. A unit test failed before (the region completed) and passes after; the download work's test now serves tiles that decode. The JVM scenarios of offline-regions, network-etiquette, storage and platform-android pass. |
| C-R9 | harness | The wait for idle fired due timers of S without reading the step's deadline, so a timer that scheduled itself again at S kept it firing: the scenario hung instead of failing at its limit (STEPS 5.5). | Fixed in `d724247`: the wait checks the deadline after each fire. A new self-test proof taps a timer that repeats at delay 0: before the fix the base feature hung (killed after 240 s), after it the proof fails at step 2 with "a timer of S is due" within its 10 s limit, as its `fails with` line expects. |
| C-R10 | behaviour | Memory gave an elevation tile whatever its age: an expired tile, one used offline, or one used after a failed request was not revalidated online, nor asked for again when its need changed or the network returned (NETW-5, NETW-8). | Fixed in `42f670b`: each tile in memory keeps the instant its freshness ends (`freshUntilMs`, the rule of `isFresh`); online, one past it whose request has not failed since its need last changed is decided again as storage decides it. Three unit tests failed before and pass after. |
| C-R11 | behaviour | Memory showed a map tile whatever its age: a needed tile past its freshness was not revalidated, and a tile shown offline was not revalidated when the network returned (NETW-5). | Fixed in `fd8ddee`: each map tile in memory keeps the instant its freshness ends; a needed one past it is revalidated while its image stays shown, also when the network returns. A new unit test failed before and passes after; `offlineAKeptTileIsShownWhateverItsAgeAndAMissingOneFailsWithoutARequest` asserted that the expired kept tile is not asked for after the network returns, which contradicts NETW-5: it now asserts its revalidation. |
| C-R12 | behaviour | A failed request behind a kept map tile counted as a success, so it reset the failures and was never repeated while the tile, expired, was still needed (NETW-8). | Fixed in `fd8ddee`: the failure counts, the kept tile stays shown, and the request is repeated after NETW-8's growing waits until a 304 or 200 makes it fresh. `onAFailureAKeptTileIsShownWhateverItsAge` asserted a single request in 5 min, which contradicts NETW-8; it now asserts the growing waits (1, 2, 4, 8 s), the validator on each request and no request once a 304 made it fresh. With C-R9 to C-R12 fixed, the whole JVM suite ran locally (959 of 960, W alone), and so did the JVM's self-test (as expected) and every unit test (1377). |
| C-R13 | behaviour | Removing a region raced with its download's work on the four io threads. A record of the region read before the removal and heard after it put the region back in the list, where its download tried for ever to read the missing records and kept the newer regions waiting; a tile's lookup that claimed the tile after the removal had released the region's claims left that claim, so the tile, once stored, was never trimmed (REG-6, REG-7); and the removal of the last incomplete region ended the platform's work at once, so a removal that failed put the region back without a download (REG-5). | Fixed in `55c4410`: a removed id stays removed (ids are never reused, C-R5), a lookup that finds its region gone releases its claims again, and the work does not end while a removal is written. Three unit tests, which run the test's io work and results in orders that the pool allows, failed before and pass after. |
| C-R14 | behaviour | The date chip read the clock without observing it, so with the app in front across New Year it kept the old year's choice (INFO-4: the year only if it is not the current year) until something else drew it again. | Fixed in `df1265c`: the selection holds the current year in the app's zone, read at each return to the front and again by a timer on the app's clock at the next New Year while the app is in front. A panel test (a date of 2026 selected at 23:59 on 31 December 2025, then New Year) failed before and passes after; unit tests of the year's timer and of the core's year functions. With C-R13 and C-R14 fixed, the whole JVM suite ran locally (959 of 960, W alone), and so did the JVM's self-test (as expected) and every unit test (1385). |
| C-R15 | behaviour | A 304 refreshed whichever answer the index held when it was handled, so when a region's request kept a newer answer while browsing revalidated the older one, the newer body took the older one's validators and counted as fresh (NETW-5). | Fixed in `f9094d3`: `TileStore.refresh` takes the validators that were sent and changes the kept answer only while it still has them; map and elevation tiles pass what they sent. A unit test (v1 revalidated, v2 kept meanwhile, then v1's 304) failed before and passes after. |
| C-R16 | behaviour | An index of the tiles built again from the files (D9 gap 6) had no claims, so a complete region's tiles counted as browsed tiles and were trimmed or cleared, while the region still showed as complete (REG-7). | Fixed in `f9094d3`: the rebuild inserts the claims of every region's done tiles, which `Regions.doneTiles` reads; the graph builds the regions right after the tiles, so nothing opens the index before. A region's tile known not to be published has no file, so it stays unknown after a rebuild and is asked for again online. Two unit tests (the store alone, and through the regions' done tiles) failed before and pass after. |
| C-R17 | behaviour | On a device with two cores the app has one compute thread, which a job of the background day could hold, so a newly selected step waited for it, also through a slow elevation tile (OVL-7: the day does not slow the selected time). | Fixed in `a6f2228`: a selected job also starts when only background jobs hold the threads, which happens only with one thread, and the compute pool has one thread more for it. A unit test of the queue and one of the real pool failed before and pass after; a test that needs a job left waiting now holds every thread of the larger pool first, with its assertions unchanged. |
| C-R18 | behaviour | The saved matches took the nearest 20 before merging places of the same name, so many near map objects of one name could fill them and keep farther matches off the list (FIND-4: sorted by distance, the same name within the distance made one, at most 10). | Fixed in `a05959b`: more of the nearest are taken until the merged ones fill the list or no match is left (merging a list's start gives the start of the whole list merged). A unit test (25 objects named Hotel within 30 m, 12 other hotels farther away) failed before and passes after. |
| C-R19 | none | The review took OkHttp's `responseHeadersStart` for an event before the headers are read, so the inactivity timer of NETW-6 would restart without data. | Not a defect: in OkHttp 5.5.1, the version the app pins, `CallServerInterceptor` reads the headers and only then tells `responseHeadersStart`, so the first byte is told when the headers have arrived. A unit test pins it (headers after 1 s: the first byte is told after that second). With C-R15 to C-R18 fixed, the whole JVM suite ran locally (959 of 960, W alone), and so did the JVM's self-test (as expected) and every unit test (1392). |

**Tests the run thinks weak or wrong** (none is wrong against the spec; all stay as written)

- `AppStartTest` sent real tile requests (review A-R1, fixed): it now starts offline, and every
  test JVM refuses any host that is not loopback (`android/testguard/`), so QA-6 is held by a check.
  Its corner pixel with a map tile's colour in package 29's run was such a live answer.
- W's scenario (section 4.1) expects an exactness that Android does not give.
- The self-test's documented fall-backs (step 27 without an accuracy, 203, 209) prove less on the
  emulator than on the JVM; they are listed with the self-test's results in section 7.

## 7 Stability, timing, failures that came and went

**How stability was shown**

| Round | Run | Commit | Wall clock | Emulator (of 1200) | Cases | Timing (of 25) | Self-test on the emulator (of 601; 603 from round 13) | JVM (of 960) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | 49846856347 | `d994fab` | 35.7 min | 1089 | 96 | – | 522 | 944 of 959 |
| 5 | 49899392274 | `986c060` | 35.1 min | not totalled (read by capability by packages 35, 36, 39) | 96 | – | – | – |
| 6 | 49932250183 | `2e68903` | 25.0 min | 1180 | 96 | 24 | 574 | 960 |
| 7 | 49954235170 | `b9b862e` | 24.9 min | 1184 | 96 | 23 | 580 | 959 |
| 8 | 49966941110 | `71ee871` | 24.0 min | 1192 | 96 | 23 | 579 | 959 |
| 9 | 49977385866 | `3c97b18` | 26.5 min | 1192 | 96 | 25 | 583 | 959 |
| 10 | 49989691712 | `6a71c72` | 24.4 min | 1196 | 96 | 25 | 586 | 959 |
| 11 | 50000131493 | `7e304d3` | 27.9 min | 1195 | 96 | 25 | 590 | 959 |
| 12 | 50021376888 | `c8d531a` | 26.0 min | 1195 | 96 | 25 | 591 | 959 |
| 13 | 50039687485 | `38e78e5` | 26.7 min | 1194 | 96 | 25 | 590 | 959, and 3 of the JVM's self-test (AQ) |
| 14 | 50059357679 | `3533052` | 29.4 min | 1196 | 96 | 25 | 595 | 959; its second run found AS in a unit test and was cancelled by the fix's push |
| Final 1 | 50068221377, attempt 1 | `9d46c64` | 36.9 min | 1136 of the 1141 that ran (shard 9 cut, AT) | 96 | 25 | 595 | 959 |
| Final 2 | attempt 2 | same | 25.9 min | 1196 | 96 | 25 | 594 (AR) | 959 |
| Final 3 | attempt 3 | same | 26.4 min | 1195 (AN) | 96 | 25 | 594 (AU) | 959 |
| Review 1 | 50094670073 | `4881a68` (C-R1 to C-R4) | cancelled after 24.3 min by the next push | 1132 of the 1148 that ran (12 lost to the cancellation) | 96 | 25 | 594 (AG) | 959 |
| Review 2 | 50099401462 | `f71a3b1` (C-R5) | 25.1 min | 1119 of the 1123 that ran (shard 13 lost, AW) | 96 | 25 | 593 (AG, and step 97) | 959, and one unit test (AV) |
| Review 3 | 50107561737 | `d96374a` (AV's fix) | 27.0 min | 1196 | 96 | 25 | 594 (AR) | 959; the unit tests pass |
| Review 4 | 50114698400 | `53e7976` (C-R6) | cancelled after 28.7 min by the next push | 1188 of the 1192 that ran (8 lost to the cancellation) | 96 | 25 | 595 | 959 |
| Review 5 | 50120432274 | `e20a8a6` (C-R7, C-R8) | 25.5 min | 1195 (AX) | 96 | 25 | 594 (AG) | 959 |
| Review 6 | 50126392998 | `c23c75f` (AX's fix) | 28.6 min | 1194 (AY, AZ) | 96 | 25 | 595 | 959 |
| Review 7 | 50132710032 | `986016b` (AY's and AZ's fixes) | 29.0 min | 1196 | 96 | 25 | 595 | 959 |
| Review 8 | 50139340189 | `591fa3b` (the report only) | 28.3 min | 1196 | 96 | 25 | 594 (AH) | 959 |
| Review 9 | 50160218774 | `74d08f2` (AR's decision: D5.4 and the harness proof) | 34.5 min (the runners shared with pull request 47's checks) | 1196 | 96 | 25 | 594 (AG); the harness proof passed | 959 |
| Review 10 | 50169011853 | `d2cb53d` (C-R9 to C-R12) | 27.9 min | 1196 | 96 | 25 | 595 of 604 (AG); C-R9's new harness proof as expected | 959 |
| Review 11 | 50180740313 | `071710c` (C-R13, C-R14) | 27.7 min | 1196 | 96 | 25 | 595 of 604 (AG) | 959 |

Rounds 1 to 3 (the gates of waves 3 to 5: round 1 on `99ea703`, run 49773534262 on `c32f496`, run
49793275325 on `8cd533e`) ran before the app was whole and built the emulator run itself. Round 10
ran with the shards' weights of rounds 4 to 8; this package measured them again from rounds 4 to
10 (`b7d8e9d`): rounds 9 and 10's own durations spread the 13 emulator shards 9.6 to 14.1 min and
10.6 to 14.4 min. At a runner's speed of 1 the spread was 1.06 and 1.05; most of it is the
runners' speed (0.82 to 1.18), which no weights fix. The new weights spread rounds 9 and 10's
times 11.4 to 12.6 and 11.9 to 12.9 min a shard, the JVM's two shards 12.2 and 10.0 min (by
round 10's times; 14.4 and 7.8 before), the self-test's four parts 11.1 to 12.0 min.

`BASE_REF=origin/main ./scripts/verify-local.sh` on a fresh clone of `9d46c64` (17 December, after
`pnpm install --frozen-lockfile`, 13:50 to 15:03 UTC, 72.7 min): 32 of 34 steps passed. The 2 red
are `run.mjs scenarios` and `verify-jvm-report.mjs`, both on W alone (959 of 960); the website's
two scenarios of Firefox and WebKit are noted, not failed (D9 gap 2), and the emulator runs in CI
only (D7). The same check on `38e78e5` (round 13) passed 31 of 34; its third red was AQ.

**How the timing tests give the same verdict every run.** The 25 timing scenarios run in their own
serial job, `Android: timing on the emulator (BUDGET-2)`, on its own emulator of the default
profile, with the APK that CI built. A measurement is the median of 5 after 2 that do not count;
only budgets of 20 ms or less, ratios and tile counts are checked (BUDGET-2), the rest are manual
checks. Since round 8 each timing scenario first waits up to 15 s for the platform's broadcasts to
be idle and for the CPU to be at most a quarter busy over one second; the wait never fails a
scenario (rounds file, group N). Verdicts: 24, 23, 23, 25, 25 of 25 in rounds 6 to 10. The
failures were real and fixed: the horizon with its far tiles unavailable took 1.57 times the
complete one (round 6, limit 1.1: failed tiles are answered from memory and rays cross runs
without data, group Y); the whole day over flat terrain reached the real limit of 300 s on the
emulator's single compute thread (rounds 7 and 8: the second upwind cut from the tiles' highest
height, group AD; 183.8 s in round 10); the sun events took 5 ms (round 7: events by transits and
root finding, group AC); the night overlay at zoom 11 measured 28.3 ms while the device was still
busy after the install (round 8: the wait above, group N).

**Failures that came and went** (emulator; letters are the groups of
`docs/generation/android-emulator-rounds.md`, where each cause and fix is written up)

| Group | Cause | Rounds failed | Fixed for round |
| --- | --- | --- | --- |
| P, P2, P3 | The emulator's positions stamped with real elapsed time, so the platform's 1-second interval dropped some; then a stamp ahead of the device's clock | 6; 7 (P3) | 7; 8 |
| Q | Google Play's location warning over the app | 6 | 7 |
| R, R2 | Stale dialog elements; Android 37's upgrade dialog | 6 | 7 |
| S | The tree read a paused activity behind the permission dialog; later a start read the splash window | 6; 9 | 7; 10 |
| T, T2, T3, P | Split screen: entering it, the divider, a second share, then the chips' row in a low panel (an app fix) | 6 to 9 | 10 |
| U | Free windows by the launcher's intent | 6 | 7 |
| V | Step 256 on Android 10 and 11 | 6 | 7 |
| Y, AC, AD, N | Timing, as above | 6 to 8 | 7 to 9 |
| Z | Step 239's shot after every frame did not exist on the emulator | 6 to 9 | 10 |
| AA | A key to a text field while Gboard held stale text | 7 | 8 |
| AB | The storage pause did not follow every change of the low-storage state | 7 | 8 |
| R (round 9) | A rotation not taken back after a window change | 9 | 10 |
| AL | Step 92: a rotation left over from the scenario before, and the list of years scrolled the wrong way in landscape | 11 | 12 |
| AM | Self-test 205: a reset removed a task that still held the permission dialog, and the platform then ended the new instrumentation's process | 11, 12 | 13 (passed in 13 and 14; its two attempts are used) |
| AN | The horizon at 85° S near STEPS 5.5's 60 s: the device still booting at its part's first scenario, and each tile written before the calculation went on (the spec asks for 3216 tiles there); after the two fixes the scenario took 51, 60, 84 and 98 s on the emulator in the last four runs, and step 52 failed again in the third final run | 12, 13; final 3 | reported after its two attempts (GEN-15) |
| AO | A test tile padded to 40 MiB decoded in full (minutes) | 13 | 14 |
| AP | Step 92's month buttons in landscape (a new self-test scenario) | 13 | 14 |
| AQ | The stub read the last view and the hint from the old file after the review's fix A-R3 | 13 | 14 |
| AR | The harness proof saw two answers due at one instant handled in another order (`log A:200 B:200 A-work`). Cause: the idle wait fires the next due answer before it reads the app's work in progress, so the second answer can come while the computation that the first one started still runs. STEPS 5.4 asks only that such answers arrive in the order of sending, each complete before the next, which the harness does; design D5.4 ("each followed by a wait for idle") and the proof say more. A fix was tried and not kept: with the wait as D5.4 says the proof passed, but the tile-heavy scenarios got 2 to 4 times slower on the JVM (the southern limit 5.9 → 22.4 s), which would fail AN on the emulator every run. You decided on 17 December to keep the harness as STEPS 5.4 says (section 8) | 12; final 2; review 3 | `81fe59e`: the proof and D5.4 follow STEPS 5.4; the proof passed on the JVM |
| AS | A JVM unit test, not the emulator: at the test's end the shut pools refused the task that keeps answered elevation tiles (AN's change to the store); a test now shows it | 14, its second run | 15 |
| AT | A slow runner: in the first final run one shard's emulator booted in 211 s (21 to 48 s on every other runner) and each of its scenarios took 5 to 10 times as long as in round 14; the job reached its limit of 30 min after 17 of its 76 scenarios, and one of them (the swatch of unknown on Fog) exceeded step 79's 60 s for the app to become idle. Nothing in the code; nothing to fix but a runner | final 1 | not a fix: final runs 2 and 3 (section 7) |
| AG, AH | Self-test 81 (a dialog's back key) and 45 (the rotation at a return): two attempts each (rounds 3 and 5, 4 and 5), then reported; 45 passed in rounds 13 and 14 after AL's rotation fix, and in every run after them until review 8, where the display again stayed in portrait at the return (the logcat as in round 11); 81 passed in round 14 and the three final runs. 81 runs against the harness's stub, which the review's fixes do not touch. In review 2 also step 97 (`the user chooses {text} for {text}`: the choice dialog stayed shown), once, also against the stub | 6 to 13; reviews 1, 2, 5, 9, 10, 11 (AG) and 8 (AH) | reported |
| AV | A JVM unit test, not the app: `PointUiTest` waited for the point's periods with `compose.waitUntil`, which did not run the main looper's messages, so a job's result posted after the screen had settled stayed queued for the whole 10 s. Seen once in CI; with one compute thread (`-XX:ActiveProcessorCount=2`) it failed in each of 5 local runs, because the altitude job then runs first and the periods arrive after the last frame | review 2 | `2995ec0`: the wait runs the looper itself; passed 3 local runs at 1 and 2 cores, and CI's unit jobs in review 3 |
| AW | Shard 13's runner could not install the emulator: `sdkmanager` read a damaged download (`Error reading Zip content`), so its 77 scenarios did not run. Nothing in the code | review 2 | not a fix: the next run installs it again |
| AX | `platform-android: The overlay's day is computed while the app is in the background` failed at step 152 (`no strip step is not computed`): no `#time-tape-strip` on the screen. The platform destroyed the app's stopped activity 2 s after the home key while the process lived; the logcat shows no back, no end of the process and no reason (most likely Android's release of the stopped activities of a process whose heap is over three quarters full; not confirmed). The harness's return (step 56) then did nothing, because it took a missing activity for nothing to bring back, where the launcher's start creates the activity again from the state that the platform kept. The scenario passed in the 17 runs before | review 5 | `27d7dd3`: the return starts the activity in that case too; the scenario passed in reviews 6 and 7, which proves little, as the destruction is rare |
| AY | `my-location: A tap after the user refused for good in the dialog shows the notice` failed at step 31: the dialog came again at the second tap. Android's first dialog has no button to refuse for good, so the harness sets the platform's user-fixed flag itself; it did so right after its tap, and on the busy device the dialog recorded its own answer 50 ms later (logcat), which cleared that flag (the second request found `user set` without `user fixed`). The scenario passed in the 19 runs before | review 6 | `c1c5511`: the harness waits until the dialog has gone and its user-set flag is there, then sets the user-fixed flag; the scenario passed in review 7 |
| AZ | `my-location: A tap with the device's location switched off shows the notice` failed at step 79: Google Play services' warning that location is off covered the app again (group Q of the rounds). The app's first frame took 3.2 s on a busy runner; the harness reads the active window, which waits for the app's main thread, so its 2.5 s wait for the warning most likely ran out in that read, before a look at the platform's activities after the warning had started (0.7 s after the app); no line of the harness's log says the warning was seen | review 6 | `76b4875`: the wait ends only after one more look at the platform's activities once its time is up; the scenario passed in review 7 |
| AU | Step 253 on the tablet: `am start --windowingMode 5` reached the app already on top (`Activity not started, intent has been delivered to currently running top-most instance`), so its window stayed full size; seen once | final 3 | reported (first time) |
| W | Section 4.1 | 6 to 14, final 1 to 3, reviews 1 to 11 | stays (QA-2) |
| X | Steps 26 and 203 (section 6) | 6 to 14, final 1 to 3, reviews 1 to 11 | stays (CI cannot perform them) |

Before round 6, wave 6's closers worked from round 4's 111 emulator failures, assigned by cause
(`docs/generation/android-failures-wave-5.md`), among them out-of-memory errors that the horizons'
tiles caused (package 34). On the JVM, round 4's 15 failures were fixed by the closers; since
round 6 the JVM has failed only on W.

**The self-test on the emulator** (the harness's own scenarios against its stub, judged by their
`@fails-at` tags): 27, 21, 22, 18 and 15 scenarios not as expected in rounds 6 to 10. Round 10's
15: step 81 closing an open dialog; step 45 in the background (the display stayed portrait); step
209 (D9 gap 1's fall-back); step 101 "covered by a later element"; step 113 (only the location
settings recorded); step 119 "reads that the keyboard is shown" (passed in round 9: it came and
went); step 27 without an accuracy (fall-back); step 29 "allows access once" and "fails on a choice
the dialog does not offer"; 203 ×2 and 235 (the compass); step 256 when the app asks for
approximate access only; step 245 (the foreground job's notification not yet listed); step 213 (a
refused foreground job's notification still listed). Package 40's fifth round works on these.
Round 5 fixed 101, 113, 119, 213 and 245 (groups AE, AF, AI, AJ; round 11). Rounds 11 to 13: 590, 591 and 590 as expected (601, then 603 with two new scenarios); round 13's
JVM run of the self-test failed 3 through the stub (AQ). In round 14 and the three final runs the
self-test's problems are the documented limits of the emulator, and once each the harness proof
(AR, final 2) and step 253 (AU, final 3). The limits: step 209 (D9 gap 1), step 27 without an accuracy
(R5), step 29 twice and step 256 (the dialog does not come: a grant once lives while the
instrumentation's process lives, D9 gap 1; approximate access alone was granted without a dialog,
not decided why), and 203 twice and 235 (the compass, R6). The runs after the review (reviews 1 to 11): the 8 limits, and step 81 (AG) in reviews 1, 2, 5, 9, 10 and 11, step 97 once in review 2, the harness proof (AR) in review 3, step 45 (AH) in review 8.

## 8 What you must still do

1. **W** (section 4.1): decided on 17 December. Pull request 47, a draft for your review, adds
   to POS-2 that the map centres on the position the platform gives, up to 0.04° from the
   device's own, and changes the scenario's check to `the map centre is Grindelwald (±0.04°)`.
   STEPS needs no new step (step 141 takes a tolerance) and Android needs no code change: with
   that text the scenario passes on the JVM. Once pull request 47 is merged, `main` is merged into
   this branch; until then the scenario stays red on Android.
2. **The harness's wait between two answers due at one instant** (AR, section 7): decided on
   17 December. The harness stays as STEPS 5.4 asks (the answers in the order of sending, each
   complete before the next, then the wait for idle); design D5.4 and the proof now say the same.
   The proof checks the order of the answers in the headline and the work that the first one
   starts in a second element, so it no longer depends on when that work ends.
3. **Run the 3 checks CI cannot make** on a phone, as `android/README.md`, "The manual checks",
   says: withdraw location access while Sunshine is in the background, and while it is in front
   before a tap (step 26's two scenarios); turn the phone with the dot shown (step 203's scenario);
   and restart the phone during a download (D9 gap 1).
4. **Run the 30 manual checks** of Android in `docs/manual-checks.md` on the reference phone, as
   `android/README.md` says; three of them cannot be run as written (section 6).
5. **Review the trust-critical files** (QA-8): `docs/trust-critical-files.md`; Android's are
   352 of the 715 files that `node tools/checks/trust.mjs --list` lists. CI's job
   `Trust-critical files and scenarios changed` lists those the pull request changes.
6. **The fast jobs on this pull request** (section 9): on this pull request's runs, which start
   without Gradle's cache, the medians of the three final runs are 3.7 to 5.0 min, `Android: unit
   tests of harness and app` 4.98 min (5.0, 5.2 and 4.2 min); after the merge `main` holds the
   cache, and pushes took at most 4 min. Decide whether that margin is enough.
7. **Review and merge** pull request 46 once CI is green apart from W and the 3 checks above;
   remove the tool's footer from its body at the merge if GEN-5 should hold (section 9).
8. **Before a public release** (ANDROID-1): signing, the icon, the channel and version 1.0.0.

## 9 Where section 7 was not fully met

- **DX-3, full pull-request CI ≤ 20 min (SHOULD):** 24.0, 26.5 and 24.4 min in rounds 8 to 10
  (median 24.4); 36.9, 25.9 and 26.4 min in the three final runs (median 26.4; the first on a slow
  runner, AT); a pull-request run also runs the website's six scenario shards. You accepted about 25 min on 17 December 06:14 UTC. Measured cause: a run needs
  349 to 373 runner-minutes (Android 302 to 324: 13 emulator shards of 13 to 17 min, 4 self-test
  parts of 13.5 to 15.7 min, the timing job, the other profiles, two JVM shards), and the Free
  plan runs 20 jobs at once: the emulator jobs wait for the 4-minute APK job, then for runners (in
round 10 the 13 shards started between 06:14 and 06:18 and ended between 06:29 and 06:34).
  ci1 cut it from 35.7 to 25.0 min (APKs and Lint in two jobs, 13 shards and 4 self-test parts,
  the timing job right after the APKs, measured weights). Options not taken: the emulator's
  self-test only when the harness changes (about 3 min less); several scenarios in one
  instrumentation (3 to 5 min less, a risk to isolation); a paid plan with 40 jobs at once (about
  17 min).
- **DX-3, the fast CI jobs ≤ 5 min (MUST, the median of the last 3 runs):** in rounds 8 to 10
  `Android: boundaries, style, unit tests` took 5.3, 5.4 and 5.8 min (median 5.4). ci2 split its
  unit tests into three jobs before round 11: `Android: boundaries, style, unit tests of applib's
  UI`, `Android: unit tests of core, applib's other packages and the scripts` and `Android: unit
  tests of harness and app`. Medians of the three final runs, which are pull-request runs and start
  without Gradle's cache (a pull request reads only its own, its base's and `main`'s caches, and
  `main` has no Android cache yet): 4.3, 4.0 and 4.98 min (the last: 5.0, 5.2 and 4.2); `Android:
  lint, licences` 4.4, `Android: cases (QA-4)` 3.7, `Android: APKs` 3.9, `Specs and spec tooling`
  0.9 min. Pushes to the branch, with the cache, took at most 4.0 min a job (Lint 2.4 to 3.5). So
  the MUST holds by the median, the harness's job with 1 s to spare; one run in three took longer
  than 5 min.
- **DX-3 locally:** the quick check took 56.1 and 56.6 s, and 75.7 s as the first run in a new
  worktree (median 56.6 s, ≤ 1 min); one scenario 10.5 s with Gradle's daemon running and 20.7 s
  without (medians of 3; ≤ 30 s); a build of both APKs with their checks after a change to one file
  of `applib` 13.9 and 2.2 s (≤ 1 min); `run.mjs unit` 136.6 s. Measured on this 4-core machine
  while another helper worked. The clean build on CI, the job `Android: APKs`, took 3.1 to 4.0 min
  (≤ 10 min).
- **Design D10's own aims:** an emulator shard took 13.0 to 17.0 min with its boot and install in
  round 10 (aim 15); the JVM's two shards 10.8 and 19.6 min, the first with the JVM's self-test (aim
  about 10). The new weights balance the JVM's shards better (12.2 and 10.0 min of scenarios).
- **GEN-9:** the local check cannot run the emulator (D9 gap 8); it passes with a note.
- **GEN-5:** the Android run's commits (331 up to round 10's commit, 379 up to `9d46c64`, merges
  included) carry no attribution. The pull request's body
  carries the line `_Generated by [Claude Code](https://claude.ai/code)_` that the pull-request tool
  appends on every edit (the website's report, section 9). The website's squash merge on `main`
  (`d7cdefd`), made by GitHub at your merge, holds that line and a `Co-authored-by` line taken from
  the pull request; the Android branch merged `main` and so contains that commit.
- **GEN-15, CI green:** in `openspec/changes/android-app/tasks.md` 8.1 (the release) and 8.2 (the
  review) are done; 7.1 stays open: its check asks that every failure left be a reported conflict
  with the spec, and W and the 3 steps that CI cannot perform are not conflicts (review A-R7).
  CI stays red on them, on the JVM's report check (W) and on the self-test's union check (its 8
  limits).

## 10 Suggestions for the spec and the first prompt (GEN-20)

1. **Approximate positions** (W): say in POS-2 or STEPS 4.8 that an app receives approximate
   positions as the platform coarsens them, and give the scenarios a tolerance of the platform's
   grid, or test only the notice.
2. **What the emulator cannot do:** add steps 26, 203 and 209 to STEPS 4.8's list of steps that
   need care, and say for each whether the JVM's model counts or the step is a manual check. GEN-15
   then knows these failures in advance.
3. **DX-3 for an emulator suite:** the emulator's scenarios and self-test, each in its own
   instrumentation, take about 210 emulator-minutes by the measured weights, plus a boot and an
   install per job; with 20 concurrent jobs a pull request cannot be done in 20 min. Name the
   runner plan in GEN-19, or allow several scenarios per instrumentation with a stated isolation, or
   let the emulator run on `main` and before the merge only.
4. **The fast jobs' 5 min** with Robolectric: name whether the JVM's unit tests of the UI count as
   fast jobs, or let them run in parallel jobs.
5. **Android 10 and 11** have no choice of precision in the permission dialog: say what POS-2's
   "offers precise and approximate access" means there (G2).
6. **Stability on the emulator:** GEN-15's "shown stable" needed many rounds on different commits;
   name the number of runs on one commit (as the website's report proposed) and whether a rerun of
   only the failed scenarios counts.
7. **Phase 1 for Android:** ask whether a paid runner plan or a self-hosted runner with KVM is
   available, and whether the emulator may run on a machine of the product owner's; both change
   how fast the emulator rounds go (wave 7's four rounds took 6 h 43 min, each bound to a CI run
   of about 25 min).
8. **The first prompt:** tell helpers to commit drafts as they go and to write long results to
   files (the worker restarted at least twice in wave 7; nothing was lost because every round's
   artifacts were on disk).
9. **BUDGET-2's timing records:** say what an app must record for the device checks whose
   quantity the debug box does not give (on Android, trace sections in the delivered build), and
   how a manual check fills 20 000 saved places on a phone.
