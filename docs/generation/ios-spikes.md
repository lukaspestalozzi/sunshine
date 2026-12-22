# The spikes of the iPhone app: decisions

What the six spikes of the change `ios-app` decided on macOS CI. The spikes are in `ios/spikes/`
(package 01b) and are run by `.github/workflows/ios-spike.yml`; both are deleted in wave 7, this
table stays. The orchestrator fills the last three columns: the decision is the line
`DECISION S<n>: …` as the run printed it, never one written by hand. Until a row is decided,
packages build the preferred option (design D6.9).

| Spike | Runners | Rule (copied from design D6.9) | Decision | Run | Date |
| --- | --- | --- | --- | --- | --- |
| **S1 links and Hands** | `xcode-27` | **A** (real events) if median tap ≤ 0.6 s, drag ≤ 1.5 s, snapshot ≤ 0.5 s, nothing lost, Hands alive after 30 min. Per action over its limit: **B** for that action. Snapshot > 0.5 s: snapshots are taken only when a step reads the tree, and bounds come from the hook's layout report checked against one snapshot per scenario. Pinch centre error > 4 pt: pinches as touch samples. |  |  |  |
| **S2 pixels** | `xcode-27` | **In-process** if every colour is exact (±0 per channel) and the layer-backed map view is in the image. Else **host screenshot** if exact after conversion within ±1. Else in-process `CALayer.render` for the map and report the difference. Also records ms per read: > 300 ms means pixel steps read one area, not the screen. |  |  |  |
| **S3 location** | `xcode-27`, `macos-26` | Dialog **real** if it appears and is tappable in 20 of 20 on both runners, else seam. Approximate **real** if the toggle in the alert works 20 of 20, else through Settings if ≤ 15 s, else **seam**. A revoke that ends the process: mid-scenario changes of access restart the app and the step says so. |  |  |  |
| **S4 close and return** | `xcode-27`, `macos-26` | Restoration: **scene activity** if the counter returns after a background kill 10 of 10 on both runtimes, else `@SceneStorage`, else the app's own file read only when the scene session is one the system connected again. Step 54: **scene destruction** if the counter is gone 10 of 10 after it; else the launch flag. If the swipe can be performed and the counter survives it on either runtime, that is APPLE-3 against the platform: reported to the product owner with the numbers (G1), and the scenarios keep STEPS 4.6 item 16's meaning. |  |  |  |
| **S5 device and toolchain** | `xcode-27`, `macos-26` | Each setting: **host** if it works 10 of 10, else **seam**. Window sizes without a device on a runtime: `not run` on that runtime with the reason, and the tag runs on the other runtime if it has one (G7). Pickers: Hands if ≤ 3 s a pick 20 of 20, else in-process value. Swift language version: the lower of the two runners' and the Linux container's (D1). Build cold > 6 min: `ios-build` caches DerivedData by the lock files' hash. |  |  |  |
| **S6 timing noise** | `xcode-27`, three times | Sets the timing jobs' form (D10): bounds stay the spec's. If the spread max/min on one runner is > 1.5, a timing scenario takes the median of 5 instead of 3. If the simulator's median is over a bound that Linux meets by a factor 2, package 20 gets the finding before it starts. |  |  |  |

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
  first half of the rule chose.
- **S5:** a setting, an iPad window or a picker is `host` or "by Hands" only when it works on both
  runners. "≤ 3 s" holds for every pick. The iPad's windows are made by dragging the window's
  corner, as a user does, not by `defaults`.
- **S6:** the spread is that of the horizon and of the overlay day, the two works of the row. The
  loop also times an altitude and a horizon on one thread, for the comparison with Linux only: an
  altitude takes nanoseconds, so its spread is the clock's.
