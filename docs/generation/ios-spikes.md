# The spikes of the iPhone app: decisions

What the six spikes of the change `ios-app` decided on macOS CI. The spikes were in `ios/spikes/`
(package 01b) and were run by `.github/workflows/ios-spike.yml`; both were deleted in wave 7 and are in
the history of the change's branch, this table stays. The orchestrator fills the last three columns: the decision is the line
`DECISION S<n>: …` as the run printed it, never one written by hand. Until a row is decided,
packages build the preferred option (design D6.9).

| Spike | Runners | Rule (copied from design D6.9) | Decision | Run | Date |
| --- | --- | --- | --- | --- | --- |
| **S1 links and Hands** | `xcode-27` | **A** (real events) if median tap ≤ 0.6 s, drag ≤ 1.5 s, snapshot ≤ 0.5 s, nothing lost, Hands alive after 30 min. Per action over its limit: **B** for that action. Snapshot > 0.5 s: snapshots are taken only when a step reads the tree, and bounds come from the hook's layout report checked against one snapshot per scenario. Pinch centre error > 4 pt: pinches as touch samples. | A (tap 517.3 ms, drag 756.8 ms, snapshot 105.5 ms, type 621 ms, nothing lost), but pinches as touch samples (centre off by 5 pt, over 4 pt). Hands stayed connected for 30 min with one start | 51054875075, `s1-xcode-27` | 22 Dec 2026 |
| **S2 pixels** | `xcode-27` | **In-process** if every colour is exact (±0 per channel) and the layer-backed map view is in the image. Else **host screenshot** if exact after conversion within ±1. Else in-process `CALayer.render` for the map and report the difference. Also records ms per read: > 300 ms means pixel steps read one area, not the screen. | In-process with `drawHierarchy`: on the iPhone 17 it differs by 0 from the colours that were drawn, the map view is in the image, and so does the host screenshot (median 1906 ms a read, at most 13776 ms). The iPad was not read: `simctl install` ended after 180 s. The stub's pixel scenarios of the self-test prove the same on every device that the suite uses. | 51082839677, `s2-xcode-27` | 22 Dec 2026 |
| **S3 location** | `xcode-27`, `macos-26` | Dialog **real** if it appears and is tappable in 20 of 20 on both runners, else seam. Approximate **real** if the toggle in the alert works 20 of 20, else through Settings if ≤ 15 s, else **seam**. A revoke that ends the process: mid-scenario changes of access restart the app and the step says so. | Dialog real (20 of 20 on both runners); approximate access by the seam (alert 0 of 5 on both; through Settings 9 of 10 on xcode-27 and 10 of 10 on macos-26, but not within 15 s each); a revoke keeps the process (0 of 5 ended it, on both); "Allow Once" is asked again at the next launch in 5 of 5 on both | 51064960149, `s3-xcode-27`, `s3-macos-26` | 22 Dec 2026 |
| **S4 close and return** | `xcode-27`, `macos-26` | Restoration: **scene activity** if the counter returns after a background kill 10 of 10 on both runtimes, else `@SceneStorage`, else the app's own file read only when the scene session is one the system connected again. Step 54: **scene destruction** if the counter is gone 10 of 10 after it; else the launch flag. If the swipe can be performed and the counter survives it on either runtime, that is APPLE-3 against the platform: reported to the product owner with the numbers (G1), and the scenarios keep STEPS 4.6 item 16's meaning. | Restoration by the scene activity (10 of 10 on both runners, after a kill in the background and a start from the icon); step 54 by the launch flag (destruction refused 10 of 10 on both; the flag 10 of 10 on both); the state was gone after 5 of 5 closes by the user on both, as APPLE-3 expects (G1 is settled) | 51064960149, `s4-xcode-27`, `s4-macos-26` | 22 Dec 2026 |
| **S5 device and toolchain** | `xcode-27`, `macos-26` | Each setting: **host** if it works 10 of 10, else **seam**. Window sizes without a device on a runtime: `not run` on that runtime with the reason, and the tag runs on the other runtime if it has one (G7). Pickers: Hands if ≤ 3 s a pick 20 of 20, else in-process value. Swift language version: the lower of the two runners' and the Linux container's (D1). Build cold > 6 min: `ios-build` caches DerivedData by the lock files' hash. | On xcode-27: text size, reduce motion, bold text, increase contrast by the host (10 of 10 or more); iPad windows 410x1180 and 820x1180 by Hands (10 of 10), 590x820 by the seam (0 of 3); 375x667 has a device on every runtime; wheels by Hands (20 of 20 within 3 s, at most 351 ms); calendar by the in-process value (11 of 20 within 3 s); keys by typeKey, but Enter, Escape and Backspace as input to the app; Swift 6.4; ios-build without a cache (cold 28 s). macos-26 (run later) gives the same, except: calendar by Hands 20 of 20 (at most 1899 ms), Swift 6.3.3, wheels at most 529 ms | 51064960149, `s5-xcode-27`; 51082839677, `s5-macos-26` | 22 Dec 2026 |
| **S6 timing noise** | `xcode-27`, three times | Sets the timing jobs' form (D10): bounds stay the spec's. If the spread max/min on one runner is > 1.5, a timing scenario takes the median of 5 instead of 3. If the simulator's median is over a bound that Linux meets by a factor 2, package 20 gets the finding before it starts. | A timing scenario takes the median of 5 (spread on one runner up to 4.17, of the horizon, and 3.6, of the overlay day); no work is over a bound that Linux meets twice over. Two of the three runs; the third got no runner, and it cannot change the first half: one spread over 1.5 decides it | 51054875075, `s6-xcode-27-2`, `s6-xcode-27-3` | 22 Dec 2026 |

