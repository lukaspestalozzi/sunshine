## Context

Each emulator scenario runs in an instrumentation of its own (`emulator-run.mjs`: `pm clear`, the
profile's resets, `am instrument`, the log's read). Before this change nothing said where the
time of a scenario went. The measurements below are android-targeted runs of the capability
`my-location` (60 scenarios) on CI's default image.

| Run | Head | Mean a scenario | Finish | Instrument minus its own phases |
| --- | --- | --- | --- | --- |
| 2 (50352718473) | before the changes | 9.6 s | 1555 ms (process 1256) | 0.3 s |
| 3 (50355963937) | no wait at the finish | 12.0 s | 462 ms | 4.3 s |
| 4 (50361065036) | ghost's stop counted down | 8.5 s | 495 ms | 0.7 s |
| 5 (50364693315) | as 4, animation scales 0 (D4) | 9.3 s | 564 ms | 0.8 s |

## Goals / Non-Goals

**Goals:** every scenario's fixed overhead measured and named in the run's summary; the waits
that do nothing for the scenario's result removed.

**Non-Goals:** fewer or other jobs; any change to what a step does or waits for.

## Decisions

### D1. The phases stay as diagnostics

The instrumentation sends its phases with a status line (`phases`); `emulator-run.mjs` adds its
own, logs them per scenario and summarises the mean of each phase, the parts of the finish and of
the launches, and the 15 step numbers that took the most time. They cost a few `System.nanoTime`
calls. Kept, so that a later change measures before it optimises.

### D2. The finish ghosts the activities at once

`EmuAppProcess.end` finished each activity and waited up to 10 s until the platform had destroyed
it (1.3 s on average), then made a ghost of any that was left. It now makes each a ghost at once:
its code runs no more (the reason of round 6 for the ghost), and the host's `pm clear` before the
next scenario removes the task with the process. Every step has run before the finish, so
nothing that a step checks changes; what the finish could catch before is an exception of the
app's own `onStop` or `onDestroy` after the last step (see Risks).

### D3. A ghost's skipped stop is counted down

AndroidX's `MonitoringInstrumentation` counts started activities and, at its `finish`, waits up to
2 s for the count to reach 0 (`waitForActivitiesToComplete`; seen in run 3's logcat: "Still 1
activities active after waiting 2000 ms"). `HarnessRunner` skips a ghost's `onStop` without the
super call, so the count never came down. It now counts down by reflection on
`startedActivityCounter`, as the super call does, also when `onStop` throws. A failure of that
reflection fails loudly.

### D4. The launch's waits stay

A launch (steps 51, 52) takes about 4 s and is the largest single cost: in run 4 the start of the
activity took 80 ms, its resume 220 ms, the wait for its window's focus 1.4 s and the wait for the
platform's starting window to go 0.66 s; the rest is the step's wait for idle. A try with the
window and transition animation scales at 0 (run 50364693315, not kept) gave the same times (focus
1.3 s, starting window 0.5 s, 9.3 s a scenario, within the runs' spread of about 0.5 s). The waits
are the app's first frame on the emulator's software renderer, which the scenario needs before it
taps; `emulator.sh` keeps the scales at 1.

## Risks / Trade-offs

- An activity's `onStop` and `onDestroy` no longer run at the scenario's end, so an exception there
  would no longer be seen. No step checks the time after the last step, and the end of the
  process (steps 58 to 61) skips them in the same way.
- The reflection on a private field of AndroidX Test: an update that renames it fails every
  scenario at its first ghost, loudly.