## Running a spike

- A push to `claude/project-thread-c05k33` that changes `ios/spikes/run.txt` starts the workflow;
  nothing else does. The file holds one line per job, `<spike> <runner>`. To run one spike again,
  leave only its lines in the file; the first job fails on a line that is no known pair, and on a
  test of the rules or of the drivers that fails.
- Each job's log ends with the decision by that job's own lines. The last job, "The decisions",
  applies each rule to the lines of all runners of the run; its lines belong in the table. A line
  that begins with `none:` is no decision and says which measurement is missing. A decision that
  ends with `[xcode-27 only; macos-26 is missing]` saw one of two runners.
- When a spike ran again for one runner only, the rule needs the lines of both runs:
  `gh run download <run> -D <folder>/<run>` for each run, then
  `SPIKES="S3" ios/spikes/shared/decide-all.sh <folder>`. Of two lines that measure the same on
  the same runner, the later one counts: name the folders so that the newer run sorts last.
- The artifact `spike-<spike>-<runner>` holds the whole log (`spike.log`), the measurements
  (`lines.jsonl`), the logs of every build and of Hands, the accessibility trees and screenshots.

## What the lines say beside the decisions

- **S3, iOS 27.2 (run 51054875075, `s3-xcode-27`):** the dialog had three buttons and neither a map
  nor a Precise switch (`dialog.png`), and the simulator had no position; whether a position brings
  them is what the next run shows, which sets one first. The app's link to its settings opened the
  front page of Settings, not the app's page (`settings.png`), and the next two tries asked an app
  that was in the background. The script now brings the app to the front before each try and also
  goes through Settings, Apps. `simctl privacy` revoke, grant and reset reached the running app
  5 of 5 times each and the starting app 3 of 3 times each. `s3-macos-26` got no runner.
- **S4, iOS 26.5 (run 51054875075, `s4-macos-26`):** `requestSceneSessionDestruction` answers "The
  current device does not support multiple scenes" on an iPhone, and the scene session keeps its
  identifier. The counter was gone all the same after a Home, `simctl launch`, a `terminate` in the
  foreground and a start from the icon. It was also gone, before the app read the flag, in each
  start by `simctl launch` after a kill in the background, where a start from the icon had brought
  it back 10 of 10. So on this runtime a kill in the foreground or a start by `simctl` may lose the
  state by itself; the parts "the same without the request" and "without the flag" measure that in
  the next run (steps 58 and 59 depend on it).
- **S4, the user's close on iOS 26.5:** a fast swipe on the card ends the app; the start from the
  icon gets a new scene session without state, 5 of 5, for both ways of saving. That is what APPLE-3
  expects (G1). The probe, which saw the state survive, had started the app by XCTest.
- **S5, iOS 27.2 (run 51054875075, `s5-xcode-27`):** reduce motion and bold text by `defaults` with
  the notification, text size and increase contrast by `simctl ui`; the running app heard of each.
  The wheels take "09", not "9". The calendar calls a day "Wednesday, December 10" although the
  picker's locale is `en_GB`; the script looked for "10 December". In landscape the first drag left
  a window of 767 x 820 pt, and every later drag began beside its round corner. Enter, Escape and
  Backspace did not reach `pressesBegan` in 10 of 10 rounds; the other ten keys did. The small
  iPhone booted, but `simctl launch` took 116 s right after, over the script's 60 s.
  `s5-macos-26` got no runner.

## Readings of the rules

Taken by package 01b where the row leaves a choice (GEN-6). They are in
`ios/spikes/shared/decide.mjs`, with a test of both outcomes in `ios/spikes/test/`.

- **S1:** a lost action is judged as an action over its limit (B for that action). When Hands drops
  its link or has to be started again within the 30 min, the result is B for every action. The
  pinch is judged by the largest error of the 50, not by the median. Typing has no limit of its
  own: it must only lose nothing.
- **S2:** "every colour" leaves out one sample, the half-transparent one, whose blending the row
  does not mention; its difference is recorded as `blend_diff`. In-process is tried with a context
  of our own first and with `UIGraphicsImageRenderer` second; either one decides for in-process.
- **S3:** "≤ 15 s" holds for every try, not for the median. A runner whose alert has no Precise
  toggle counts as 0 tries that worked.
- **S4:** destruction, launch flag and app switcher are judged for the way of restoring that the
  first half of the rule chose. A request that the system refuses is no destruction, even when the
  counter is gone afterwards. The first run's own log therefore says "scene destruction (gone 10 of
  10)", which its lines do not support; the row above holds what the corrected rule prints.
- **S5:** a setting, an iPad window or a picker is `host` or "by Hands" only when it works on both
  runners. "≤ 3 s" holds for every pick. The iPad's windows are made by dragging the window's
  corner, as a user does, not by `defaults`.
- **S6:** the spread is that of the horizon and of the overlay day, the two works of the row. The
  loop also times an altitude and a horizon on one thread, for the comparison with Linux only: an
  altitude takes nanoseconds, so its spread is the clock's.
