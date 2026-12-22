# Design of stages 4 and 5

This document details stages 4 and 5 of `design.md` (D6, D7, D8, D9) on top of what stages 2 and 3
built (`design-stages-2-3.md`, "as built"). Nothing here was run. Every platform fact carries its
source: **[S]** read in AOSP's source (`android12-release` and `android16-release`, files named),
**[M]** measured on CI (the run named), **[B]** believed and checked by a probe of section 5
before the step that rests on it.

## 1. Summary of the decisions

| # | Decision | Amends |
| --- | --- | --- |
| L1 | **Every scenario moves to the driver in stage 4**; the in-process runner, the ghosts and the app's test APK are deleted. Change 7's A/B is no longer a gate. | D8, the proposal's non-goal |
| L2 | **A process of the app arrives in two phases** (attach, then ready and held until the step thread takes it), whoever started it; the driver holds what may start it now. | D3, O7, R10 |
| L3 | **An end of the process is a window that a step opens**; everything that belonged to the process is dropped by its attach number. | R2, R4, R6 |
| L4 | **Each lifecycle step is the platform's own action** (table in 3.4). | D6 |
| L5 | **Real time is waited for only where the platform owes an answer on its own clock**; a wait never moves S, is bounded and is named in the phases. | new |
| L6 | **The real WorkManager on the real job scheduler, run by the driver**: the device has no real network, so the platform never starts the app's work by itself; the driver forces the job when the world's conditions hold. | D6, O11 |
| L7 | **A grant once ends when the platform ends it**: 5 s after the app's last process is gone, or 60 s after the app left the front. | D6 |
| L8 | **The cached-apps freezer is off on the driver's emulators.** | new |
| L9 | **`:store` never runs while a grant once is held**, and never while the main process runs. | O6 |
| L10 | **The update is the agent build with version code 101**, installed by the driver's shell. | D6 |
| L11 | **Each fix removes its known limit; the last one removes the gate** in the same stage. | task 6.2 moves into stage 4 |
| L12 | **A restart of the device is a host phase** over a checkpoint file; the agent that the boot starts waits for the resumed driver. | D7 |

## 2. Platform facts

| Fact | Status |
| --- | --- |
| `pm revoke` of a held runtime permission ends the app's processes at once (exit reason PERMISSION CHANGE). In front the task goes; in the background the task stays, the activity is destroyed and its saved state kept. The platform does not start the app again. | [M] run 50473317180, API 37 and 31 |
| `install -r` over the closed app starts no process (no work was pending in the probe). | [M] same run |
| `am instrument` force-stops its *target*. The driver instruments itself, so it never force-stops the app. | [M] stage 3b |
| A grant once is a session of `OneTimePermissionUserManager`. The uid's state decides: at or above the foreground service state the session is active; below it a timer of the session's timeout runs (60 s, set by the permission controller); with **no process of the uid** the grant is revoked after the killed delay, 5 s (`DEFAULT_KILLED_DELAY_MILLIS = 5000`, DeviceConfig `permissions/one_time_permissions_killed_delay_millis`), unless a process of the uid exists again at that moment, which puts the session back on the 60 s timer. Same logic in both releases (12 by importance listeners, 16 by a uid observer). | [S] `services/core/java/com/android/server/pm/permission/OneTimePermissionUserManager.java`; the 60 to 67 s [M] |
| `am stack remove <id>` calls `IActivityTaskManager.removeTask(taskId)` on 12 and 16; the shell holds `REMOVE_TASKS`. | [S] `ActivityManagerShellCommand.runRootTaskRemove`, `packages/Shell/AndroidManifest.xml` |
| Removing a task ends the package's processes with the reason "remove task" (`REASON_USER_REQUESTED`, `SUBREASON_REMOVE_TASK`), at once when the process is in a background state without a running receiver or started service, else when it gets there; **not** while a process has a foreground service. A top activity that has not stopped yet delays the kill until it stopped (timeout). | [S] `ActivityTaskSupervisor.cleanUpRemovedTask`, `killTaskProcessesIfPossible`; `ActivityManagerService.killProcessesForRemovedTask` (16) |
| On API 29 and 30 `am stack remove` takes a stack's id and removes its tasks. | [B] probe P1 on the android-10 profile |
| A process that dies under a resumed activity (no saved state yet) loses the activity and its task; a process that dies under a stopped activity keeps both, and the task's next start restores the state. | [B] from `ActivityRecord.handleAppDied`'s rule as remembered; [M] for the stopped case after a revoke; probe P2 |
| `am kill <package>` ends only processes that are safe to end (cached); a cached process after Home qualifies. | [M] the probe's section 5; P2 repeats it with the agent build |
| `am force-stop` removes the task, drops the saved state, cancels the package's jobs and alarms and puts the package in the stopped state. | [M] for the task; [B] for the jobs (JobSchedulerService's package-restarted handler); probe P4 |
| WorkManager's jobs are not persisted by the job scheduler; after a boot its `RescheduleReceiver` (enabled only while work exists) takes `BOOT_COMPLETED` and schedules the work again. | [B] WorkManager's source as remembered; probe P6 |
| After the death of a process that ran a job, the job scheduler schedules the job again with its backoff (10 s of real time or more). | [B] probe P4 |
| `cmd jobscheduler run -f <package> <job>` runs a pending job now, whatever its constraints and its backoff; `cmd jobscheduler timeout <package> <job>` stops a running one. | [B] probe P4, on API 29, 31 and 37 |
| A cached process is frozen about 10 s after it became cached where the freezer is on; a synchronous Binder call into a frozen process fails, and newer releases end a frozen process that received one. | [B] probe P3 |
| The app's work needs `NetworkType.CONNECTED` and storage not low. | read in `android/applib/.../platform/WorkManagerWork.kt` |

## 3. Stage 4

### 3.1 L1. Everything on the driver

**Decision.** Stage 4 ends with one runner. First the lifecycle set of D8 runs on the driver in a
job of its own, beside the in-process shards (step 4.7 below), so that the pull request stays green
while the steps are built. Then the whole suite runs once on both runners on CI (the A/B: every
scenario's result on the driver equals its in-process result or is explained by name), the shards
switch to `--driver`, and the in-process runner goes: `HarnessRunner`, `ScenarioOnDevice`, the
`Emu*` classes of `app/src/androidTest` that the shared source set does not hold, `EmuGhosts`, the
app's test APK and its CI steps.

**Why.**
- The measurement that decision 2 of the product owner asked for exists: 113 scenarios (about one
  shard) on one emulator, the driver 0.70 s and 0.05 s a scenario faster (3b.6). Speed no longer
  decides.
- Two runners mean two answers to "what does the platform do": the in-process run pins the
  process at the instrumentation's state, so a grant once never ends, the process is never cached
  and a start by the platform never happens. Every scenario that sends the app to the background
  (16), turns the screen off (2) or downloads a region (69 use step 257) has a different platform
  under it in each runner. One runner removes the question of which result counts.
- The ghosts only go when no scenario of the in-process runner ends a process; with D8 as written
  that is true only if the split is kept exact for ever (a new scenario with step 58 in a
  capability of the in-process job would need the model back).
- 3b.6 found no scenario that fails only on the driver apart from stage 4's steps.

**Risks of the move, and what holds them.**

| Risk | Held by |
| --- | --- |
| The tested binary is the agent build, not the delivered APK (another `Application`, a component factory, two providers, a second process name). | Both build types share `initWith(release)` and every class of the app; `apk.mjs` already proves that the delivered APK holds no class of the agent, and step 4.8 adds: the two APKs' manifests differ in exactly the listed entries and their `classes*.dex` differ only by the agent's packages. `app-start.mjs` keeps starting the delivered APK on the emulator. Recorded in `docs/implementation-overview.md` as a decision a user could notice (GEN-3) and in STEPS.md 4.8 (D10). |
| The timing steps (6.16) measure inside the app; over Binder they would measure the transport. | `probe.work` runs the measurement in the agent and sends the samples (as step 239's verdict does, O4); the timing job compares its medians on both runners before the switch. |
| The other profiles (API 29 to 36, tablets) have run nothing on the driver. | Step 4.8 runs each profile's scenarios on the driver before the switch; a profile that cannot (for example no `SharedMemory` across packages) keeps the fallback of the Risks table of stages 2 and 3. |
| A full-suite difference that is neither a fix nor a fact of the platform. | The A/B's rule: the switch waits until every difference is explained; nothing is weakened (QA-2). |

**Change 7.** Its decision (move or not) is taken here. What is left of it is speed work with
measured candidates (3b.6: step 118's 1.8 s, one instrumentation a shard, the joined `settle`);
it becomes an optional follow-up, not a gate. `proposal.md` (non-goal, "the in-process runner
keeps the others") and D8 are to be updated when this design is accepted.

Alternative considered: keep D8 (two runners until change 7). It costs two device parts for every
later change of the harness, keeps the ghosts' code alive as a risk, and leaves the scenarios of
the background on a pinned process. Not the best end state.

### 3.2 L2. A process of the app arrives

Today the agent hands its Binder over in `attach` before its core exists, and the driver treats
"attached" as "ready": a process that the platform started attaches while the step thread (D) is
elsewhere, and D's next call finds no core ("the agent is not ready for store.run", step 257).
Who started that process is not known (section 5, P5 reads it from the event log).

**The arrival, in order.**

1. `attach` (as today): the provider answers at once with the start state. New in it: the attach
   number is the process's identity for everything below, and `resuming` (L12).
2. The agent builds its platform, its side and its core. No code of the app has run.
3. The agent calls `world.arrived(number, pid)`, synchronously, from `Application.onCreate`. The
   driver's Binder thread queues the arrival and **holds the call** until D takes it.
4. D takes arrivals at its own points only: inside step 51 and 56 (where it waits for one), at
   each round of `Idle.waitFor`, and in every real-time wait (L5). Taking is: link to the
   process's death, read `am_proc_start` of the pid from the event log (the hosting type and name:
   `activity`, `service`, `broadcast`, `content provider`), judge it (below), make the process the
   current one of `RemoteAppSide`, release the held call with the current S. Only then does the
   app's `onCreate` go on.
5. `RemoteAppSide.attached()` is true from the taking on, never earlier; `RemoteAppStore` routes
   by it. A call can no longer reach an agent without a core.

So R3.1 still holds: only D lets the app run, also in a process that D did not start. The hold is
milliseconds while D is in an idle loop; the platform's own limits for a start (a service's bind,
a broadcast's delivery) are 10 s and more [B]. A hold over 5 s fails the step as the harness's
failure and names what D was doing.

**What may start the app now** is a set that the steps keep (`DriverProcess.expects`):

| Expected start | Opened by | Closed by |
| --- | --- | --- |
| `activity` of the launcher | steps 51, 52, 56 | the arrival, or the step's limit |
| `service` of WorkManager's job service | a forced run of `DriverJobs` (L6) | the arrival, or the job found active in a living process |
| `service` (a restart of the foreground job's service) | a process end while a download ran, if P2 shows the platform does it | 10 s of real time |
| `broadcast` `BOOT_COMPLETED` | the resume after a restart (L12) | the resume's first idle |

An arrival outside the set is still served (the app must never run on defaults), and it is a fault
of the world, "the platform started the app's process for `<hosting type> <name>`, which no step
expected", which fails the current step (4.7, R10). That message is also the instrument that finds
step 257's cause.

A process that arrives while another is current is the harness's failure (one main process at a
time); `:store` never attaches.

Alternatives considered:
- *Refuse an attach that no launch asked for* ("no run", the process ends itself). The platform's
  start for a job is exactly what steps 58, 60 and 209 observe; refusing it tests nothing.
- *Let the process run at once and let D find it at its next call.* The app would run while D
  moves S or serves another step: R3.1 broken, STEPS.md 5.4's order lost.

### 3.3 L3. A process ends

- **The window.** A step that makes the platform end the process opens `expectEnd(reason)` before
  its action and closes it when the death notice came (at most 10 s of real time, else the step
  fails with "the platform did not end the app's process within 10 s of `<action>`"). The step then
  reads the newest record of `dumpsys activity exit-info` and fails if its reason is not the one
  expected (`PERMISSION CHANGE`, `USER REQUESTED/REMOVE TASK`, `SIGNALED 9`, `OTHER/kill
  background`, `USER REQUESTED/force stop`): a second check that the platform did what the step
  says, at one shell call per end. A death outside a window stays `AppEnded` (4.7).
- **What goes with the process**, by its attach number, in the driver, before D does anything else:
  - its timers in S's queue (R4: an entry of a dead process never fires into the next);
  - its HTTP exchanges in progress (the servers see the connection closed, as `httpCancel`; the
    request log keeps them);
  - the snapshot cache and every `Node` (`RemoteUiSource` keys them by attach number and
    generation; a node of a dead process throws `StaleNode`);
  - reports still on the way are read first (they survive the sender, R3.4), then the hook's
    per-process state is reset exactly where the in-process run reset it for a new process;
  - the agent's `Busy`, T and the test frame clock die with it; `AppTime` answers "no process"
    until the next arrival.
- **What stays** is the world: S, the servers and their log, the radio, the storage's conditions,
  the positions, the report. That is the reason for the driver.
- **The ghosts go**: `EmuGhosts` and what `Device.AppProcess` kept for them (`keepState` as a
  model). On the driver `endProcess(keepState)` becomes the two platform actions of steps 58 and
  59; the JVM keeps its model (4.8).

### 3.4 L4. The steps

"Front" is: an activity of the app is resumed. D reads the app's state from the agent while a
process is current (the lifecycle reports of 3b.2) and from `dumpsys activity activities` (the
task's id, `haveState`) while none is.

| Step | The driver does | Waits for (real time) | Self-check |
| --- | --- | --- | --- |
| 51, 52 | The launcher's intent, as today (`am start -W`, flags `0x10200000`). By state: *no process, no task* → expects an arrival; a launch. *No process, a task with saved state* → expects an arrival; the platform restores (the scenario checks nothing that depends on it, step 58's text). *A process in the background* → the task comes to the front, no arrival. *In front* → the platform delivers nothing; the step is its σ. | the arrival or the resumed report, 30 s | the activity is resumed |
| 56 | The same intent; fails "the app is not in the background" when it is in front or has no task. | as 51 | as 51 |
| 55 | The Home key (`injectInputEvent` as the shell). | the agent's report "stopped" with the state saved; `awaitMoves` | the launcher has the focus |
| 57 | `KEYCODE_SLEEP` / `KEYCODE_WAKEUP`; the keyguard is off on the emulator (the host's setup). | `dumpsys power`'s wakefulness; the activity stopped or resumed | |
| 54 | As the user does: the app leaves the front for the recent apps (the Home key, wait for "stopped"), then its task is removed (`am stack remove <taskId>`, the same `removeTask` that the launcher's swipe calls [B]). `expectEnd(remove task)`, unless the app holds a foreground service (a download): then the process rightly lives on and the step checks that the task is gone. | the death notice, 10 s | no task of the app in `dumpsys activity recents`; the exit reason |
| 58 | The agent ends its own process with `SIGKILL` from a Binder thread on the one-way call `seam.die`; no code of the app runs. The platform keeps what it keeps: in front nothing (the task goes), in the background the task and the state. Owed work: L6. | the death notice | exit reason `SIGNALED`, signal 9 |
| 59 | Step 55 if in front; then `am kill com.sunshine.app`, the platform's own end of a cached process. If the process is not yet cached, D waits for the cached state (at most 5 s), then kills. | the death notice | the task is still there with `haveState=true`; exit reason |
| 61 | `FaultyStorage` writes the part, calls `world.storageCut(target)` and ends the process as step 58 does (R8). D learns of the cut before the death, so the window is open in time. | the death notice during the step that makes the app write | the file's bytes on the device are the part |
| 254 | Step 55 if in front (the user is in the system settings), then `am force-stop`, which is what the settings' button calls. `DriverJobs` forgets the jobs, as the platform cancelled them (P4). | the death notice | no task; the package is stopped (`dumpsys package`, `stopped=true`) |
| 26 after the launch | A change in the system settings: step 55 if the app is in front; `pm grant` / `pm revoke` and the flags (`user-set`, `user-fixed`, cleared for `not decided`), as `EmuPositions` sets them before a launch; where a held grant is withdrawn, `expectEnd(permission change)`; then step 56 if the app was in front. The return restores the saved state and is no launch, which is what "found at a tap" needs. A grant that only widens ends nothing. | the death notice, 10 s | the grants and flags in `dumpsys package` |
| 29 | The platform's dialog through UI Automator (`EmuDialog`, shared since 3b). `allows access once` taps `permission_allow_one_time_button` and sets `world.onceHeld`. Its end: L7. | the dialog gone | the grant's flags |
| 209 | Fails while the app runs (the self-test's sentence). `pm install -r /data/local/tmp/sunshine/app-agent-update.apk` through the shell (L10). Then D keeps "updated" in the status for the host's reset. | the install's `Success` (about 5 s) | `versionCode=101`; the data folder's inode unchanged |
| 252 | `EmuWindow.split` (shared); what stage 3b missed is the task's id without a process (from `dumpsys`) and the second window's arrival through step 55-like moves. | the window's size reported twice equal | as today |

Alternatives considered:
- *Step 54 by swiping the card in the launcher with UI Automator.* It ends in the same call, but
  it depends on the launcher of each API level and its animations; a miss would be a flaky step.
- *Step 58 by `am kill`, `am crash` or the shell's `kill`.* `am kill` ends only cached processes
  (step 58 also ends the app in front); `am crash` runs the app's crash handling; the shell's uid
  may not signal the app. The signal from inside is the only end on every API level that runs no
  code of the app; the platform sees a process that died of signal 9, as after a low-memory kill.
- *Step 26 while the app stays in front.* The platform then removes the task [M], which no user
  can cause from the system settings (they are in front then). The step is "a change made outside
  the app", so the app is in the background while it happens.

### 3.5 L5. Real time and S

S moves only by the driver. The platform's own timers run on real time. The rule:

- A real-time wait happens only where the platform owes an answer that the scenario's next step
  depends on. It is a loop on D that polls one named condition, takes arrivals (L2), never moves
  S, and is bounded. Its duration is a phase of the scenario (`real: <name>`), so the report shows
  where real time went.
- The step's real-time limit (STEPS.md 5.5) covers it; a step with the 60 s wait below has a limit
  of 150 s, documented beside the step.

| The platform's timer | Real time | Where | The driver |
| --- | --- | --- | --- |
| The end of a process after a withdrawal, a task's removal, a force stop, a kill | 0 to 2 s | 26, 54, 59, 254: about 55 scenarios | waits for the death notice, at most 10 s |
| A grant once after the app's last process is gone | 5 s (+ polling) | where `onceHeld` and no process: 1 self-test today | L7: waits before the next start of the app or of `:store`, at most 15 s |
| A grant once with the app alive in the background | 60 to 67 s | where `onceHeld` and S passes 60 s after step 55: no scenario today, 1 new self-test | L7: waits when S reaches that instant, at most 90 s |
| An update's install; the host's reinstall of version 100 afterwards | about 5 s each | 209: 4 scenarios, 2 self-tests | waits for the command |
| The job scheduler's backoff after a process's death | 10 s or more | 58, 59, 61 with a download | not waited for: the forced run (L6) |
| The freezer's 10 s after the app became cached | | every step after 55 | off (L8) |
| A restart of the device | 60 to 90 s | 60, 219: 7 scenarios, 5 self-tests | the host's phase (L12) |

**CI cost.** Stage 4 adds under 1 min of real waiting over the whole suite outside the update's
installs (about 1 min) and the new self-test (about 70 s). The lifecycle job of step 4.7 (67
scenarios at about 10 s, the boot and the installs) is about 15 min: one job. After the switch
(4.8) its scenarios are back in the 13 shards by weight, so the job count is unchanged. Stage 5
adds about 12 restarts at 60 to 90 s: 12 to 18 min, in one job of its own ("Android: emulator,
restarts"), so that a restart that hangs cannot take a shard's scenarios with it. With the Free
plan's 20 jobs at once the plan (`emulator-run.mjs --plan`) takes that job into its count; if it
is the 21st, the self-test's parts go from 4 to 3 once the in-process self-test is gone. Wall
clock stays within the accepted 25 min.

### 3.6 L6. Background work

> Superseded in part by 5g (stage 4.4, as built): the device is not in airplane mode, and the
> driver forces no run. The device's own network mirrors the world's (validated without a probe,
> nothing leaves it), the platform's scheduler starts the work by its own rules, WorkManager's
> clock is S, and the driver runs only due, owed work with the soft `cmd jobscheduler run`, with no
> `timeout` and no forced mark (5g.5, 5g.12). The record of owed work across processes and idle's
> count of a start that has not run hold. The first alternative below is what 5g took.

**Decision.** The agent build runs the real WorkManager on the platform's job scheduler (D6): no
test mode, no `TestDriver`; `AppJobs` and `AgentJobs` go. WorkManager's executor is the harness's,
so `Busy` counts a running worker (O11). The device is in airplane mode for the whole run of the
driver (the host sets it before the first scenario, as the lifecycle probe did). Then:

- The app's work needs a network, the device has none: the platform never starts the work by
  itself, at no real-time instant that S does not know. WorkManager's in-process scheduler reads
  the same real network and does not start it either.
- The driver is the scheduler's clock. `DriverJobs` knows owed work from the seam (the agent's
  `work` part reports each enqueue, cancel and end as `world.work…`; the record survives the
  process) and reads the job's id once from `dumpsys jobscheduler`. At each idle round, if work is
  owed, no job of the app is active and the world's conditions hold (the radio online, storage not
  low, step 213 not refusing), it runs `cmd jobscheduler run -f com.sunshine.app <id>` and opens
  the expected start (L2). The platform does the rest for real: it starts the process if there is
  none, binds the job service, and applies its rules for a foreground job started from the
  background.
- When a condition ends while the job runs (steps 5 to 7, 38), the driver stops the job as the
  platform would: `cmd jobscheduler timeout com.sunshine.app <id>`, and the job is owed again.
- Idle (5.2) counts a forced run that has not become active as work in progress, at most 10 s.
- Airplane mode also closes the last live path of the agent build for good (QA-6).

So "the platform goes on with the background work that it owes the app" (steps 58, 60, 209) is
the platform starting a process without an activity, and the download's progress in the files and
in the notification is read with no user interface, which no model could give.

Alternatives considered:
- *Mirror the scenario's network into the device's real network* and let the scheduler act alone.
  A switch takes seconds of real time on the emulator, the scheduler's backoff (10 s and more) and
  its batching would be waited for in real time at unknown instants of S, and idle would need
  `dumpsys jobscheduler` in every round. Kept as the fallback if a forced run does not behave as a
  normal one (P4).
- *Keep WorkManager's test mode and start the process for the work from the driver.* The start
  would be the harness's, not the platform's: a ghost in another place.

### 3.7 L7. A grant once

`world.onceHeld` is set by step 29's answer and cleared when `dumpsys package` shows the grant
gone. While it is set:

- **No process of the app's uid** (after 54, 58 in front, 59, 61, 254): the platform takes the
  grant back 5 s later [S]. Before the next action that starts a process of the app (steps 51, 52,
  56, a forced job, any use of `:store`) D waits until the grant is gone, at most 15 s. The
  self-test "Step 29 allows access once, until the app is closed" then sees the dialog again, and
  its known limit goes.
- **The app alive below the foreground-service state** (after 55 or 57): the platform's timer is
  60 s of real time. The driver puts an entry in S's queue at 60 s after the step. If S reaches it
  (an `advance` in the background), D waits in real time until the platform ends the grant and the
  process (`expectEnd(one-time permission revoked)`, at most 90 s). If instead 60 s of real time
  pass first, the platform ends the process while S is earlier: the death then falls outside any
  window and the scenario fails as the harness's failure "the platform took the grant once back
  after 60 s of real time; S had moved only `<n>` s", which names the cause.
- The app back in front before either: the session is active again [S]; the entry is cancelled.

One new self-test in `selftest/location.feature` covers the second case (about 70 s). No
`@android` scenario of the spec answers "once" (the access is iOS's in STEPS.md 3.3; only the
dialog's `Only this time` exists on Android), so the cost is the two self-tests.

Alternative considered: shorten the platform's timers by DeviceConfig. S and real time still
would not agree (a short timeout ends the grant before S says so), and the platform would run
with parameters no device has.

### 3.8 L8, L9. The background and `:store`

- **L8.** Where the freezer is on, a cached app is frozen after about 10 s of real time; the
  driver's next call into it fails or ends it [B]. S cannot follow a real-time freeze, and no rule
  of the spec depends on it. The host switches the freezer off once per emulator (`settings put
  global cached_apps_freezer disabled`, which takes effect at the next boot; the image's first
  boot is followed by the one the host already makes, else one restart of about 40 s a job), and
  `emulator-run.mjs` refuses to run the driver while `dumpsys activity` reports it on. P3 decides
  the exact switch per API level; if a level has none, the agent's processes are unfrozen before
  each call (`am unfreeze`, API 34 and later). Recorded as a model of the driver (4.8, D10).
- **L9.** `:store` runs under the app's uid. While it runs, the uid is not gone, so a grant once
  would not end (L7), and the driver's hold on its provider lifts its process state. Rules: never
  while the main process is current (the agent serves the files, as today); never while
  `onceHeld`; ended before every action that starts or expects the main process, and before every
  process-state read. P7 checks that a `:store` that ran and ended leaves the main process's exit
  reasons, its task and the package's stopped state as they were; if not, O6's fallback.

### 3.9 L10. The update APK

From the reverted commit dd3d74c: `versionCode = findProperty("sunshine.versionCode") ?: 100` in
`app/build.gradle.kts`, `run.mjs apks` building a second APK with `-Psunshine.versionCode=101`,
and `apk.mjs --apk … --version-code 101`. Changed: the update is the **agent** build
(`app-agent-update.apk`), since the updated app must reach the world too; the host pushes it to
`/data/local/tmp/sunshine/` with the test data, and the driver installs it (the app is closed, so
nothing of the driver dies). After a scenario whose status says "updated", the host's reset
installs version 100 again (`install -r -d`, the data cleared as in every reset). The platform
checks the signature and keeps the data and the grants, as for a store's update.

### 3.10 L11. The known limits, the self-test (D9)

| Entry of `android/known-limits.json` | Removed by step |
| --- | --- |
| my-location: A withdrawn access found at a tap … | 4.5 |
| my-location: An access withdrawn while the app was in the background … | 4.5 |
| selftest-location: Step 29 allows access once, until the app is closed | 4.5 |
| selftest-device: Step 209 installs a newer version over the closed app … | 4.6 |

Each entry leaves in the commit that makes its test pass on the driver's job. Until the switch
(4.8) the in-process runner still fails these four; the shards leave the lifecycle set to the
driver's job, so each scenario is reported once and the gate sees it pass (5j; the merge refuses two
different results for one scenario, so it cannot prefer one). With the list empty (after 4.6 and
the switch), step 4.9 deletes `android/known-limits.json`, `android/scripts/known-limits.mjs` and
its test, the step in `ci.yml` and in `scripts/verify-local.sh`, the rule and the table entry in
`CLAUDE.md`, and the entries of `docs/trust-critical-files.md`. Task 6.2 moves here.

The self-test runs wholly on the driver from 4.8 on: the stub comes by `AgentComponentFactory`
(3b.5), the lifecycle stages act on the real `MainActivity` component, and step 209's "documented
fall-back" in the self-test's definition goes.

## 4. Stage 5: a restart of the device (L12)

**The phase.** At step 60, or after the armed end of step 219, the driver:

1. writes the checkpoint to its own files (`files/checkpoint.json`; `Carry.kt` of 5b00707, moved
   to the driver's run): S and the world's clock, the request log, the network, the storage's
   record, the device part's own (positions, the window, `onceHeld`, the jobs owed), the stub's
   state, the steps that ran, the phases. As in the salvage, a part that holds something that
   cannot be data (a rule with a lambda, a held request, a stated terrain or horizon) fails the
   step by name; parts become carriable when a scenario needs them. The saved-state bundle of the
   salvage goes: the platform holds none after a restart (step 60's text);
2. sends the status `phase` with `kind: reboot`, the next step and the checkpoint's path (not its
   content: the salvage put it on the command line), and ends its instrumentation.

The host (`emulator-run.mjs`, the salvage's `runScenario` / `runPhase` split with only the kind
`reboot`): `adb reboot`, `adb wait-for-device`, `sys.boot_completed` (limit 180 s), then at once
`am instrument … -e sunshine.resume true` without a reset. The resumed driver reads the
checkpoint, restores what the platform lost (the test location providers, the forced low storage,
the zone), checks what must have survived (airplane mode, the freezer's switch, the app's grants)
and goes on at the next step. The phases join into one entry.

**What persists where.** In the checkpoint: the world. On the device, by the platform: the app's
files and settings, its grants, the installed version, WorkManager's database. Lost by the
platform, on purpose: the processes, the task and its saved state, the scheduler's jobs.

**The process that the boot starts.** With work owed, the platform delivers `BOOT_COMPLETED` to
WorkManager's receiver, which starts the app's process before or after the host resumed the
driver [B]. Its `attach` reaches the driver's provider in a process without a run; the provider
finds the checkpoint and answers `resuming` instead of "no run". The agent then tries again every
200 ms, at most 45 s (under a background broadcast's limit of 60 s [B]), and never runs code of the app
meanwhile. The resumed run answers the attach; the arrival is expected (`broadcast
BOOT_COMPLETED`, L2), is taken at the resume's first idle and gets the checkpoint's S. WorkManager
schedules its work again, the job is pending without a network, and `DriverJobs` forces it when
the world's conditions hold: "Android then resumes a region download by itself" is observed, with
no launch. Without owed work no process starts, and an arrival is a fault as always. The host
never force-stops the app before the restart (that would cancel what the boot owes).

**Step 219.** The armed end as step 61 (the part written, the process ended), then the phase. What
"was written but not yet on the storage medium" is the world's cut: the agent writes only the part
that the world says reached the medium, and the restart is a clean one. Alternative considered:
end the emulator's process without a shutdown, which is a real loss of power. What then survives
depends on the guest's writeback at that moment, so one scenario would have two right outcomes
and the image could be damaged for the rest of the job. The cut stays a documented model (4.8).

**The job.** `android-restarts` ("Android: the restarts set on the driver"): the 7 scenarios and
the self-tests of steps 60 and 219, selected by their steps (the shards leave them out; 5l).

## 5. Probes before building

One CI job on a temporary branch (API 37, 31 and the android-10 profile), with the agent build and
the driver as they are, printing and asserting nothing, as `emulator-probe-lifecycle.sh` does. The
script is `android/scripts/emulator-probe-driver.sh`; a spike test of the driver gives the world
so that the agent runs.

| # | Question | Experiment | Decides |
| --- | --- | --- | --- |
| P1 | Does `am stack remove <taskId>` after Home end the process with `REMOVE TASK`, also on API 29 with a stack's id? Does a process with a foreground service live on? | launch, Home, remove; `exit-info`, `pidof`, recents; again during a download | step 54 |
| P2 | What does the platform keep after the agent's `SIGKILL` in front, in the background, and during a download (the task, `haveState`, a restart of the service by itself within 30 s)? Does `am kill` end the agent build's cached process? | three ends, `dumpsys activity activities`, the event log | steps 58, 59, 61; the expected starts |
| P3 | Is the app frozen in the background (`dumpsys activity` freezer lines, `am_freeze` events) and what happens to a call of the driver into it after 15 s? Which switch turns it off without a second boot? | Home, 15 s, a `settle` | L8 |
| P4 | The real WorkManager in airplane mode: does an enqueued download stay pending; does `cmd jobscheduler run -f` start it to its end with `Busy` counting it; after `SIGKILL` during the job, is it pending again and does the forced run start a process without an activity; does `timeout` stop it and leave it owed; does a force stop cancel it? | the agent build with the real WorkManager behind a flag of the spike | L6; else the fallback (mirror the network) |
| P5 | Who starts the process that attached before step 257's launch? | the two failing scenarios with `am_proc_start` lines printed at each attach | L2's table |
| P6 | After `adb reboot` with a download owed: does the platform start the app by `BOOT_COMPLETED`, when relative to `sys.boot_completed`, and does the agent's wait of 60 s hold without an ANR? Time of the restart. | one restart, the event log | L12 |
| P7 | Does a `:store` that ran and ended change the main process's exit reasons, the task, the stopped state, or a grant once's end (5 s after the last process)? Does `pm install -r` over the closed app with work owed start a process? | the probe's sections 3 to 5 with a `:store` call before each read; an update with a download owed | L9, step 209 |

## 5a. Stage 4.0 probes as run

Script `android/scripts/emulator-probe-stage4.sh` (kept beside `emulator-probe-lifecycle.sh`),
run by a temporary job on spike branch `claude/emulator-driver-spike-1797777089` (never merged) on
the profiles default (API 37), android-12 (API 31) and android-10 (API 29). It drives the delivered
release APK from the host with `adb root` (the google_apis images are userdebug), in airplane
mode, and prints `PROBE` lines; nothing is checked. Runs: 50637880792 (round 1), 50639459488
(round 2, with P5 from the driver), 50641244217 (round 3), 50642356560 (round 4, API 37 only). [M] below means measured in these runs.

**P1, step 54 (`am stack remove`).** [M] API 37 and 31: after Home, `am stack remove <taskId>`
ends the process at once; the task is gone from recents and from `dumpsys activity activities`.
Exit reason on 37: `USER REQUESTED`, subreason `REMOVE TASK`; on 31: `USER REQUESTED`,
description `remove task`. [M] API 29: `am stack remove` takes a *stack* id (`am stack list`
names the app's stack, id 1 in the run); with the stack's id the process and the task go; with the
task's id nothing happens (process and task stay). API 29 has no exit-info. Not measured: a
process holding a foreground service, because the forced download never became a foreground
job in airplane mode (P4); during a running (non-foreground) job on 29 and 31, removing the task ended the process.
- Confirms L4's step 54 on 30+; on 29 the driver takes the stack id from `am stack list` (the
  fallback in section 7 is not needed). The self-check reads exit-info only on API 30+.

**P2, steps 58, 59, 61 (`SIGKILL`, `am kill`).** [M] on all three levels, with the shell's root
`kill -9` standing in for the agent's own signal:
- In front: the process goes, the activity goes (no `ActivityRecord` left), the task's entry stays
  in recents without activities; nothing restarts the app within 30 s. Exit reason on 31 and 37:
  `SIGNALED`, status 9 (subreason `TOO MANY EMPTY PROCS` on 31, a label of the kill path, not a
  cause).
- In the background: the task and the activity stay, `state=DESTROYED`, `haveState=true` (29;
  31 and 37 print no `haveState` line); no restart within 30 s; the next launch brings the task to
  the front and restores ("Activity not started, its current task has been brought to the front",
  COLD, then `RESUMED`).
- `am kill com.sunshine.app` after Home (the process `previous`, `procState` 15 on 31): the
  process goes, the task stays. Exit reason on 37: `USER REQUESTED`, subreason `KILL BACKGROUND`;
  on 31: `USER REQUESTED`.
- During a forced job (P4; 29 and 31, see P4 for 37): the process goes; within 30 s nothing restarts it (the job needs a
  network); the work is owed again, see P4.
- Confirms L4 for 58, 59 and 61. Step 59's self-check "exit reason" must accept `USER REQUESTED`
  with `KILL BACKGROUND` (37) or without a subreason (31). The "process restarts by itself in
  front" risk of section 7 did not occur on any level.

**P3, the freezer (L8).** [M]
- API 31: `use_freezer=true`, `freeze_debounce_timeout=600000` (10 min). API 37:
  `use_freezer=true`, `freeze_debounce_timeout=10000`, `freezer_cutoff_adj=900`,
  `freeze_binder_enabled=true`. API 29: no freezer lines.
- After Home, 15 to 20 s, the app is the `previous` process (adj 700, below the cutoff) and is not
  frozen on any level, also with Settings opened in front of it (round 2: `isFrozen=false`, no
  `am_freeze` event). A Binder call into it (`content query` on its startup provider) answers in
  about 1 s on 31 and 37.
- `device_config put activity_manager_native_boot use_freezer false` shows `use_freezer=false` in
  `dumpsys activity` at once, without a boot (31 and 37).
- Round 3, the app behind three other apps (Settings, the dialer, Wi-Fi settings) for 25 s, so
  cached (`cch`): on API 37 it **is frozen** (`isFrozen=true`, freezable since 17 s); a
  `content query` into it answers in about 1 s and leaves it unfrozen and alive (the provider's
  acquisition unfreezes it). On 31 (debounce 10 min) and 29 it is cached and not frozen. A
  direct Binder transaction of the driver into a frozen agent was not tried (believed to fail
  with `freeze_binder_enabled=true`).
- Changes L8: the scenarios never put the app behind other apps (the driver intercepts what the
  app opens, 3b), so the app is at most `previous` and is not frozen within a scenario; only a
  cached app is, as on 37 behind three apps. L8 becomes: the host sets `use_freezer false` through
  `device_config` once per emulator (`dumpsys activity` shows it at once, no boot) as insurance,
  and `emulator-run.mjs` reads `use_freezer=false` before the driver runs; no `am unfreeze` path.
  Whether the `device_config` switch also stops freezing without a boot on 37 is checked by 4.2's
  first CI run (a cached agent, then a Binder call).

**P4, real WorkManager in airplane mode (L6).** [M] A region left incomplete in `regions.db`
(written by the probe as root before the launch) makes the app enqueue its work at the launch.
- The job stays pending: `Unsatisfied constraints: CONNECTIVITY` (37 also lists `FLEXIBILITY`,
  satisfied). All levels.
- On 29 and 31, `cmd jobscheduler run -f com.sunshine.app <id>` runs it at once ("Running job [FORCED]"):
  `onStartJob`, then "Starting work for sunshine.app.work.DownloadWorker"; it is still running
  after 11 s (timeout +9 min 48 s). WorkManager does not stop the worker for the unmet network.
  No foreground service appeared within 11 s (the worker's `setForegroundAsync` was not seen).
- A forced run with no process starts one for the job service (29, 31): `am_proc_start ... service
  {com.sunshine.app/androidx.work.impl.background.systemjob.SystemJobService}`, no activity.
- After a process end during the job (29, 31), the work is owed again under a **new job id** (id 0 became
  1, with `TIMING_DELAY` for the 10 s backoff, then `CONNECTIVITY` alone); `run -f` with the old
  id fails ("Could not find job 0"). Nothing starts the app within 30 s.
- `am force-stop` removes the app's jobs from the scheduler (no `JOB` line after it) and sets
  `stopped=true`; WorkManager's own database keeps the work, and the next start schedules it
  again (P6).
- `cmd jobscheduler timeout com.sunshine.app <id>` on a running forced job (31, 29, round 3):
  the job stops (`Running for` gone), the process lives on, and the work is owed again under a
  new id, pending on `CONNECTIVITY`. After a `SIGKILL`, `run -f` with the id read again starts a
  process for the job service (`am_proc_start ... service`).
- **API 34 and later put WorkManager's jobs in a namespace.** On 37 the job is
  `JOB androidx.work.systemjobscheduler:u0a234/0 ...`, and `cmd jobscheduler run -f
  com.sunshine.app 0` answers "Could not find job 0". WorkManager also logs "Application was
  force-stopped, rescheduling" at the next start after a force stop (its `ForceStopRunnable`).
  Round 4 (run 50642356560, API 37 only): with `-n androidx.work.systemjobscheduler`,
  `run -f` runs the job ("Running job [FORCED]", `onStartJob`, the worker starts), `timeout`
  stops it ("Stopping job: androidx.work.systemjobscheduler:u0a234/1 ..."; the process lives on;
  the work is owed again as id 2), and after a `SIGKILL` a forced run with the new id starts a
  process (`am_proc_start ... bound-service {.../SystemJobService}`; 29 and 31 name it
  `service`). So L6's mechanism holds on 29, 31 and 37.
- Confirms L6, with three changes: `DriverJobs` reads the job's id (and on API 34+ its namespace)
  from `dumpsys jobscheduler` before every forced run and every timeout, never once (WorkManager
  schedules the work under a new id after a process end, a timeout or a reschedule); the commands
  pass `-n androidx.work.systemjobscheduler` on API 34+; the dump's job header differs per level
  (`JOB #u0a145/0:` on 29 and 31, `JOB <namespace>:u0a234/0:` on 37), so the parser has a node test
  of each form.

**P5, the "agent not ready for store.run" attach.** [M] round 2, from the driver on API 37, the two
scenarios that failed so in 3b.6 ("... after the network returns", "... after the device
restarts"): the event log shows, in order, the driver, `com.sunshine.app:store` (content
provider, for step 257's files), its end, then the main process for `next-top-activity` (the
launch). No process of the app starts by itself. Both scenarios now pass step 257 and stop at
the stage-4 steps (58 and 60: `UnsupportedOperationException`). So the 3b.6 failure does not recur at
this head; its cause was not identified (3b.5's `DriverStore` end is the likely fix, not shown); L2's arrival handling is still needed for the platform's own starts (P4, P6), but
not for this case.

**P6, reboot with work owed (L12).** [M] `adb reboot` to `sys.boot_completed=1`: 28 s (37), 26 s
(31), 22 s (29). The platform starts the app by `BOOT_COMPLETED` through WorkManager's
`RescheduleReceiver` (`am_proc_start ... broadcast {.../RescheduleReceiver}`), 28 s (37), 14 s
(31) and 18 s (29) after `boot_progress_enable_screen`, so after `sys.boot_completed`. Not
measured: a 60 s attach retry in that process (needs the agent). Believed from the platform's
broadcast timeouts: a background broadcast's receiver gets 60 s before an ANR, and the
application's `onCreate` runs before the receiver; so the agent's wait for a resuming driver must
not block the main thread for 60 s. Changes L12: the agent answers `resuming` by retrying the
attach on a background thread for at most 45 s while the main thread is not held, or (simpler)
the resumed driver is started before the app can be: the host starts the driver right after
`sys.boot_completed`, which the measured gap of 14 to 28 s allows; the agent's retry stays as
the guard, bounded under the ANR limit.

**P7, `:store` and `install -r` (L9, step 209).** [M] `pm install -r` of the same APK over the
closed app with work owed: no process starts (all levels, 10 s), the job stays registered.
Not probed: whether a `:store` that ran and ended changes exit reasons, the task, the stopped
state or a grant once's end. It needs the agent build and the real once-grant dialog, which did
not fit the probe's box; P5's log shows `:store` ending (`am_proc_died`) before the main start,
which is the order L9 needs. This probe moves into build step 4.5 as its first check.

## 5b. Stage 4.1 and 4.2 as built

**4.1, the arrival and the end (L2, L3).**
- The agent calls `world.arrived(attach, pid)` after its core and `TestClock` exist and before
  `super.onCreate()`, so no code of the app has run (`AgentApplication`, `AgentSeam.arrived`).
  `WorldServer` sets the received reports to 0 (a new process counts its own from 0, R3.4) and
  hands the call to `DriverProcess.arrive`, which queues it and holds the Binder thread until the
  step thread takes it, at most 30 s (then the world's fault "the harness failed: … did not take").
- The step thread takes arrivals in step 51's and 56's waits, in every round of `Idle.waitFor`
  (`Device.AppProcess.takeArrivals`, nothing on the JVM and in-process) and in the lifecycle waits.
  Taking: the hosting type from `am_proc_start` of the pid (`activity` for `activity`,
  `top-activity`, `next-top-activity`; `service` for `service` and `bound-service`; `broadcast`;
  `content provider`), judged against `DriverProcess.expects`; the death link; the process becomes
  the current one (`agent`, `number`); the held call is released.
- An arrival outside the expected starts is still served and is a fault of the world, which fails
  the step: "the platform started the app's process for `<type>` `<component>`, which no step
  expected". A second process while one runs is the harness's fault.
- `am start -W` waits until the activity is displayed, which needs the arrival that the step thread
  takes: the launch runs the command on its own thread and the step thread takes the arrival,
  then waits for the activity's `RESUMED` (the agent's `ActivityState.state`, the AndroidX lifecycle
  state, new in `AppProbe.activity()`).
- The death notice of the current process runs `DriverProcess.ended`: `WorldServer.processEnded`
  cancels the process's timers in S and its requests in progress, and `RemoteAppSide.processChanged`
  forgets the last generation. The snapshot's generation is read with the attach number in its
  upper 32 bits (`RemoteUiSource`'s `epoch`), so a node of an ended process is stale in the next one
  (0 in the loopback: no change there).
- `expectEnd(reason)` and `awaitEnd(action)` open and close the end's window: the death notice
  within 10 s, then on API 30 and later the newest `reason=` line of `dumpsys activity exit-info`
  must contain the reason. Used by 4.3's steps.
- `seam.die`: the agent signals itself 9 on the Binder thread (`AgentSeam.handle`), for 4.3.
- Check on the JVM: `ArrivalTest` (the held call returns only after the take; the reports count
  from 0; the timers of an ended process never fire, the next process's timer with the same id
  does).

**4.2, the front and the background.**
- Step 51 on a running app: in front nothing; in the background the launcher's intent brings the
  task to the front with no arrival, and the step waits for `RESUMED`.
- Step 55: the Home key, then the activity's `CREATED` (stopped) and a drain of the main thread (the
  state is saved right after the stop).
- The keys (Home, sleep, wake) go through the shell's `input keyevent` (`DriverDevice.pressKey`).
  First run (spike 50645270021, run ids are of the branch `claude/emulator-driver-spike-1797781170`):
  `UiAutomation.injectInputEvent` answered false for Home on API 31
  and 37 (the platform's policy takes Home before any window), and on API 37 the sleep key injected
  so did not turn the screen off; the probes P1 to P6 had used `input keyevent`.
- The scenario's start force-stops the app after the world's settings (as before) and then drops
  what that process left (`DriverProcess.ended`); an arrival whose process ended while held is
  released and dropped. First run, API 37: after a scenario that ended with a download
  owed, the next scenario's time zone broadcast started the app's process for WorkManager's
  `RescheduleReceiver` (WorkManager enables it while work is owed); the force stop ended it, but its
  held arrival stayed queued and step 52 took it as an unexpected `broadcast` start. Resetting the
  receiver to its manifest's state was tried (run 50648194725): `pm default-state` is refused to the shell ("Shell
  cannot change component state", API 31 and 37) for a package that is not test-only.
- Step 56: fails in front; with a process, the launcher's intent; without a process but with a task
  (`dumpsys activity recents`), a start that expects an arrival.
- Step 57: `KEYCODE_SLEEP`/`KEYCODE_WAKEUP`, `dumpsys power`'s `mWakefulness`, then the activity's
  state; the keyguard is dismissed as in-process.
- Step 252: `EmuWindow.split` (shared) brings the app back over Settings through `DriverWindowApp.toForeground`, now step 56.
- L8, not built: `device_config put activity_manager_native_boot use_freezer false` is stored but not
  applied until the next boot. Run 50649281435: after the put, `device_config get` answers `false`
  on API 31 and 37, and on API 31 `dumpsys activity settings` still shows the freezer's
  `use_freezer=true` (API 37's dump shows no such line). Switching the freezer off therefore needs a
  reboot of the emulator after its setup (P6: 26 to 28 s to `sys.boot_completed`), which 4.7
  decides with the lifecycle set; no line went to `emulator.sh`. The steps of 4.2 passed with the
  freezer on (API 37 and 31).

**Results on CI (driver, spike branch).** Run 50649102428 (the code of these commits): API 37
23 of 23 (SpikeTest; my-location, offline-regions in the background and with the screen off, split
screen in portrait and landscape, the overlay in the background, the screen kept on after a return,
two overlay scenarios after the app was left, the time zone on a return, the map under the system
bars; the self-tests of steps 51, 55, 56, 57 and 252); API 31 19 of 23, the four others are the
split screen's, which needs Android 12L ("this device runs API 31", the in-process run's message).
Run 50649281435 repeated it with the freezer's state printed: the same results.

## 5c. Stage 4.3 as built

**The steps (L4).** All in `DriverProcess` (`DriverDevice.kt`); in-process and on the JVM the
steps run as before (`Device.AppProcess` keeps the old behaviour as its defaults).
- Step 54: Home (step 55), then `am stack remove <id>` with the id of the stack (API 29) or root
  task (API 30 and later, where an app's task is its own root task) that holds a live task of the
  app, from `am stack list` (`Stack id=`/`RootTask id=` headers, `taskId=N: com.sunshine.app/`
  lines). Without a foreground service the window expects `remove task`; afterwards no live task.
- Steps 58 and 61: `seam.die` by a one-way call; the agent signals itself 9. Step 58 waits for the
  end on the step thread; step 61's armed cut ends the process on the world's Binder thread before
  the writing thread runs again (`AppProcess.endAtCut`; in-process it stays a post at the front of
  the main queue), and the step thread meets the end in its waits.
- Step 59: `am kill com.sunshine.app` while the app is in the background (`AppProcess.endInBackground`;
  in-process it stays `endProcess(keepState = true)`); the live task stays.
- Step 254: `am force-stop`; afterwards no live task, and `dumpsys package` says `stopped=true`.
- The window: `expectEnd(reason)` notes the newest `exit-info` record, `awaitEnd(action)` waits
  10 s for the death notice, then (API 30 and later) up to 3 s for a newer record of the ended pid
  that says the reason: `remove task`; `(SIGNALED)`; `(USER REQUESTED)` and none of remove task or
  force stop (`am kill`, which API 37 subtypes `KILL BACKGROUND` and API 31 does not); `force stop`
  or `stop com.sunshine.app` (API 31's description). API 29 has no `exit-info`: the death notice alone.
- A call to the agent that finds the process gone while an end is expected is no failure: the
  `AgentLink` raises `ProcessGone`; `Idle.waitFor` takes the next round, a touch or a tap on a window
  counts as delivered (`RemoteUiSource`).

**Found on CI.**
- The recent apps are no guide to the app's task: after an end in front and after a force stop they
  keep the emptied task, and `pm clear` keeps them across scenarios. The first run (50652818465)
  took such a stale task for step 54 (`am stack remove 101` ended nothing, API 37) and failed step
  254's check that the task is gone. Hence `am stack list`, which lists only tasks in the hierarchy.
- API 31 writes the record of a process that signalled itself first with `reason=0 (UNKNOWN)` and
  completes it later; the check waits for the record that says the reason (3 s).
- WorkManager's `RescheduleReceiver` still starts the app's process for a time zone or boot
  broadcast in a later scenario (steps 51, 52, 257 in four scenarios, API 37): 4.2's finding, for
  4.4 (the real WorkManager decides what is owed).
- Step 42 fails on API 29 and 31 with "Unknown permission: android.permission.POST_NOTIFICATIONS"
  (a permission of API 33): the driver's clearing of the data, not 4.3's; open.
- Self-tests written for the in-process model fail from the driver where they read state that a
  real end removes: the stub's lifecycle log after step 59 (`life started resumed` only), step 2's
  `zone changed:` in a new process, step 61's `failed` write log (the process ends before the
  writer logs). They need D9's decision for the driver; unchanged.

**Results on CI (driver, spike branch `claude/emulator-driver-spike-1797785451`).** 56 scenarios
that use steps 54, 58, 59, 61 or 254 and 17 self-tests of these steps. Run 50652818465 (first
build): API 37 and 29 found the stale task and step 254's check, API 31 the record that comes as
UNKNOWN; run 50656460566 (`am stack list`, the touch delivered). Run 50656621717 (the record
awaited): API 37 53 of 73, API 31 52 of 73; every scenario that needs only 4.3's steps passed on
API 37 and on API 31 but two (below). The rest:
- Need 4.4 (real jobs): the four download resumes, "Step 58 lets the platform go on with the app's
  background work" (`ran:net`), and on API 37 four scenarios that the `RescheduleReceiver` start
  failed (steps 257, 52, 51).
- Need 4.5 (step 29's grant once): its self-test. Need 4.6 (step 209): five scenarios and its self-test.
- Self-tests of the in-process model (D9): steps 2, 54, 58 (in front), 59, 61 and 254 read the
  stub's log across a real end, which a new process starts afresh (`life started resumed`).
- Step 42 on API 29 and 31 (`POST_NOTIFICATIONS`, above): its scenario and self-test.
- API 31 only, once each, passed in the first run: "A later launch opens the map screen again"
  (step 79: the process ended unexpectedly during `time.settle`) and "A map tile whose writing the
  end of the process interrupted…" (step 177: `SQLiteReadOnlyDatabaseException` in `store.run`).
  Not yet understood.
- API 29 (runs 50656460566, once, and 50656621717, four times): step 54 found the task still live right after its removal; the
  task leaves the hierarchy a little after the death notice, so the check waits for it (2 s), a
  change built after these runs: run 50660288792 (at 0e2ca14) API 29 53 of 73: every scenario that uses step 54 passed; what failed is what fails on API 37 and 31 (4.4, 4.6, D9, step 42, step 29's self-test), and once "An elevation tile whose writing the end of the process interrupted…" (step 177, below).
- Step 177 on API 29 (run 50660288792) and API 31 ("A map tile whose writing…", once, above): `SQLITE_READONLY_ROLLBACK` (code 776) in `store.run`. Theory (medium confidence, not yet tested): step 61 ends the process inside the app's transaction, which leaves a hot rollback journal; the world's `Storage.read` opens the database `OPEN_READONLY`, and SQLite cannot roll a hot journal back on a read-only connection. In-process the writer's connection never died, so the journal was never hot. Proposed fix: open read-write without create, so that the check rolls the journal back as the app's next open would; for 4.5.

## 5d. Stage 4.4 as built

> Superseded in part by 5g: airplane mode from `DriverDevice.start`, the forced runs (`run -f`),
> `cmd jobscheduler timeout` and the job's id read before each of them are gone (5g.5, 5g.12).
> The real WorkManager, `AgentJobs`' report of its record and `DriverJobs`' record hold.

**Real jobs (L6).** The agent build initializes the real WorkManager (`HarnessPlatform(realWork = true)`,
set by `AgentApplication` through `LocalAppSide.realWork`) on the platform's job scheduler; the
in-process runner keeps WorkManager's test mode, `AppJobs` and `EmuJobs` unchanged, so either outcome
of 4.8 works.
- `AgentJobs` (agent) no longer wraps `AppJobs`: it observes WorkManager's own record
  (`getWorkInfosLiveData`, states enqueued, running, blocked) and reports each change over the seam
  (`world.work`: owed = any enqueued work, running = the tags of running work). It still answers
  step 213 (refuse a foreground start) and the storage broadcasts; it no longer syncs a scheduler.
- `DriverJobs` (driver) keeps the record across processes (`reported`, `processEnded`). Idle asks it
  at each round (`AppProcess.scheduleRound`, null on the JVM and in-process): when work is owed,
  none runs and the world's conditions hold (radio online, storage not low), it opens the expected
  start (`service`) if no process lives and runs `cmd jobscheduler run -f`; when a condition ends
  while a job runs, `cmd jobscheduler timeout`. A forced run or a timeout counts as work in progress
  for at most 10 s, then the driver gives up and logs it.
- The job's id is read from `dumpsys jobscheduler com.sunshine.app` before every forced run and
  timeout (`JobDump.jobId`, the app's uid as `u0a<n>`), since it changes after a process end, a
  timeout and a force stop (P4). The header is `JOB #u0a145/<id>:` up to API 33 and
  `JOB androidx.work.systemjobscheduler:u0a234/<id>` from API 34, where `-n
  androidx.work.systemjobscheduler` goes with the command. The parser's test is a JVM test
  (`JobDumpTest`), since the parser is the driver's Kotlin.
- The device is in airplane mode from `DriverDevice.start` on (`settings put global
  airplane_mode_on 1`; `cmd connectivity airplane-mode enable` on API 30 and later, `svc wifi`/`svc
  data disable` on API 29).
- The driver does not support step-level reads of the scheduler's constraints (`constraints()`
  fails the step): no scenario reads them on the emulator.

**`RescheduleReceiver` (4.2's finding).** `pm clear` keeps a component's run-time enabled state, so
WorkManager's `RescheduleReceiver`, enabled while work was owed, stayed enabled into later
scenarios, whose time zone or boot broadcasts then started the app. At each scenario's start the
driver has `:store` (the app's own uid; the shell may not call `pm default-state`) set every
component of the app back to its manifest's state (`store.resetComponents`), as a fresh install has it.

**The stub across a real end (D9).** The stub's elements and its watches live in the world, not in
the process: each change of an element writes the whole state to `world.stubKept` (on the driver
over the seam, `world.stubKeep`/`world.stubKept`; in-process and on the JVM the same `World`), and a
new process's `StubApp` restores it at construction, before its first activity, and registers the
watches again (`lifecycle`, `watch-zone`). The self-tests check the same strings as before.

**Step 42 on API 29 and 31.** `EmuPositions.reset` withdraws `POST_NOTIFICATIONS` only on API 33 and later.

**Results on CI (driver, spike branch `claude/emulator-driver-spike-1797790571`).** Run 50661967111 (b797261 with 16 more download scenarios,
89 in all; cancelled once its API 37 job had shown the screen left off, below): API 37 26 of 89. Run
50665487303 (with the screen woken at each start, f871644, spike branch only): API 31 69 of 89, API 29 14
of 89, API 37 69 of 89 (every D9 self-test passes there, step 61's included).
- Proven on API 31: the D9 self-tests of steps 2, 54, 58 (both), 59 and 254 pass across a real end
  (step 61's "after part of it" reads `log` where it expects `log failed` on API 31 and 29, and passes
  on API 37: the process ends before the writer logs, a race, open); step 42 and "Clearing the app's data…" pass; "A change of time zone takes
  effect at the next launch" passes (the `RescheduleReceiver` start is gone); no scenario that passed
  at 4.3 fails.
- Not working yet: real jobs. Every download that needs the platform's job (16 scenarios, API 37, 31
  and 29) fails the same way: the forced run does not become running work within 10 s (the launch
  takes 14 s, then the tile is not stored or the region stays at `Downloading 42 %`). Seen in the `WM-` log (API 37,
  run 50665487303): the forced job starts `DownloadWorker` and moves it to the foreground, and within
  0.7 s a `StopWorkRunnable` stops it with reason 7 (`STOP_REASON_CONSTRAINT_CONNECTIVITY`): the real
  network of airplane mode fails the work's network constraint. Which part stops it (the job's
  `onStopJob` or WorkManager's in-process `GreedyScheduler`) is not yet known; P4's probe worker may
  have had no constraint. A fix gives the agent's WorkManager the world's network (its `Trackers`) or
  no greedy scheduler, whichever the log shows; for the next round of 4.4.
- Found: a scenario that ends with the screen off (step 57) left it off for every later scenario,
  whose launches then stopped at CREATED (all three levels). The driver now has to wake the screen at
  each start; the spike's fix (`DriverProcess.awake`, reading `dumpsys power`) runs on API 31, but on
  API 29 every app scenario then failed at once with an `OutOfMemoryError` in the driver (a 7.3 MB
  allocation, heap limit 16 MB; the run before, without the fix, passed there, so probably the fix, not yet understood), so the fix is not on this branch; to redo with `PowerManager.isInteractive`.
- Step 29's self-test on API 29 and 31 (4.5) and step 209 (4.6) fail as before.

## 5e. Stage 4.4, second round

> Superseded in part by 5g: the network switched on only for forced work, the forced run's wait
> for the work's due time and the forced start's mark are replaced by the mirror and the soft run
> (5g.5, 5g.12). The reading of WorkManager's source, S as its clock, step 177's read and the
> screen's wake by `PowerManager.isInteractive` hold; the force-stop stamp is N6.

**Who stops the forced work (read in WorkManager's source, androidx-main, the pinned 2.12.0 has the
same parts).** Not the platform: a forced job (`run -f`) has its constraints overridden. Not the
greedy scheduler: `GreedyScheduler.onConstraintsStateChanged` stops only work it started itself (its
own `StartStopTokens`). It is `SystemForegroundDispatcher`: once `DownloadWorker` moves to the
foreground, WorkManager tracks the work's constraints itself (`WorkConstraintsTracker` over
`WorkManagerImpl.getTrackers()`) and calls `stopForegroundWork` with the reason of
`ConstraintsNotMet`. From API 28 the network constraint is `NetworkRequestConstraintController`,
which reads the platform's `ConnectivityManager` of `Trackers.context` directly (a network callback,
shared from API 30) and sends `ConstraintsNotMet(STOP_REASON_CONSTRAINT_CONNECTIVITY)` 1 s after it
heard nothing. In airplane mode that is the 0.7 to 1 s stop the log shows.

**Decision: the device's own network is on while the driver runs the app's forced work in an online
world** (`DriverDevice.realNetwork`, switched by `DriverJobs`): on, and the step waits until the
platform has a validated network with internet (at most 15 s), right before `run -f`; off again (airplane
mode) at the first round of idle in which no work is owed or runs, or the world's network ends,
and at the scenario's end. A world that goes offline while the work runs thus stops it the way a
real device does (WorkManager's own `onLost`, then the driver's `timeout`). QA-6 holds: the app's
requests go to the world's servers (`SimulatedHttp`), whatever the device's network.

The wait is for a *validated* network: `NetworkType.CONNECTED` becomes a request with
`NET_CAPABILITY_INTERNET` and `NET_CAPABILITY_VALIDATED`, so WorkManager stops the work (reason 7)
while the platform's own validation probe has not yet answered; the spike's first round waited for
internet only and lost most downloads on API 31 and 37 that way. The probe is the platform's, to its
own server; none of the app's or the test's requests leave the world.

**WorkManager's clock is S, and a forced run waits for the work's time.** After a process end the
download's next attempt is backed off (`runAttemptCount` counts the attempt that the end cut), and
WorkManager compared the backoff with the real clock ("Delaying execution ... being executed before
schedule"), so a forced run in the scenario's minutes of S did nothing. The agent's WorkManager now
reads S (`Configuration.Builder.setClock`), `AgentJobs` reports the work's next time
(`WorkInfo.nextScheduleTimeMillis`), and `DriverJobs` forces a run only once S has reached it. The
run then comes at the work's time: `DriverJobs` puts a timer of S there, so an advance stops at it
and idle's round starts the job (third round, below).

Alternatives considered:
- *The agent's WorkManager with `Trackers` that follow the world.* Not possible from API 28: the
  network controller is built from `trackers.context`'s `ConnectivityManager`, whose constructor is
  hidden, and the agent runs with the platform's hidden-API checks.
- *A network that is up but leads nowhere (an emulator network behind `iptables`).* Fails:
  WorkManager asks for a validated network, and a network that leads nowhere never validates. It
  also adds a root-only setup to every profile and changes what the platform's job scheduler sees
  for every scenario.
- *The device's network always following the world's radio.* The platform would then start the
  app's work by itself, at an instant that S does not know (L6's reason for airplane mode).
- *No foreground for the work under the harness.* Changes the app (non-goal).

**The screen at each scenario's start.** `DriverProcess.awake()` wakes the screen and dismisses the
lock screen at `DriverDevice.start` when `PowerManager.isInteractive` is false; step 57's waits read
`isInteractive` too. Not `dumpsys power`: `EmuShell.run` reads a command's whole output into the
driver's heap (`readBytes`), whose buffer doubles past the output's size; the 7,292,000-byte
allocation on the android-10 profile (heap limit 16 MB) is such a buffer (believed: the same
allocation size killed the in-process runner's Android 10 job once, in PR run 50600782386, at a
step that also reads a `dumpsys`). Any `dumpsys` of the driver can meet it on that profile; the
large ones (`activity`, `window`, `location`) are worth reading line by line (open).

**Step 177's read after an interrupted write.** The world's `Storage.read` opens the app's database
for writing, never creating it: after step 61's cut the database has a hot rollback journal, which a
read-only connection cannot roll back (`SQLITE_READONLY_ROLLBACK`, seen on API 29, 31 and 37); the
app's own next open rolls it back, and so does the step's read.

**The resumes after a process end (third round, open).** Built in `DriverJobs`: a run that the
process's end cut is owed at once (the platform may start the job again by itself, which the
process expects); the work's due time is a timer of S; the mark of a forced start is set before
the start, not after it (the app's greedy scheduler can run the work while the device's network
comes up, and the agent's report of that run came before the mark, which then held idle, and with
it S and the world's answers to the work, for 10 s); a process end clears a start that was given
up. Spike run 50681373296: "A download goes on by itself after the app's process ended" passes on
API 37; both resumes still fail on API 31 and 29 and the platform's resume on 37; the other nine
download scenarios pass on all three levels. Two causes remain, read in the runs' logs:

- *WorkManager believes every start follows a force stop.* `ForceStopRunnable` (2.12.0, read in
  its bytecode) compares the timestamps of the app's `ApplicationExitInfo` records of reason
  `USER_REQUESTED` (real time) with the stamp of its last detection, which it writes from
  `Configuration.getClock()`, which is S (5e), a year before the real time. Every earlier force
  stop thus counts again at every start of a process: WorkManager cancels and schedules its jobs
  again, which stops the job that the platform has just started for the process (`onStopJob`,
  reason 1, `CANCELLED_BY_APP`); the work is then backed off. Seen on API 31 and 37 in every
  failed resume. Options for the next round: the agent writes WorkManager's stamp
  (`last_force_stop_ms`) in real time before WorkManager starts, from the real time of the
  previous process's start (WorkManager's own internal key; a change of the harness's
  `LocalAppSide`, so with the harness's checks); or a clock for WorkManager in the real epoch that
  S moves (rejected so far: S stands still while real time passes, so the stamp falls behind
  later force stops).
- *The platform trims the app's empty process.* On API 31, with the device's network on for the
  forced work, other apps start and the platform ends the app's process that the job had started
  once it is empty (`Killing ...: empty #17`); the driver reports an end that no step expected.
  Options: allow an end with that reason while no activity and no work of the app runs (a
  platform's end like step 59's), or raise the platform's limit of cached processes for the run
  (`device_config put activity_manager max_cached_processes`).

## 5f. Stage 4.5 as built (first part)

**Step 26 after the launch goes through the settings on the driver.** `LocationApp.changeInSettings`
is the one way step 26 changes the location access once the app is launched (`EmuPositions.access`).
On the driver (`DriverProcess.changeInSettings`) the app goes to the background first when it is in
front (step 55), the change is made (`pm` flags, `revokeRuntimePermission`, `grantRuntimePermission`
through the shell's identity), and the app comes back (step 56) when it was in front. A change that
withdraws a permission the app holds ends its process: that end is expected, with the exit reason
`PERMISSION CHANGE`, and the return to the front is then a start of a new process into the kept
task. Every change goes this way, not only a withdrawal: a widening made while the app stays in
front ("Access granted in the system's settings shows the dot") failed on API 31 and 37 in spike
run 50678070214, because the app reads its access at its return, as on a device. The in-process
runner keeps its old behaviour: a withdrawal fails the step with the old message (its known limits
stay until 4.8).

**A grant once (L7), first end only.** `DriverProcess.start` (every launch and every return that
starts a process) first waits until the platform has taken back a location grant "only this time"
(`EmuPositions.awaitOnceTakenBack`, at most 15 s of real time, `ONCE_MS`); its failure names the
grants and the app's processes. Not built here: the wait before a forced job, step 52 or a use of
`:store`; the 60 s timer in the background and its self-test; L9's rules for `:store`; P7 (5h
builds them; step 52 is step 51 after a stored view, so it takes the launch's wait).

**Spike runs.** 50678070214 (first version) and 50679667191 (as built):

| Level | My-location scenarios (3) | Step 26 after the launch | Step 26 refused | Step 29 once |
|-------|---------------------------|--------------------------|-----------------|--------------|
| API 37 | pass | pass | pass | pass |
| API 31 | pass | pass | pass | pass (failed once in 50678070214: the grant was still held 15 s after the end; cause not found, the message now names the processes) |
| API 29 | pass | fails | fails | fails |

The three failures on API 29 are the level's (believed, from their messages, not compared with the
in-process runner's results on API 29): Android 10 has no approximate access, so a request with the
coarse permission held is granted without a dialog; no access once (`Only this time` came with
Android 11); and the refusal for good set by flags still shows the dialog (open).

The known limits of the two my-location scenarios and of step 29's self-test now pass on the driver
but still fail on the in-process runner, which PR CI's gate runs: their entries stay in
`android/known-limits.json` until the driver's job gates them (4.7) or the switch (4.8).

## 5g. L6 revised: the app's background work

This section replaces the mechanism of L6 as 5d and 5e built it (airplane mode, `run -f`, the
device's network switched on for forced work) and settles the two open causes of 5e's third round.
Nothing of it was run. **[S]** is read in source for this section (links at each fact; WorkManager
is `androidx-main`, and each part marked *2.12.0* was also found in the pinned
`work-runtime-2.12.0` classes with `javap`); **[M]** is measured in the runs that 5a to 5e name;
**[B]** is believed and has a probe in 5g.6.

### 5g.1 The decision

**The device's own network follows the world's radio, validates without a probe and reaches
nothing; the platform's job scheduler judges the network itself; the driver gives it only the
time, S.** In parts:

| # | Part | Replaces |
| --- | --- | --- |
| N1 | **The mirror.** The device's network is on whenever the world is online (the default of STEPS.md 4.1), from the driver's start on; step 5 `offline` is airplane mode, `online` its end; the step returns once the platform's default network has the state (validated internet, or none). | airplane mode for the whole run; `DriverDevice.realNetwork` around forced work |
| N2 | **Validated without traffic.** `captive_portal_mode` is 0: the platform marks a connected network validated without sending a probe. A firewall in the guest rejects every packet that leaves it, so no app of the image reaches a server. | the wait for the platform's validation probe to Google's server; the image's apps downloading |
| N3 | **A soft run, never a forced one.** `cmd jobscheduler run` without `-f` overrides the job's timing delay and backoff and nothing functional: the platform runs the job only if *it* counts the network as satisfied. The driver sends it when S has reached the work's time, never to override a condition. `cmd jobscheduler timeout` goes: a condition that ends stops the work as on a device (the platform's `onStopJob` and WorkManager's own tracking). | `run -f`, `timeout` |
| N4 | **Idle reads the platform.** While work is owed and the world's conditions hold and S has reached its time, idle waits until the work runs: started by the platform by itself, by WorkManager's in-process scheduler, or by the driver's soft run. | the mark of a forced start |
| N5 | **WorkManager's time is S in both of its forms**: its clock (as built) and its `RunnableScheduler` (new), so the in-process scheduler's delayed starts are timers of S. | delayed starts on the main looper's real time |
| N6 | **The force-stop stamp is real time.** After WorkManager's `ForceStopRunnable` ran in a process, the agent writes the real time into WorkManager's own record through WorkManager's own class, on WorkManager's own serial executor. | the stamp from S (5e's first open cause) |
| N7 | **An end of the app's empty process is the platform's own.** A process with no activity, no service and no running work may be ended by the platform at any time; the driver takes it as an expected end. | 5e's second open cause |

`AppJobs` and `TestDriver` stay with the JVM (and go from the emulator with the in-process runner,
4.8). One mechanism serves every scenario: no scenario gets a simulated scheduler on the driver.

**Why this is the best end state.** The defects of 5e all come from one disagreement: the world
says "online", the platform says "no network", and the driver overrules the platform (`-f`) for
the job while WorkManager, which also asks the platform, cannot be overruled. Each repair so far
kept the disagreement and patched one reader of it. With the mirror there is nothing to overrule:
the job scheduler, WorkManager's foreground tracking and the world agree, so the code under test
runs the paths of a device (the platform starts the job because its constraint is met, stops it
because the constraint ended, starts a process for it after an end), and the only thing the
harness supplies is what it must: time, because S is not the device's clock. QA-6 is untouched
(the app's requests are `SimulatedHttp`'s, whatever the device's network) and is now also true of
every other app on the image.

### 5g.2 Which scenarios need what

Counted with `node tools/spec/list.mjs --platform android` (1,247 scenarios).

| Set | Scenarios | Needs |
| --- | --- | --- |
| A region is stored complete before the launch (most of step 257's 69) or no region at all | about 1,200 | Nothing of the scheduler: no work is ever enqueued. The mirror costs them nothing (the network is on and stays on). |
| Work runs while the app lives: an incomplete region at the launch or a tap on `#download-button` (at least 41: `offline-regions` 22, `network-etiquette` 11, `platform-android` 5, `storage` 2, `common-states` 1); 12 of them also change the network or the storage (steps 5, 6, 7, 38), 1 uses step 213 | about 41 | The real WorkManager: its start of the worker, the foreground job and the notification, its stop when a constraint ends (reason 7, the storage broadcast), its restart when it returns. The paths that N1 to N4 make real. |
| The platform resumes work without the app: step 58 with a download (4: `offline-regions` "A download goes on by itself after the app's process ended"; `platform-android` "The platform resumes a region download after the process ends", "… after the network returns", "… after storage recovers") | 4 | The platform's start of a process for the job, with no activity; the job scheduler's own judgement of network and storage; WorkManager's clean-up of a run that the end cut; its backoff, on S (N3, N5, N6). |
| The same after a restart: step 60 with a download (2: `offline-regions` "… after the device restarted", `platform-android` "… after the device restarts"); the other 4 scenarios of step 60 and step 219's hold no work | 2 (+5) | `RescheduleReceiver` at `BOOT_COMPLETED`, then as above (stage 5). |
| Ends without owed work: step 58 (1 more), 59 (7), 61 (2), 254 (2), 209 (4, regions complete), 54 (40) | about 55 | Only N6: that a start after `am kill`, a removed task or a force stop (all `USER_REQUESTED`) is seen as WorkManager sees it on a device, once, and a start after `SIGKILL` not at all. |
| Step 5 without owed work (71 scenarios use step 5, 29 of them `goes`) | about 60 | The switch of the mirror, whose cost is real time only (5g.7). |

So six scenarios test the platform's restart of work, about 41 test WorkManager while the app
lives, and both sets need the same real parts. Option (e) below would split exactly these.

### 5g.3 The facts

| Fact | Status |
| --- | --- |
| Foreground work is tracked by WorkManager itself: `SystemForegroundDispatcher` listens with a `WorkConstraintsTracker` over `WorkManagerImpl.getTrackers()` and calls `stopForegroundWork` with the reason of `ConstraintsNotMet`. | [S] [`SystemForegroundDispatcher.java`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/foreground/SystemForegroundDispatcher.java) (`handleStartForeground`, `onConstraintsStateChanged`) |
| From API 28 the network controller is `NetworkRequestConstraintController(trackers.context)`: the platform's `ConnectivityManager`, `registerDefaultNetworkCallback` from API 30 (one shared callback), `registerNetworkCallback` on 28 and 29; met is `!blocked && request.canBeSatisfiedBy(capabilities)`; with no callback within 1,000 ms it sends `ConstraintsNotMet(STOP_REASON_CONSTRAINT_CONNECTIVITY)`; `onLost` sends it at once. No part of it can be replaced through `Trackers`. | [S] [`WorkConstraintsTracker.kt`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/constraints/WorkConstraintsTracker.kt), [`Trackers.kt`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/constraints/trackers/Trackers.kt); *2.12.0*: `SharedNetworkCallback` calls `registerDefaultNetworkCallback` and `canBeSatisfiedBy` |
| The job's network request for `CONNECTED` carries `NET_CAPABILITY_INTERNET` and `NET_CAPABILITY_VALIDATED`. | [S] [`JobInfo.java`](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/apex/jobscheduler/framework/java/android/app/job/JobInfo.java) (`setRequiredNetworkType`); WorkManager's own request [M] 5e |
| With `captive_portal_mode` = 0 (`CAPTIVE_PORTAL_MODE_IGNORE`) the network monitor answers its probe with success without sending one ("Validation disabled."), so the network becomes validated. The setting is read when the monitor of a network is built, so it must be set before the network connects. | [S] [`NetworkMonitor.java`](https://android.googlesource.com/platform/packages/modules/NetworkStack/+/refs/heads/main/src/com/android/server/connectivity/NetworkMonitor.java) (`getIsCaptivePortalCheckEnabled`, `isCaptivePortal`, the constructor); the same on API 29 and 31 [B], probe N-a |
| `cmd jobscheduler run` without `-f` sets `OVERRIDE_SOFT`: charging, battery, **storage not low**, the timing delay and idle count as met; connectivity does not, and the command answers `CMD_ERR_CONSTRAINTS` when it is unmet (API 36: after waiting up to 7 s for the connectivity signal). `-f` is `OVERRIDE_FULL`: everything counts as met. Same on Android 10, 12 and 16. | [S] `JobSchedulerService.executeRunCommand`, `JobStatus.SOFT_OVERRIDE_CONSTRAINTS` in [android16-release](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/apex/jobscheduler/service/java/com/android/server/job/JobSchedulerService.java), [android12-release](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android12-release/apex/jobscheduler/service/java/com/android/server/job/JobSchedulerService.java), [android10-release](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android10-release/services/core/java/com/android/server/job/JobSchedulerService.java) |
| A soft run still passes the implicit constraints (quota, the standby bucket, doze) before the job runs. | [B] (`isReady`), probe N-c |
| `ForceStopRunnable.isForceStopped` (API 30 and later) is true when an exit record of the app has the reason `USER_REQUESTED` and a timestamp at or after `last_force_stop_ms`; then `rescheduleEligibleWork` cancels **all** of WorkManager's jobs (`cancelAllInAllNamespaces`), resets the scheduled state, schedules again, and the stamp is written from `Configuration.getClock()`. Below API 30 it goes by an alarm, not by the stamp. | [S] [`ForceStopRunnable.java`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/utils/ForceStopRunnable.java), [`WorkManagerImpl.java`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/WorkManagerImpl.java); *2.12.0*: the same calls in the bytecode |
| The stamp is a row of WorkManager's **database** (`Preference`, key `last_force_stop_ms`, through `PreferenceUtils.setLastForceStopEventMillis`), not of the shared preferences file `androidx.work.util.preferences`, whose values are migrated into the database once. | [S] [`PreferenceUtils.java`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/utils/PreferenceUtils.java); *2.12.0*. Likely why 5e's spike "never wrote": a write to the file is not read (believed; the spike's code is not on this branch) |
| `WorkManagerImpl`'s constructor posts `ForceStopRunnable` to its task executor's serial executor; `getPreferenceUtils()` and `getWorkTaskExecutor()` are public members (library-group restricted, as `ExecutionListener`, which `AppJobs` uses). | [S] `WorkManagerImpl.java`; *2.12.0* |
| `am kill` and a removed task are `USER_REQUESTED` too [M] 5a P1, P2. So on a device WorkManager also "detects a force stop" once at the first start after steps 54, 59 and 254, and not after step 58 (`SIGNALED`). | [S] + [M] |
| WorkManager's clock is read for: the "before schedule" check of backed-off work (`WorkerWrapper`), `lastEnqueueTime`, the job's minimum latency (`SystemJobInfoConverter`: next run time minus now), the in-process scheduler's delay, and the stamp. Backed off is `ENQUEUED` with `runAttemptCount > 0`; the next time is `lastEnqueueTime` + 30 s × 2^(attempts − 1). A run that the process's end cut becomes `ENQUEUED` in `cleanUp` with its attempt counted and its enqueue time unchanged. | [S] [`WorkerWrapper.kt`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/WorkerWrapper.kt), [`WorkSpec.kt`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/model/WorkSpec.kt), [`SystemJobInfoConverter.java`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/background/systemjob/SystemJobInfoConverter.java), `ForceStopRunnable.cleanUp` |
| The in-process scheduler's delayed starts and its 90 min limit of a run go through `Configuration.getRunnableScheduler()` (the default posts to the main looper in real time); `Configuration.Builder.setRunnableScheduler` is public. | [S] [`GreedyScheduler.java`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/background/greedy/GreedyScheduler.java), [`TimeLimiter.kt`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/background/greedy/TimeLimiter.kt) |
| `createWorkManager(context, configuration, …, trackers, processor, schedulersCreator)` exists in 2.12.0 (restricted): a build of WorkManager with other schedulers is possible. | [S] [`WorkManagerImplExt.kt`](https://github.com/androidx/androidx/blob/androidx-main/work/work-runtime/src/main/java/androidx/work/impl/WorkManagerImplExt.kt); *2.12.0* |
| The emulator's images are `google_apis` (userdebug): the host has `adb root`. | [M] 5a |
| A packet filter in the guest that rejects everything but loopback leaves `adb` working on API 29, 31 and 37. | [B] (adb comes through the emulator's pipe; on an image where it is TCP through `eth0` the rule excepts port 5555), probe N-b |
| The platform ends the app's empty process when other apps start (`empty #17`, API 31) [M] 5e. An empty process holds no activity and no service; what it loses is memory that no scenario reads. | [M]; the exit record's reason for it per level [B], probe N-e |

### 5g.4 The options

**(a) Keep the real network on during forced work; fix the trims, the restarts and the stamp.**
- Verified: the nine download scenarios pass so [M]; the stamp's fix is N6 either way [S].
- It keeps `run -f`: the platform never judges the app's constraint, so "the platform resumes after
  the network returns" tests the driver's reading of the world, not the platform's. It keeps the
  flapping: each forced run is two switches of the radios, each a burst of the image's apps (the
  trims, the timing risk), and real requests of other apps leave the machine during a test run.
  The platform's own restart of a cut job on API 37 [M] races the driver's forced one for ever.
- Rejected: every remaining defect is a consequence of overruling the platform.

**(b) A network that the emulator validates but that reaches nothing.** Chosen (N1, N2).
- `captive_portal_mode 0`: [S] above; one setting, no server, no root.
- Reaching nothing: (b1) a reject rule in the guest's packet filter, set by the host as root after
  each boot [B]; (b2) the emulator started with a DNS server that does not answer (`-dns-server`),
  which stops what goes by name and needs no root [B]; (b3) the emulator inside a network namespace
  of the runner, the cleanest and the most plumbing (the adb server and every adb client must be
  inside) [B]. Chosen b1, with b2 as the fallback for an image where b1 breaks adb.
- A local validation server (`captive_portal_http_url`, `captive_portal_https_url` pointing at the
  host): works by [S] of the same file, but needs a server with a certificate the image trusts
  for the HTTPS probe; mode 0 needs neither. Not needed.
- Test networks (`cmd connectivity`, `TestNetworkManager`): they are not the default network of an
  app, and WorkManager listens to the default network [S]. Rejected [B, not probed].
- Risk: mode 0 behaves differently on API 29 (probe N-a). Fallback there: the local validation
  server, HTTP only (`captive_portal_use_https 0`).
- 5e rejected "a network that leads nowhere" because it never validates; with mode 0 it does.

**(c) WorkManager's clock real, S mapped onto the delays another way.**
- With the real clock, a run that a process end cut is backed off 30 s of *real* time from its
  enqueue [S]: each of the six resume scenarios would wait up to 30 s (60, 120 after further
  ends) while S says that minutes passed, and the time would not be the scenario's. A clock in the
  real epoch moved by S (5e's rejected idea, and its mirror image, real time plus S's advance)
  makes the work's due time depend on how fast the steps ran.
- The clock in S is the library's public seam for exactly this (`Configuration.Builder.setClock`),
  and its only wrong reader is the stamp, which N6 corrects at its source. `setRunnableScheduler`
  [S] is the second, so far unused, half of the same seam (N5).
- Chosen: clock and runnable scheduler on S; the stamp real.

**(d) WorkManager's test driver, or a custom `Scheduler`, with the platform's job scheduler kept
for the process starts.**
- Test mode (`WorkManagerTestInitHelper`) replaces the schedulers: no job exists, so nothing of
  the platform starts a process; the start would be the harness's (L6's old reason, still true).
- A custom build through `createWorkManager` [S] could keep `SystemJobScheduler` and drop the
  greedy scheduler or pass other `Trackers`; but the stop of foreground work does not go through a
  scheduler and its network controller ignores `Trackers` from API 28 [S], so it does not remove
  the cause, and the agent would run a WorkManager assembled by the harness from restricted parts.
- Rejected. Kept in mind only as the place to switch the greedy scheduler off if probe N-d shows
  that its starts cannot be made deterministic (they can by [S]: they are on S with N5).

**(e) The simulated WorkManager (`AppJobs`) on the driver for most scenarios, the real scheduler
for the few that test the platform's restart.**
- It is L1's two-runner question again inside one runner: about 41 scenarios would test the
  worker's foreground job, its notification and its stops against `TestDriver`'s model, the six
  against the platform, and a difference between them would have no owner. The nine download
  scenarios that pass on the real WorkManager today [M] show that the real one is not the
  expensive part; the mismatch of the network is.
- Rejected. The JVM keeps `AppJobs` as its model, as 4.8 says.

### 5g.5 The design

**The host, once per boot of the emulator** (`emulator.sh`; `emulator-run.mjs` refuses to start
the driver when a check fails):
1. Airplane mode on (so that no network connects before the settings hold).
2. `settings put global captive_portal_mode 0`; `settings put global private_dns_mode off`.
3. As root: reject rules for IPv4 and IPv6 on every packet leaving the guest except loopback (and
   except adb's port where probe N-b finds adb on TCP). Check: a connection from the shell to a
   literal address fails at once.
4. Airplane mode off; wait until the default network is validated. Check: `dumpsys connectivity`
   names a default network with `VALIDATED`, and no probe was sent (the monitor's log line).
The freezer's switch (L8) stays beside these.

**The driver's network (`DriverDevice`).** `mirror(state)` with the world's three states: *online*
(airplane mode off, wait for a validated default network, at most 15 s), *offline* (airplane mode
on, wait until there is no default network), *without internet* (step 7: offline for the device;
see below). Called by the radio's steps before they return, at the scenario's start (the world's
default or its first step) and at its end (back to online). The wait is a real-time wait of L5
(`real: network`). The app's own view stays the seam's `connectivity`, pushed by the same step
(D3): the app never waits for the platform's callback, only WorkManager and the job scheduler read
the device.
- Step 7 on the device is "no default network". Faithful enough for the three scenarios that use
  it (none holds owed work; they test the app's own reading, which is the seam's). A real
  unvalidated network (mode 1 behind the firewall) is possible later and not worth a second
  reconnect now; recorded as a model.
- Step 6 (mobile data): the device stays on its network; the transport is the seam's. Recorded.
- Storage (step 38) is already the platform's: the driver forces the storage monitor, which the
  job scheduler and WorkManager's `StorageNotLowTracker` both read.

**The scheduler (`DriverJobs`), per round of idle.** Its record is as built (owed, running, due,
from `world.work`; kept across a process end). With `holds` = the world online and storage not low:

| State | The driver |
| --- | --- |
| nothing owed, nothing running | nothing |
| work runs, `holds` | nothing |
| work runs, not `holds` | waits for the agent's report that it stopped (the platform and WorkManager stop it), at most 10 s, then fails the step by name: "the platform did not stop the app's work within 10 s of `<condition>`" |
| owed, not `holds` | nothing; an arrival is not expected |
| owed, `holds`, S before the due time | nothing; the timer of S at the due time stands (as built) |
| owed, `holds`, S at or after the due time, a process lives | waits up to 2 s for the work to run by itself (the in-process scheduler, or the platform's job); then `cmd jobscheduler run` (soft) with the id read from the dump; waits for the report, at most 10 s |
| the same, no process | opens the expected start (`service`), soft run at once, waits for the arrival and the report |

- The answer of the soft run is read. "Constraints not met" while the driver's mirror says online
  is the harness's failure, named ("the platform does not count the device's network as usable"),
  not retried in silence; "no job" after a force stop is the state "WorkManager schedules it at
  the next start" (as built).
- After a process end with a run cut, the due time is unknown to the driver (it is in the app's
  database): as built, the first soft run lets WorkManager answer "before schedule" and report
  the time. The platform's own restart of the cut job (API 37 [M]) is the same start, expected.
- No `timeout`, no `-f`, no mark of a forced start: `gaveUp` becomes a failure of the step that
  names the job's line of the dump, because with the mirror a start that does not happen is a
  disagreement worth reading, not a state to carry on from.
- Step 213 as built.

**The agent's WorkManager** (`LocalAppSide` with `realWork`, `HarnessPlatform`):
- `setClock` on S (as built); `setRunnableScheduler` on the agent's queue of the app's timers
  (D5), so a delayed start of the in-process scheduler is an entry that `Advance` sees and idle
  counts.
- **The stamp (N6).** Right after `WorkManager.initialize`, the agent posts one task to
  `WorkManagerImpl.getWorkTaskExecutor().getSerialTaskExecutor()`. It runs after
  `ForceStopRunnable` (same serial executor, posted in the constructor [S]) and calls
  `getPreferenceUtils().setLastForceStopEventMillis(System.currentTimeMillis())`. Why this equals
  a device: there the stamp is the real time of the last detection, and every later process
  checks "a `USER_REQUESTED` exit since then"; writing the real time after *each* check asks the
  same question, because a check that found nothing has ruled out every such exit before it. When
  WorkManager was started by the job service before the agent's platform exists, the task is
  posted at that start (the agent's `AppComponentFactory` or `AgentApplication.onCreate`, before
  the hold of L2 is released, so before any job can start work). API 29 has no exit records and
  uses the alarm: nothing to do there.
- `AgentJobs` as built (the observer and its reports); it loses nothing.

**Ends that the platform makes by itself (N7, amends L3).** A death outside a window is expected
when, at the death, the app had no activity in any state, no running work and no active job, and
(API 30 and later) the exit record is not a crash, an ANR or a signal the driver did not send.
The driver cleans up as for any end (L3) and goes on; a call that was in flight to the dead
process is answered as "no process" and the caller takes the route it has without one (`:store`).
A death with an activity, or while work runs, stays `AppEnded` as today. A self-test covers it:
the stub in a process started for a job, then `am kill` from the test as the platform's trim.

**What is a model now** (for D10's text): S is the scheduler's time (the soft run and WorkManager's
clock); the device's network reaches nothing and validates by a setting; steps 6 and 7 do not
change the device's transport or validation. No longer a model: whether the network constraint
holds, who starts and stops the job, the forced run.

### 5g.6 Probes first

One job on a spike branch, API 37, 31 and 29, printing only, in the style of 5a; N-a to N-c need
no agent (the delivered APK with the incomplete region of P4).

| # | Question | Experiment | If not |
| --- | --- | --- | --- |
| N-a | Does `captive_portal_mode 0`, set in airplane mode, give a validated default network after airplane mode ends, with no probe sent, on every level? How long does the network take (10 switches each way)? | `dumpsys connectivity`, the network monitor's log, timestamps | API 29: the local validation server; a switch slower than about 5 s: 5g.7's lazy rule |
| N-b | Does the reject rule leave adb, the test location providers and Play services' fused provider (steps 211, 212) working, and does anything of the image still reach a server (`tcpdump` on the host side or the guest's interface counters)? Does the rule survive airplane mode's switches? | the rule, then the lifecycle probe's launch; counters before and after 2 min | b2 (`-dns-server`), then b3 |
| N-c | With the network on and validated: does the pending job run by itself at once; after a `SIGKILL` during the job, does `cmd jobscheduler run` (soft) start a process for the job service inside the backoff; does it answer "constraints" in airplane mode and with the timing delay alone pending run; do quota, the standby bucket or doze stop it 10 min after the app was last in front; in airplane mode during a run, do `onStopJob` and WorkManager's reason 7 both come, and how fast? | P4's sequence with `run` in place of `run -f` | the soft run where it works and `run -f` only on the level that refuses, with the level named; or `-s` on API 31 and later |
| N-d | With the agent: after `initialize`, does the posted task write the stamp (print it before and after, in two processes), is "Application was force-stopped" logged exactly once after `am kill`, a removed task and a force stop and never after `SIGKILL`; does the job that the platform started survive the start? Does a delayed start of the greedy scheduler arrive through the runnable scheduler on S? | the two failing resume scenarios with WorkManager's log at debug | the stamp written from inside a wrapped `ForceStopRunnable` run of the harness's executor (the executor sees the runnable's class) |
| N-e | Which exit reason does the trim of an empty process carry on 31 and 37, and does it still occur with the firewall and a network that stays on (3 runs of the download scenarios)? | exit-info after the runs | N7's test by the app's state alone |
| N-f | The whole `offline-regions` capability and `platform-android`'s work scenarios, three times, on the three levels: the same result each time, the time per scenario against 5e's runs. | the driver's job | the cause by name; nothing is weakened (QA-2) |

### 5g.7 Risks

| Risk | Held by |
| --- | --- |
| The switch of the mirror is slow (seconds each way): about 71 scenarios use step 5. | N-a measures it. If the suite gains more than about 5 min: the device follows the world only from the first moment work is owed or a region is incomplete in the scenario's storage (the driver knows both before the launch), and is otherwise left online; the rule is exact because nothing but the app's work reads the device's network. |
| The platform starts the job at a real instant between two steps. | L2 holds a new process until D takes it; in a living process the worker's start is on the harness's executor, which idle counts, and the world answers its requests only inside D's loop. What can differ is only *which* of three starters won, not the state at idle (N-f repeats to show it). |
| The image's apps still start on every return of the network. | They reach nothing and fail at once; the network returns in few scenarios instead of around every forced run; N7 covers the trim that is left. |
| The soft run is refused by quota or the standby bucket. | N-c; the emulator charges (no quota while charging [B]); else the bucket is set once by the host (`am set-standby-bucket com.sunshine.app active`), recorded as a model. |
| WorkManager's restricted members change with a later version. | They are named in one file of the harness with the version beside them; the pin is 2.12.0 and a bump runs N-d's self-test (below). |
| A restart of the device loses the reject rule. | L12: the host puts the device in airplane mode before `adb reboot`, sets the rule after the boot, and the resumed driver ends airplane mode by the mirror. |

### 5g.8 The order of the build

Each step is green on the driver's job (API 37, 31, 29) before the next.

| Step | What | Check |
| --- | --- | --- |
| 1 | The probes N-a to N-c (no agent); their findings recorded here. | The job's output; every [B] of 5g.3 turned into [M] or the design changed |
| 2 | N6 and N5 in the agent; probe N-d as a self-test of the driver: three ends (`am kill`, `SIGKILL`, a force stop), each followed by a start, reading WorkManager's stamp and its log. | The self-test; "A download goes on by itself after the app's process ended" no longer shows `reason: 1` after step 58 |
| 3 | The host's setup (5g.5) and its checks in `emulator-run.mjs`; `node --test android/scripts/`. | The checks fail on an emulator set up the old way and pass on the new; N-b's counters at zero |
| 4 | `DriverDevice.mirror` in place of `realNetwork` and `airplaneMode`; the radio's steps call it. | The scenarios of steps 5 and 7 without work: as green as before; the time of a switch in the phases |
| 5 | `DriverJobs` by 5g.5's table: the soft run, the answer read, no `timeout`, no forced mark; the JVM test of the dump's parser unchanged, one more of the command's answers. | The nine download scenarios that pass today; the 12 with steps 5, 6, 7 or 38 during work |
| 6 | N7 with its self-test. | The self-test; three runs of the downloads on API 31 without an `AppEnded` from a trim |
| 7 | The four resumes after step 58. | Green three times in a row on the three levels (N-f) |
| 8 | 5d, 5e and L6's text marked as superseded where they differ; D6's line on background work, the risks' first row and question 3 of section 8 updated. | `openspec validate --all --strict` |

Steps 4.5 to 4.9 follow as section 6 has them; stage 5 takes L12's change below.

### 5g.9 What changes in L6, L8, L12 and the code

- **L6.** Its first bullet ("the device has no real network, so the platform never starts the
  work by itself") is replaced by N1 to N4: the platform may start the work by itself whenever its
  constraints hold, and that is expected. "The driver is the scheduler's clock" stays and becomes
  exact: the clock, and nothing else. The bullets on `run -f`, `timeout` and "airplane mode closes
  the last live path" go; QA-6's last path is closed by the firewall. The first alternative of L6
  ("mirror the scenario's network") is now the decision; its two objections are answered by the
  soft run (no real-time backoff is waited for) and by mode 0 (a switch needs no probe).
- **L8.** Unchanged in what it decides. Its host setup gains 5g.5's four lines, and the check
  before the driver runs reads them with `use_freezer=false`.
- **L5.** One more row: the mirror's switch (`real: network`, at most 15 s); the row "the job
  scheduler's backoff" reads "not waited for: the soft run".
- **L2, L3.** The expected start `service` is open whenever work is owed and the conditions hold,
  not only after the driver's run; N7's end.
- **L12.** Airplane mode before the reboot and the rule after it (5g.7); the resumed driver
  restores the mirror from the checkpoint's radio instead of checking "airplane mode survived";
  with work owed and the world online the job may run by itself after `RescheduleReceiver`
  scheduled it, and the resume's first idle waits for it by N4's rule.
- **Code.** `DriverJobs.kt`: `round` by the table; `jobscheduler("run", id)` without `-f`, its
  answer parsed; `stoppedAt`, `forcedAt` as a mark and `gaveUp` go; `processEnded` keeps its
  record. `DriverDevice.kt`: `realNetwork` and `airplaneMode` become `mirror`; `finish` returns
  to online. `AgentJobs.kt`: unchanged but for its header. `LocalAppSide.kt` (the `realWork`
  branch): `setRunnableScheduler`, the stamp's task. `HarnessPlatform.kt`: unchanged.
  `AgentApplication.kt`: the stamp's task also when the job service started WorkManager first.
  `DriverProcess`: N7. `emulator.sh`, `emulator-run.mjs` and their tests: the setup and its
  checks. `android/README.md` and `docs/implementation-overview.md`: the models of 5g.5. Nothing
  of `applib/` changes: the app's `WorkManagerWork` and `DownloadWorker` are as delivered.

### 5g.10 Open questions for the product owner

1. **Question 3 of section 8 changes.** The model "the device without a real network and the
   driver as the scheduler's clock" becomes "the device's network validates by a setting and
   reaches nothing; S is the scheduler's time; steps 6 and 7 do not change the device's transport
   or validation". The text of STEPS.md 4.8 that D10 asks approval for would say this.
2. **Root on the emulator.** The reject rule needs `adb root` on the test images (they allow it).
   If that is not wanted, the fallback is the emulator's DNS option, which stops less.

### 5g.11 As built: the probes N-a to N-c, N-e (step 1)

Run 50685848984 on spike branch `claude/emulator-driver-spike-1797804130` (never merged), the
delivered APK, `android/scripts/emulator-probe-network.sh`. [M] = measured there.

- **N-a [M], all three levels.** With `captive_portal_mode 0` set in airplane mode, the network
  that connects after airplane mode is validated and the monitor logs `Validation disabled.`;
  no probe is logged. The default network is the emulator's cellular one (`MOBILE`). Time until
  validated, first switch and then 10 switches (ms):

  | Level | First on | On (10) | Off (10) |
  | --- | --- | --- | --- |
  | 37 | 10 473 | 1 943 to 6 483, mean about 3 200 | 329 to 3 840, mean about 1 000 |
  | 31 | 2 735 | 142 to 2 356, mean about 1 060 | 79 to 1 427, mean about 670 |
  | 29 | 1 261 | 694 to 1 687, mean about 1 160 | up to 453, mean about 220 |

  So a step 5 (offline, later online) costs about 4 s of real time on API 37 and under 2 s on 31
  and 29. 71 scenarios × 4 s is under 5 min summed over the 13 shards: 5g.7's lazy rule is not
  taken; N-f's run times decide it again.
- **N-b [M].** The rule (inserted first in `OUTPUT`, IPv4 and IPv6, loopback accepted) survives
  20 switches of airplane mode; adb keeps working; the network stays validated after 2 min. The
  REJECT rule counted 160 to 410 packets in those 2 min (the image's apps trying), while the
  interface's sent bytes grew by 378 to 1 000 bytes (link-level traffic that does not pass
  `OUTPUT`: DHCP and neighbour discovery). No packet left from adb's port 5555 on any level (adb
  uses the emulator's pipe), so the rule needs no exception for adb. `toybox nc` to 1.1.1.1:443
  and `ping` fail at once. Not probed: the location providers under the rule (the driver's own
  scenarios cover them in step 4) and Play services' fused provider.
- **N-c [M] on 31 and 29; API 37 not read** (the probe's job lookup found no job there; round 2).
  - Online, the app's work starts by itself at the launch (`START … SystemJobService`).
  - After `SIGKILL` during the work, the job waits on `TIMING_DELAY` (the backoff), and the soft
    run (`cmd jobscheduler run` without `-f`) answers `Running job` and starts a process for the
    job service (`am_proc_start … service`). So the soft run overrides the backoff.
  - In airplane mode the soft run answers "has functional constraints but --force not specified":
    the platform judges the network, as N3 needs.
  - Airplane mode during the work: `onStopJob` and WorkManager's `reason: 7` within about 0.2 to
    0.35 s.
  - With the release app (real clock) the platform's own restart after the `SIGKILL` came after
    about 3 s and was `canceled` by WorkManager at once, which then scheduled the work again under
    a new job id: WorkManager's reconciliation at a start, on a real device too.
  - Standby bucket 10 (active) and the emulator charging on all levels; the quota was not probed.
- **N-e [M].** No `am_kill` of the app in these runs (no trim).

Design changes from step 1: the reject rule has no exception for adb's port; nothing else.

Round 2 (run 50687788757): the probe's N-c on API 37 still found no job of the release app (the
app's work did not show in `dumpsys jobscheduler` after the launch; the soft run had no id), so
N-c on 37 stays unread; the driver's own runs below answer what it asked there.

### 5g.12 As built: N5 and N6 (step 2), the host's setup (step 3)

- **N6** is in `HarnessPlatform` (not `LocalAppSide`): right after `WorkManager.initialize`, on
  API 30 and later, a task on WorkManager's serial task executor writes the real time into
  `PreferenceUtils.setLastForceStopEventMillis`. The platform is built in the agent's
  `Application.onCreate`, before any component of the process, so a process that the job service
  started takes the same path; nothing in `AgentApplication` is needed.
- **N5** is in `LocalAppSide`'s `realWork` configuration: a `RunnableScheduler` whose delayed
  starts are timers of the world's clock (S), labelled `WorkManager: a delayed start`.
- **The host's setup** is in `emulator-run.mjs` (`prepareNetwork`, run with `--driver` after the
  device's check), not in `emulator.sh`: only the driver's run uses it, and the in-process runner
  that PR CI still runs keeps its network until the switch (4.8). As root, in airplane mode:
  mode 0, private DNS off, the reject rules first in `OUTPUT` (once), then airplane mode off; the
  run fails when no network is validated within 60 s (the first switch after a boot took more
  than 15 s on API 37, run 50689673471) or when a connection to 1.1.1.1:443 goes
  through. The commands are tested by `node --test` (`networkCommands`, `airplaneCommand`,
  `hasValidatedNetwork`).
- **N-d [M] on API 37** (run 50687788757, `emulator-run.mjs --driver`, WorkManager's debug log,
  without the mirror): the host's setup logged "validated in 2.3 to 4.1 s without a probe,
  nothing leaves the device" before each scenario; the 11 work scenarios all passed, both resumes
  after step 58 among them (the platform's resume was open on 37 before). WorkManager never
  logged a force stop ("Application was forced stopped": 0 in every scenario), so N6 holds. The
  step's literal check failed all the same: after step 58 the new process logs "Found unfinished
  work, scheduling it" and then `StopWorkRunnable … reason: 1`. That `1` is the platform's
  `STOP_REASON_CANCELLED_BY_APP`, not a force stop: WorkManager's reconciliation at its start
  cancels the platform's own restart of the cut job and schedules it again under a new id, as N-c
  measured with the release app on a real clock. A device does the same, so the check becomes
  "no force stop detected after step 58"; `reason: 1` after a `SIGKILL` is expected.
- **N-d [M] on API 31 and 29** (run 50689687372, the same 11 scenarios run on every profile by a
  spike's switch): on 31, 10 of 11 passed, both resumes after step 58 among them (open on 31
  before); the eleventh is the notification permission's scenario, which needs API 33 (the
  profile's, not the driver's). No force stop detected and no `reason: 1` on 31. On 29 the first
  scenario passed (98 s) and every later one failed before its start: the host's setup found no
  validated network after airplane mode. The old driver had switched API 29's radios off one by
  one (`svc`) at the scenario's end, and airplane mode's end does not switch them on again. Fixed:
  on API 29 the host's airplane command also switches both radios; with the mirror the driver
  leaves the network on at the end anyway. [B] until the next run on 29.
- **The host's setup [M]**: validated after 0.15 to 4.1 s on 37, 1.3 to 1.6 s on 31, 2.2 s on 29;
  the reject rule counted 500 to 1 100 packets per run of 11 scenarios (the image's apps), and
  the connection check never went through.
- **The mirror (step 4)** is `DriverDevice.mirror(online)`, in place of `realNetwork` and
  `airplaneMode`. The radio's four steps call it before they push the seam's state (step 7 and
  `offline`: airplane mode; `online` and step 6: on); the scenario's start and its end set it
  online, so a scenario without step 5 or 7 never switches. It returns once the platform has a
  validated default network with internet, or none, at most 15 s; else the step fails by name
  (the old `realNetwork` only logged). API 29 switches its radios one by one, as before (a shell
  cannot send the airplane-mode broadcast). `DriverJobs` no longer touches the network; its
  forced run stays until step 5. The time of a switch is in the phases as `step 5` and `step 7`;
  no row of its own in L5's real waits yet.
  Measured (run 50689673471, 33 scenarios of steps 5 and 7 without work, run on every profile by
  a spike's switch): API 37 32 of 32 that started (the 33rd met the host's 15 s limit, since
  60 s); API 31 31 of 33, the two failures step 44's window of a profile that is not theirs;
  API 29 not judged: every scenario's app ran out of its 16 MB heap at step 1, the default
  profile's scenarios on the `android-10` image. `step 5` takes 0.1 to 0.4 s when the scenario
  only goes offline and 2.9 to 7.7 s (mostly 3.2 to 4.5 s) on API 37 when it also comes back
  online; step 7 about 0.3 s. Within 5g.7's budget: the lazy rule stays untaken.
- **The scheduler (step 5)**, `DriverJobs.round` by 5g.5's table: no `-f`, no `timeout`, no mark
  of a given-up start. Work that runs after a condition ended is stopped by the platform and
  WorkManager; the round waits for the agent's report, at most 10 s, then fails the step by name
  with the job's line of the dump. Owed, due work with a process alive gets 2 s to start by itself,
  then the soft run; without a process the soft run comes at once and its process is expected. A
  start that does not lead to a run within 10 s fails the step with the job's line; an answer
  that names constraints fails at once ("the platform does not count the device's network as
  usable"), unless it comes in the first 10 s: the job scheduler learns of a network that just
  validated a moment after the platform's default network has it, so the soft run is tried again
  until then. `JobDump` gained the job's line and the answer's reading, with JVM tests.
  Measured (run 50689940427, without the retry; the 11 work scenarios and the 25 others of steps
  5, 6, 7 and 38 in `offline-regions`, `network-etiquette`, `storage` and `platform-android`, run
  on every profile by a spike's switch): API 37 36 of 36; API 29 35 of 36 (the one the notification
  permission's, API 33), both resumes after step 58 among them; API 31 34 of 36, one the notification
  permission's (API 33), one "The platform resumes a region download after the network returns",
  whose soft run right after step 5 `online` was refused for constraints: the race the retry
  answers [B] until run 50692272567 on branch `claude/emulator-driver-spike-jobs-1797812000`. No
  force stop detected on either level; `reason: 1` twice on each, after step 58 (expected, N-d).

### 5g.13 As built: the retry (step 5), N7 (step 6), the resumes (step 7), step 8

- **The soft run's retry [M]** (run 50692272567, the 36 scenarios of step 5's run on every
  profile by a spike's switch): API 31 35 of 36, "The platform resumes a region download after the
  network returns" among them; API 29 35 of 36; API 37 35 of 35 that started. The one failure on
  31 and 29 is the notification permission's scenario (API 33, the profile's). On 37 the first
  scenario did not start: right after the boot `adb root` answered "unable to connect for root:
  closed" while adbd restarted. `emulator-run.mjs` now tries `adb root` three times, each followed
  by `wait-for-device` (`rootAdb`, with a node test).
- **N7 (step 6)** is in `DriverProcess.died`: a death outside a window is the platform's own end
  when the event log's newest `am_kill` of the process's pid gives the reason `empty #<n>` (the
  platform's own class of a process with no activity, service or provider) and no work of the app
  runs by the agent's last report (`DriverJobs.workRuns`); it is then expected, and logged as "the
  platform trimmed the app's empty process". `KillLog` parses the event log (JVM tests: the
  newest kill by pid; the reason before the fields that newer levels add; only `empty` counts).
  Not built as 5g.5 planned: the self-test with `am kill` from the test, since `am kill` logs
  "kill background", not "empty", and a real trim on demand needs the platform's cached-process
  limit changed. N7 is covered by the parser's tests and by the spike's count of trims taken
  (0 in the 36 runs of step 7). An in-flight call that meets the death before `died` runs still ends as
  `AppEnded`; nothing runs in an empty process, so it is not expected.
- **The four resumes after step 58 (step 7)**, three rounds on each level (run 50694674328):
  12 of 12 on API 37, 31 and 29 each, with N7 and without a retry of a run: green three times in
  a row on the three levels (N-f). The platform's trim of the empty process did not occur in these
  runs (0 taken by N7). A second run with L9 (run 50695564898) passed the four once more on 37 and 31.
- **The mirror's scenarios without work on API 29 by their own profile** (`android-10`, run
  50694674328, without the spike's switch): 3 of 3 (the level's own scenarios: the app runs on Android 10, the request names precise and
  approximate access, back on the map makes the next start a launch). None of them uses step 5 or
  7: on API 29 the mirror is judged by the work scenarios of step 5's run (35 of 36, above) and
  the resumes (12 of 12). The default profile's scenarios stay unjudged on the `android-10` image
  (its 16 MB heap, 5g.12).
- **Step 8**: the superseded parts of 3.6 (L6), 5d and 5e are marked; D6's line on background
  work, the first risk of section 7 and question 3 of section 8 follow 5g.

## 5h. Stage 4.5 as built (second part)

**L7's second end.** `DriverProcess.onceLeft` runs when the app leaves the front (step 55, step 57
in front) with a location grant "only this time" held (`EmuPositions.onceHeld`): it puts a timer of
S at 60 s (`ONCE_SESSION_MS`, the platform's `OneTimePermissionUserManager` default), labelled "the
platform takes back the access granted only this time". The app's return to the front (step 56,
the screen on again) or the process's end cancels it. When an advance of S reaches it, the next
round of idle expects the end (`one-time permission revoked`; the record's reason as each level
writes it), waits for the death on real time, at most 90 s (`ONCE_END_MS`; measured 60 to 67 s
after the app left the front), and then for the grant's end. When the platform ends the process
first (60 s of real time while S moved less), the scenario fails as the harness's failure "the
platform took back the access granted only this time after <n> s of real time in the background,
while S had moved only <m> s (L7)". The self-test (3.7) is on a spike branch only, run 50695230291
(branch `claude/emulator-driver-spike-l7-1797809513`): the scenario passed on API 37 and 31, twice
each, in 72 to 92 s; step 3's two minutes took 60 s of real time, the platform's record was
`one-time permission revoked` (`am_kill`, adj 700 and 900; exit reason 8, `PERMISSION CHANGE`), and
after step 56's new process the dialog was shown again. The host counted it "not as expected" with
"no verdict from the device: it passed without one": the driver does not send the self-test's
verdict yet (the self-test's switch to the driver is 4.8). It joins `selftest/location.feature` with the switch (4.8): the in-process runner, which
PR CI still runs, cannot pass it, and a known limit for it would need the product owner's approval.
It needs `@limit-100s`, since the platform's 60 to 67 s exceed a step's 60 s.

**L9.** `:store` starts only once no grant "only this time" is held (`DriverStore`'s `beforeStart`,
the wait of L7's first end), and ends before every action that starts the main process
(`DriverProcess.beforeStart`: the launch and step 52 through it, the return without a process,
the soft run of a job without a process); it already never ran beside the main process (the agent serves the files then)
and ended at the scenario's end and before `pm clear`. So a `:store` never holds a grant once
alive, and P7's question about the grant's end does not arise. Before every process-state read is
not built: no such read happens without a step that first ends `:store`.

**P7, the part not probed before** (run 50695564898, API 37 and 31; a `:store` started by `content
call` and ended by `SIGKILL`, as `Process.killProcess` ends it) [M]: the start of `:store` clears the
package's stopped state (after a force stop: `stopped=true`, then `false` while `:store` runs and
after it ended), as design-stages-2-3's O6 note expected; the task stays (1 before, 1 after); no job
appears; the exit records gain one of `com.sunshine.app:store` (`SIGNALED`; on API 31 with the
subreason `TOO MANY EMPTY PROCS`), and the main process's records stay as they were. The driver's
exit check reads the record by the main process's pid, so it is not affected. The stopped state
is a change that no step makes: `DriverStore.end` now stops the package again (`am force-stop`,
which with no process of the app writes no exit record) when it was stopped before `:store`
started, e.g. after step 254 or before the first launch. Proven on step 5's 36 scenarios and step
254's two in run 50696825025 (branch `claude/emulator-driver-spike-store-1797810499`): API 37 38 of 38; API 31 37 of 38, the one the notification permission's
(API 33). The probe's cases after a `SIGKILL` in the background were
not judged: the agent build, launched without the driver, ended its own process.

**Step 61's self-test** is unchanged: its expected value waits for the product owner's choice.

## 5i. Stage 4.6 as built: the update (L10)

**The APK.** `app/build.gradle.kts` takes the version code from `sunshine.versionCode` (100 without
it). `run.mjs apks` builds the agent build once more with `-Psunshine.versionCode=101` and keeps it
as `app/build/outputs/apk/agent-update/app-agent-update.apk`, before the normal build writes the
agent build of version 100 again; `apk.mjs --apk <file> --agent --version-code 101` checks it (the
release APK's checks, the agent's classes required instead of forbidden). Both from dd3d74c, with
the change of 3.9: the update is the agent build.

**The install.** `emulator-run.mjs --driver` pushes the update APK to the device's folder with the
test data; `DriverProcess.update` (step 209, which already fails while the app runs) ends `:store`,
runs `pm install -r -t` on it and reads `pm list packages --show-versioncode` for 101. After every
scenario of a driver run the host reads the installed version code and, when it is not 100,
installs `app-agent.apk` again (`install -r -d -t`), logged as "the app's version 101 replaced by
100 again".

**Deviations from 3.9.** The host finds an update by the version code, not by an "updated" status
of the driver (one read, and it also catches an update of a scenario that failed after step 209).
No end window: the app is closed when step 209 runs, so nothing ends. No check of the data's
inode: the shell cannot read the app's private folder on a release-like build; the scenarios'
own checks (the kept tiles, places, settings and view) prove the data stayed.

**On CI** (spike run 50701005415, branch `claude/emulator-driver-spike-update-1797812579`; the
first run 50700498674 was cancelled while queued, superseded by this one): the four update
scenarios (storage twice, common-states, map-screen) pass on API 37, 31 and 29, 19 to 71 s each,
and the app is at version 100 after each. Step 209's self-test (`--selftest --feature device`):
its scenario passes its steps and its `@fails-at` scenario fails at step 209 with "the app is
running", on all three levels; the host still counts both "not as expected", since the driver
sends no verdict yet (4.8). So the entry `selftest-device: Step 209 installs …` stays in
`android/known-limits.json` until the self-test moves to the driver (4.8): PR CI's in-process
self-test still runs it and still fails it.

## 5j. Stage 4.7 as built: the lifecycle set in its own job

**The set.** `lifecycleOf` in `emulator-run.mjs`: a scenario with a step 54, 58, 59, 61, 209 or 254,
or a step 26 after a launch (51, 52), and with no step 60 or 219. Of D8's 67 scenarios, 60; the
seven with a restart of the device (60, 219) stay in the in-process shards until stage 5. No
scenario of the set has a device tag, so all run on `default`; none has step 29 "once" (only the
self-test does). `--driver --lifecycle` runs the set (part `lifecycle`, `lifecycle-<n>` with
`--shard`); without it the shards of `default` leave the set out, a selection (`--name`, `--rule`,
`--failed`, ...) still finds them, and `--plan` counts each scenario in exactly one job (the plan
now reports "60 of the lifecycle set on the driver").

**The job.** `android-driver` in `ci.yml`, beside the shards of `android-emulator`: the driver's
APKs (`app-agent.apk`, `app-agent-update.apk`, `driver-agent.apk`) come from `android-build` as the
artifact `android-driver-apks`, the emulator of `default`, `emulator-run.mjs --driver --lifecycle`,
the part `android-report-part-lifecycle` for `report-android`, which now needs it. One job, not
sharded: the set took 925 s of scenarios (mean about 13 s, at most 23 s) in spike run 50701005415,
so about 20 min with the boot; the shards of `android-emulator` lose 60 scenarios. The job adds one
to a pull request's jobs; the runner's cap of 20 queues, it does not fail. `verify-local.sh` runs
it after the shard on the same emulator (`--compiled`) and merges `lifecycle.json`.

**The merge (deviation from 3.10).** `tools/checks/merge-reports.mjs` refuses a scenario reported
twice with different results, so the merge cannot prefer the driver's result; instead each
scenario of the set is run and reported once, by the driver's job.

**The known limits.** The set passed 60 of 60 on API 37 in the spike run, both my-location
scenarios of step 26 among them; the run failed only because these two still stood in
`android/known-limits.json` ("passed, but ... lists it as a known limit"). Their two entries leave
in this commit: with them gone, `known-limits.mjs` passes on PR run 50699714564's report with the
spike's 60 results in place of the shards'. The two self-test entries (step 29 "once", step 209)
stay until the self-test moves to the driver (4.8). The test of the repository's list in
`known-limits.test.mjs` asked for entries in both lists; it now asks for at least one entry,
since the scenarios' list is empty.

**L8 decided: the freezer stays on, no reboot.** `device_config` applies `use_freezer false` only
after a reboot (5b), which costs about 30 s a job and changes the emulator from the one the other
jobs use. It is not needed: the scenarios never put the app behind other apps, so the app is at
most the `previous` process and is not frozen within a scenario (P3); no failure of a driver run so
far (4.2 to 4.7, on API 37, 31 and 29) came from the freezer, and the 60 of the set passed with it on. So
`android-driver` boots once, `emulator.sh` stays as it is, and `emulator-run.mjs` does not read
the freezer's state. Should a frozen agent ever fail a call, the driver reports it as a failed
step; stage 5's restart of the device (steps 60, 219) reboots anyway and can set the switch then.

## 5k. Stage 4.8: the full comparison as run

**What ran.** Spike run 50708644664 (branch `claude/emulator-driver-spike-compare-1797818000`, from
fd774ab, never merged): the build's driver APKs, then each emulator scenario of PR CI's plan and
the self-test from the driver, sharded as PR CI shards them: `--driver --shard n/13` on `default`
(the 938 scenarios outside the lifecycle set), `--driver --selftest --shard n/4` (608), and the
part `shard-14` with `--profile` android-10, android-12, android-13 and no-play (9). The lifecycle
set (60) already runs on the driver in PR CI. The in-process side is PR run 50705225485 (head
aeeb3de; its android-10 job failed once with the known OutOfMemoryError at step 1 and passed on
its one re-run). Compared per scenario by name, and per self-test scenario by its verdict. Not
compared: the timing scenarios (25) and the cases on the emulator (185): `--driver` refuses
`--cases`, and `--timing` would run them through the in-process class; both stay to do before the
switch. Shard 13 died before its first scenario (sdkmanager's "Error reading Zip content", an
infrastructure fault) and passed its setup on its one re-run.

**Counts.** Scenarios: in-process 1007 of 1007 passed (shards 1 to 14 and the lifecycle part);
driver 936 of 947 passed (the same scenarios without the lifecycle part). Self-test: in-process 606 of 608 as expected, driver 593 of 608. Every difference:

| Scenario | In-process | Driver | Cause | What follows |
| --- | --- | --- | --- | --- |
| map-screen: The last view is kept across a restart of the device | passed | failed, step 60 | stage 5 (L12): the driver refuses a restart of the device | stage 5 |
| offline-regions: A download goes on by itself after the device restarted | passed | failed, step 60 | stage 5 | stage 5 |
| platform-android: A start after a device restart is a launch | passed | failed, step 60 | stage 5 | stage 5 |
| platform-android: The platform resumes a region download after the device restarts | passed | failed, step 60 | stage 5 | stage 5 |
| storage: Kept tiles and regions are still there after a device restart | passed | failed, step 60 | stage 5 | stage 5 |
| storage: Saved places, answers and settings are still there after a device restart | passed | failed, step 60 | stage 5 | stage 5 |
| storage: An elevation tile whose writing a power loss interrupted is not stored and is fetched again | passed | failed, step 52 (`world.storageCut`) | stage 5: the cut is step 219's power loss, a restart | stage 5 |
| my-location: A tap with the device's location switched off shows the notice | passed | failed, step 51: the activity STARTED after 10 s | driver bug: Google Play services' warning that location is off pauses the new activity, and the driver closed it only after the wait for RESUMED | fixed in 6fbcb94; spike run 50711006961: both my-location scenarios 5 of 5 |
| my-location: The Settings action of the switched-off notice opens the location settings | passed | failed, step 51, the same | the same driver bug | fixed in 6fbcb94 |
| offline-regions: Map tiles and elevation tiles each have the limit for themselves | passed | failed, step 37: `OutOfMemoryError` in `Parcel.nativeMarshall`, 125829320 bytes, growth limit 192 MiB | driver bug: step 37's tile of 120 MiB crosses the seam inside `StoreWire`'s parcel, so the driver holds the body and its marshalled copy (and the agent would hold the shared memory's copy, the parcel and the body); in-process the body exists once | fixed in 17bc85e: the body crosses beside the parcel ("Step 37's tile" below); spike run 50718009984: the scenario passes from the driver |
| sun-and-shade-overlay: Cell edges stay crisp at a shadow edge and no frame blends two overlays | passed | failed, step 239: `StaleNode` | driver gap: O4 (2-3) is not built; `Frames` judges a frame in the driver, on the driver's main looper, through remote reads that race the next frame | O4: the frame's check in the agent |
| selftest-map: Step 239 fails on a frame that blends two overlays | as expected | "the map has drawn no frame since S + 1 s" | the same gap: the driver sees no frame of the agent's map | O4 |
| selftest-map: Step 239 passes on the frames after a blended one | as expected | the same | the same | O4 |
| selftest-platform: Step 60 (three scenarios) and Step 219 loses power … | as expected | step 60, step 79 (`storageCut`) refused | stage 5 | stage 5 |
| selftest-timing: Steps 194 to 198 (seven scenarios) | as expected | step 195: "the timing steps' works does not cross to the driver yet" | driver gap: `RemoteAppSide.works` (3b) is not built | the timing steps' works across the seam, with the timing scenarios |
| selftest-location: Step 25 switches location off and on as the platform reports it | as expected | step 51, the activity STARTED | the warning's driver bug | fixed in 6fbcb94 |
| selftest-device: Step 45 in the background reaches the app when it returns | as expected | portrait kept after the return | driver bug: a return to the front (step 56, step 51 on a running app) did not call `EmuWindow.returned()`; with the call, AOSP's rotation reversion let the rotation go before the display took it ("Step 45's return" below), which also fails the in-process runner now and then | fixed in 38f25d5 for both runners |
| selftest-location: Step 29 allows access once, until the app is closed | not as expected (known limit) | as expected | platform fact the in-process runner cannot reach (L7) | the entry leaves with the switch |
| selftest-device: Step 209 installs a newer version over the closed app … | not as expected (known limit) | as expected | platform fact (L10) | the entry leaves with the switch |

No scenario failed in-process only. No difference is a platform fact that the in-process runner
hid: every red on the driver is a part of the driver that is not built (stage 5, O4, the timing
steps' works) or a bug of the driver (three, all fixed: the warning in 6fbcb94, the 120 MiB tile in
17bc85e, the rotation at the return in 38f25d5, which also ends the in-process runner's flake). The self-test's checks after the suite (fd774ab:
the driver sends the verdict and runs `afterAll`) ran on each part; their five problems are the failing steps
that four timing scenarios and one step-60 scenario name (the same gaps).

**Timing.** Wall time of a job's run, with the emulator's start, in s (in-process: PR run
50705225485's steps "Start the emulator" and "Run ..."; driver: the spike's run step, which also
starts the emulator):

| Part | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | self-test 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| in-process | 699 | 653 | 807 | 787 | 842 | 851 | 722 | 751 | 902 | 825 | 841 | 774 | 781 | 356 | 839 | 1093 | 1194 | 874 |
| driver | 862 | 819 | 1026 | 702 | 730 | 899 | 882 | 682 | 855 | 905 | 863 | 907 | 720 | 317 | 956 | 1250 | 1219 | 915 |

Shards 1 to 13: 10235 s in-process, 10772 s on the driver (5 % more); the sum of the scenarios'
own durations 7647 s and 8355 s (9 % more). The self-test: 4000 s and 4340 s (9 % more). Two of
the driver's failed scenarios waited out the launch's 10 s; the rest of the difference is the seam's calls. A switch keeps PR CI's job count (13 shards, 4
self-test parts, the profiles, the lifecycle job); no shard nears its time-out.

**Step 37's tile.** `StoreWire.putOp` writes the operation into the parcel with an empty marker
for a tile's body and puts the body beside it with `Rpc.putBytes` (inline up to 256 KiB, else its
own `SharedMemory` region); `getOp` reads it back once. A 120 MiB tile now exists once on each
side plus the region, and the parcel stays small (`StoreWireTest`: under 1 KiB for a body of
1 MiB). Not taken: the agent building the answer from the size, because the body comes from the
world's rules and servers in the driver, and a second, size-only path would test less of the seam.
Checks: unit, the JVM scenarios normal and loopback, the self-test; spike run 50718009984
(`--driver --capability offline-regions`): 56 of 57, the 120 MiB scenario passed in 10.4 s, the one
red is step 60 (stage 5).

**Step 45's return.** Facts:
- In-process the scenario failed in 5 of 37 PR CI runs of this branch (50524962226, 50569997176,
  50685554323, 50712610516, 50716814474), always at [23/152] of self-test part 2, after "Step 45
  rotates the device", in about 15 s with "the platform did not take the rotation to landscape:
  the display is 800 × 1700 px". The runs before and after the first failure run the same
  in-process code (aeeb3de passed, 6fbcb94 failed; nothing between them touches the in-process
  path), so no commit caused it. On `main` it passed in 9 of 9 recent runs.
- 30 repetitions of the two step-45 scenarios alone, with the runner's resets between (spike run
  50718009984, job `rot`), all passed: the failure needs the part's history or its timing.
- The failure's log (run 50712610516): the harness wrote `user_rotation=1` 110 ms before the app's
  return; no warning of `userRotation`, so the window manager reported `lock 1` before the return.
  The display then stayed in portrait for 10 s.
- AOSP's `DisplayRotationReversionController` (read in the source, main branch): while the top
  full-screen activity asks for `NOSENSOR` (the launcher, `lastOrientation=5`), the window manager
  saves the user rotation; when that activity leaves the top, `revertOverride` sets the saved
  rotation again through `setUserRotation`, settings included. It is on where the display has a
  camera compatibility policy, a fold controller, or ignores orientation requests.
- Round 10 saw exactly this write: the user rotation and the settings back at 0 after the return,
  written by nothing of the harness. Round 11's note on `leaving()` named it as likely.

Cause (high confidence): the launcher's reversion slot was taken while the app was in the
background, with the user rotation 0, and the return reverted the rotation set meanwhile. Whether
the slot is taken depends on whether an orientation update ran while the launcher was on top, so
in-process it failed now and then. Confirmed with the fix below in spike run 50721199823: in-process
self-test part 2 (the order of PR CI's) logged at step 45's return "the window manager holds
`lock 0`, the settings do not hold the rotation 1, the app's orientation was taken and is kept",
with nothing of the harness writing them, then set the rotation again, and the scenario passed.
Rejected: the settings-only reset (the window manager held `lock 1` before the return); a commit of
this branch (see above).

Fix, for both runners (`EmuWindow` is shared): `returned()` no longer waits for the display first.
Until the app shows the rotation, and 2 s after, it watches the window manager, the settings and
the app's orientation; where any lets the rotation go, it logs what the window manager holds and
sets the rotation again through the other one (the slot is free by then), then awaits it. The
driver calls `returned()` after each start and each return to the front. Proof, spike run
50721199823: in-process part 2, 152 of 152 as expected; on the driver the device self-test three
times, step 45's three scenarios as expected each time (step 61's tile scenario not as expected in
two of the three, the open question of its expected value).

**O4 as built.** The reading of the screen runs where a `UiHost` is: the app's user interface
(`UiSource`), the screen's density and insets, its shots and the `Overlay opacity`.
`ScenarioRun` is one; `Tree` reads through it, `Locate` (the finding part of `Find`) through a
`Tree`, and `MapPixels` (the pixel part of `MapRead`: the counted pixels, the shapes left out,
step 239's judgement) through a host; `MapRead` keeps its steps and delegates. From the driver,
`StartState.judgeFrames` (the scenario has step 239) tells the agent to judge: `AgentFrames`, in
the app's process, is told of each frame after the hook's report, and the main thread's next
message, at the front of its queue, copies the app's window (`FrameCopy`, the `PixelCopy` that
`EmuScreen` used, now shared) and runs `MapPixels.judgeFrame` over the agent's own `LocalUiSource`;
only the verdict crosses, as a report of its own (`frameVerdict`: the frames' instants, the
counted pixels, the failure), ordered after the frames' reports, so `HarnessHook.judged` takes it
for the last frames it holds and fails the harness by name where they differ. In-process and in
the loopback (`appInThisProcess`), `Frames` judges as before. Not taken: shipping each frame's
shot to the driver (several MB a frame, and the judgement would no longer run between two frames).
Checks: unit, JVM normal 977 of 977 with `verify-jvm-report`, the self-test, the loopback; spike
run 50726088045 (branch `claude/emulator-driver-spike-o4-1797826175`): the scenario passes from the
driver in 27.3 s (70.2 s in-process), and `selftest-map` is 62 of 62 as expected on both runners,
step 239's three self-test scenarios among them.

**The timing steps and the cases from the driver (ported to this branch, 6b9e749 and 9d0cd72).**
Built on branch `claude/emulator-driver-spike-timing-1797826344` (5484008, over the O4 code), then
ported without its workflow: (a) the works cross the seam: `RemoteAppProbe.works` starts each work
in the agent (`probe.workStart`, the work and the timed view as data, `WorkWire`), the agent runs
and measures it with the app's own stopwatch, and its end comes back as a report (`workDone`, kept
by number in `WorkRuns`), ordered after the reads of its tiles; a cancel is `probe.workCancel`.
(b) The cold start of a measurement without a running app starts the app's process without an
activity (`Device.AppProcess.startWithoutActivity`, a no-op where the app's code is in the
harness's process): the driver binds the agent build's service `sunshine.agent.AgentHost`, which
serves nothing, takes the arrival (hosting type `bound-service`, the driver's `service`), and holds
the binding until the scenario or the process ends, and lets it go before `am kill` (step 59). (c)
`CasesOnDevice` moved to `app/src/emulatorShared/`, so the driver holds it, and `emulator-run.mjs
--driver --cases` runs it with the driver's runner in the driver's own process (a case needs no
app). `--driver --timing` already started `DriverScenario`: the remark above that it would run the
in-process class was wrong.

The first bare start was an explicit broadcast to profileinstaller's receiver (spike run
50731472071 against PR run 50724911732: the timing self-test 9 of 9, the timing scenarios 24 of
25, the cases 96 of 96). The one red, "On flat terrain the day after a pan by half a screen takes
at most 80 % of a fresh day", lost its process. Cause, proven in spike run 50733542918 (the
scenario three times, the event log and the exit records): the process that the broadcast started
has no activity, service or provider in use, so it is cached (adj 905, state empty); about 10 s
later the platform tries to freeze it, cannot while the driver's calls of the measurement are in
flight, retries, and ends it: "Kill app due to repeated failure to freeze binder ... excessive
binder traffic during cached", exit reason 9 (excessive resource usage), subreason 7, in all three
runs, once in `time.awaitChange` and once in `seam.httpEvent`. The in-process runner's
instrumented process was never cached, so it never met this. The binding of (b) holds the process
out of the cached state as the instrumentation held it; the timing limits are unchanged (QA-2).
Rejected: keeping the receiver and raising the process's state another way (a foreground service
would change what the app's process does during the measurement); disabling the freezer on the
device (a platform fact hidden from every scenario). Spike run 50736489851 (2415b9a): the pan
scenario 3 of 3 alone (232 s to 249 s, the binding's process ended only by the scenario's force
stop), the timing scenarios 25 of 25 (the pan scenario 232 s, 180 s in-process), the timing
self-test 9 of 9, the cases 96 of 96 and their 185 scenarios. This branch's checks with the port:
unit (harness, app) 412 of 412 with `WorkWireTest`, the JVM scenarios 977 of 977 normal and over
loopback with `verify-jvm-report`, the self-test, apks, the node tests 289 of 289.

**What the switch still needs.** (1) O4 for step 239: `judgeFrame` runs in the agent after each
map frame on its own `LocalUiSource`, and the verdict crosses the seam; `MapRead`, `Find` and
`Gestures` take a UI host instead of `ScenarioRun`. (2) Stage 5 for steps 60 and 219 (the seven
scenarios and four self-test scenarios). (3) The timing steps' works across the seam, then
`--driver --timing` with the driver's class, and the timing scenarios compared: done, above. (4)
The cases on the driver (`--driver --cases`), compared: done, above. (5) `--selftest-union
--complete` over the driver's four parts: spike run 50737741283 (e16fb8a, the
parts `--driver --selftest --shard n/4`): 603 of 608 scenarios as expected, every scenario in
exactly one part; `--complete`: 233 of 233 Android steps have a definition and ran on the emulator.
The five not as expected are step 60's three and step 219's (stage 5, `restartDevice` not built on
the driver) and step 61's (its expected value waits for the product owner); the two other problems
are the entries of steps 209 and 29 in `android/known-limits.json`, which now pass and go at the
switch. Parts 2 and 3 took 1123 s and 1119 s, over the 900 s a part; the switch measures the
weights again (4.8) and may need more parts. Then the in-process runner, the ghosts and the app's test APK go (L1), and with them
the two self-test entries of `android/known-limits.json`.

## 5l. Stage 5 as built: a restart of the device (L12)

As section 4 says, with these choices made while building:

- **The checkpoint** (`harness/run/Carry.kt`, format 2): S and the world's clock, the request log
  (an open request ends as failed: the process that sent it is gone; the next phase's processes are
  numbered after the earlier ones), the storage's record, the terrain if it is a plain of step 20
  (its height), the stub's state as the world keeps it (`World.stubKept`, D9), the network, the
  steps that ran, the phases (an earlier phase's as `phase <n>: <name>`), the real time so far,
  and the device part's own (`Device.carry`): the driver's radio and whether the app's work is
  owed. A servers' rule, a held request, a horizon, any other terrain, a storage condition or an
  armed end fails the step by name. No saved state (the platform holds none after a restart).
- **The run's phases** (`ScenarioRun`): `DeviceRestarts` ends the phase after its step. Step 60
  throws it on the step thread; step 219's cut runs on the world's Binder thread, where
  `DriverProcess.restartDevice` ends the process by signal 9 (as step 61's cut) and marks the
  restart pending, and the step's end throws it. The checks of every scenario run, the checkpoint
  goes to `onRestart` (the driver writes `files/checkpoint.json`), and the device's `endPhase`
  leaves the app's process, the network, the components and the files to the restart (no force
  stop: it would put the app in the stopped state, which no broadcast reaches). The driver sends
  the status `phase` (`kind: reboot`, the next step, the checkpoint's path) and no entry.
- **The resumed phase** (`-e sunshine.resume true`): the driver takes the checkpoint up before the
  provider answers any attach (`ScenarioRun.resume`), deletes it once the provider serves the run,
  and starts the device with `Device.resume`: no reset, no force stop, the mirror and the radio as
  carried, the zone, the location and compass providers again; the arrival of the boot's start
  (`broadcast`) is expected. With work owed it waits for that start, at most 120 s: in spike run
  50742873541 `BOOT_COMPLETED` reached the app 34 s after the boot, 8 s after the driver had
  resumed, so the resume cannot rely on the start coming first.
- **The boot's start before the driver**: the provider, in a driver process without a run, finds
  the checkpoint and answers `resuming`; the agent asks again every 200 ms, at most 45 s (under the
  60 s of a broadcast's receiver), without running any code of the app; a call that the
  instrumentation's restart of the driver's process cut is asked again too.
- **The host** (`emulator-run.mjs`): on the status `phase` of kind `reboot` it puts the device in
  airplane mode (the boot then reaches no network before the reject rule holds), `adb reboot`
  (step 60's restart since 5n: `svc power reboot`),
  waits for the device and `sys.boot_completed` (at most 180 s), sets the network up as at the
  run's start (adb as root, the reject rule, captive_portal_mode 0, validated), wakes the screen
  without the keyguard, and starts the next phase. No reset and no clearing of the log: the
  driver reads the boot's `am_proc_start`. At most three phases a scenario. The log shows each
  phase; the phases' times join, with `reboot` for the host's part. Measured on CI (API 37): boot
  completed 24 to 28 s after `adb reboot`, ready 37 to 46 s after it (the network's validation
  takes 9 to 16 s after a boot).
- **The restarts set**: `--driver --restarts` (the scenarios with a step 60 or 219, part
  `restarts`), in the CI job `android-restarts`; the shards and the lifecycle set leave them out,
  and `report-android` merges the part. `--driver --selftest --restarts` runs their self-tests,
  checked as a part of the self-test; on PR CI they stay in the in-process self-test until the
  self-test moves to the driver (4.8), since step 219's expects the log of the failed write, whose
  question is with the product owner (step 61's was decided, 5m). Its own job: a scenario of the set
  takes about 72 s on CI, the 7 scenarios 510 s and the 5 self-tests 257 s, which the lifecycle
  set's job (925 s) has no room for.
- **On CI** (API 37): spike run 50742873541, 5 of 7 (the two download resumes waited for nothing:
  the boot's broadcast came after the resume); spike run 50746782558 with the wait, 7 of 7 in 500 s,
  and of the self-tests steps 60's two without work and step 219's armed twice as expected. Open:
  step 60's self-test of the background work (with the world offline the platform started no
  process for the stub's owed work within 120 s of the resume: understood and fixed in 5n); step 219's
  self-test expects the log of the failed write (its question is with the product owner; step 61's was decided, 5m). No
  restart scenario is tagged for API 31 or 29, so the set runs on `default` only.

## 5m. Step 61's cut as the product owner decided (2026-12-21)

The product owner decided on 2026-12-21 (07:20 UTC) that no code of the app runs after step 61's
cut. On the driver the process dies on the writing thread. The self-test "Step 61 ends the process
during the app's write of the tile, after part of it" expects `#sunshine-headline` to show `log`,
not `log failed`; the tile is still not stored, and the rest of the scenario is unchanged. Step
219's self-test was decided the same way on 2026-12-21 (07:56 UTC); see "Step 219" below.

As built:

- **The driver**: after the cut's `STORAGE_CUT` call to the world returns, the agent kills its own
  process on the writing thread (`AgentSeam.dieAtCut`: `Process.killProcess` of its pid, then the
  thread sleeps), so the write's `ProcessEnded` never reaches the app's catch. Before, the one-way
  `seam.die` raced with the cut's return to the writing thread, and on API 31 and 29 the stub's
  catch logged `failed` first (5d). Step 219's loss of power keeps its own path (`restartDevice`
  from the world's thread) until its self-test is decided.
- **The JVM, the loopback and the in-process runner** cannot end the process at the write: their
  ghosts post the end at the front of the main queue. `FaultyStorage.cut` marks that step 61's cut
  was reached, and the stub's write action and its run of actions do nothing after it, which is
  what a process killed on the writing thread does. So every runner reads `log`, and no runner
  excludes the scenario until the switch deletes the in-process runner. The flag reaches only the
  stub; the app's own scenarios with step 61 are unchanged. No known-limits entry.
- **Proof**: the JVM self-test passes the scenario (564 results, 240 passed, the rest failing as
  meant, as before); the harness's and the app's unit tests 415 of 415. On the driver, spike run
  50754033018 (profile `default`, API 37): the device self-test 40 of 40 as expected, step 61's
  three scenarios among them. Not yet run on the driver on API 31 and 29, where the race was seen;
  that comes with the switch, when the self-test moves to the driver.

**Step 219, as the product owner decided (2026-12-21, 07:56 UTC).** Step 219's self-test
changes the same way as step 61's. The scenario "Step 219 loses power during the app's write of
the tile: the app ends, the tile is not stored" expects `log`, not `log failed`, and the rest is
unchanged.

As built:

- **The driver**: the power loss kills the process on the writing thread, the same way as step
  61's cut. `StorageEnd`'s cut calls `dieAtCut` for both. The world's thread still restarts the
  device (`restartPending`, then the host's `adb reboot`, 5n).
- **The other runners**: `FaultyStorage.cut` is now set by the loss of power too.
- **Proof**:
  - Spike run 50764439849 (profile `default`, API 37) ran the restarts' self-tests three times
    on one emulator. Each round was 5 of 5 as expected, and step 219's scenario read `log` each
    time (64 s, 63 s, 65 s). The restarts set passed 7 of 7 (454 s), with the power loss of
    `storage`'s elevation tile among them.
  - On the JVM: the harness's and the app's unit tests 415 of 415, and the self-test unchanged
    (564 results; the scenario is emulator-only). The JVM suite 977 of 977, normal and loopback.

## 5n. Stage 5: step 60's restart through the platform's shutdown

Step 60's self-test of the background work after a restart failed on the driver: with the world
offline, the platform started no process for the stub's owed work within 120 s of the resume.

Facts (spike run 50754033018, `dumpsys package` and `dumpsys jobscheduler` read by the host before
and after each restart):

- Before the restart (by `adb reboot`), the package listed `enabledComponents:
  RescheduleReceiver` and the job scheduler held the stub's `StubWorker` job. After the boot the
  package listed no enabled component and the job scheduler held no job of the app; the package
  was not stopped before or after (`stopped=false`). So the platform had no enabled receiver of
  `BOOT_COMPLETED` in the app, and nothing rescheduled the work.
- With `svc power reboot`, the self-test passes (75.8 s), and the restarts set passes 7 of 7 (462 s,
  was 500 to 532 s).

Inference (medium confidence, not read in the platform's source): `adb reboot` has init restart
the device without the framework's shutdown, so the package manager's state not yet written to
disk is lost. WorkManager enables `RescheduleReceiver` when work is enqueued, and the self-test
restarts a few seconds after its tap; the download scenarios enqueued their work long before their
restart, so their state was written and they passed with `adb reboot`.

As built: a phase's status `phase` carries `power`: `lost` for step 219 (`restartPending`, the cut
from the world's thread), `kept` for step 60. The host restarts with `svc power reboot` for `kept`
(a user's restart goes through the shutdown) and waits until the device has gone before it waits
for the new boot; for `lost` it keeps `adb reboot`, since a loss of power writes nothing more
either (spike run 50746782558: the set's scenario of step 219 passes that way).

Also built: the driver expects the boot's start of the app's process (`broadcast`) only with work
owed, since without it no receiver of the app is enabled for the boot, and any start of the boot is
then unexpected; and a harness failure before the first step of a resumed phase (in
`Device.resume`, such as the wait for the boot's start) names the phase's first step, not step 1.

### 5n.1 Step 60's red at the job's first scenario (open)

In spike run 50761010392 (1d834ad), "Step 60 restarts the device: the next start is a launch
without state" read `life started resumed created started resumed paused stopped saved started
resumed`. The launched activity was stopped once, its state saved, and then it came back. This was
the first scenario on a fresh emulator. The same scenario passed in the two runs before it.

Facts from spike runs 50764439849 and 50770161870, both at the step 219 change. Each logged the
events buffer and the main buffer from the restart to the scenario's end:

- **Not reproduced in 9 further runs.** Three rounds ran on one emulator, the first of them on a
  fresh emulator. Then 6 more fresh emulators each ran the scenario first. In
  every run, after the boot, the launcher was resumed and focused, the app was launched, and the
  app's `MainActivity` was resumed. No event paused or stopped the app's activity before the
  scenario's end.
- **The keyguard settles seconds after `sys.boot_completed`, at no fixed point.** SystemUI's
  boot transition (`KeyguardTransitionRepository`, `from=OFF, to=GONE`, owner `boot`) started
  from 2 s before to 6 s after the host's `wm dismiss-keyguard`. Once it started 3 s after the
  app's launch, when the app was already displayed (round 3 of 50764439849). That run still
  passed, because the transition went to `GONE`.
- In the failing run, `BOOT_COMPLETED`'s broadcast took 30 s to complete (`completeLatency:29986`).
  That is the last scenario's boot, not the failing one's: the failing scenario's events were not
  logged.

Hypotheses, none confirmed:

- **H1, likeliest (low to medium).** The keyguard's boot transition sometimes goes to the lock
  screen before `GONE`, when the host's dismissal comes before SystemUI is ready. A lock screen
  over the app stops the activity and saves its state, and the next `wm dismiss-keyguard` brings
  it back. The driver's `awake()` sends that dismissal at a scenario's start and at a phase's
  resume. This fits `paused stopped saved started resumed` exactly.
- **H2.** Another task's full-screen activity started late after the boot and then finished: a
  setup or first-run screen, or a late start of home. Not seen in any logged run.
- **H3.** The driver itself stops and resumes the activity (for example a check of its own
  after the resume). Unlikely: the same code passed 11 of 12 times.

Not fixed. Every fix in view would act on a guess: waiting for the keyguard's boot transition is
specific to SystemUI's log on API 37, and waiting for the launcher's focus did not cover round 3.
The next step is to make the host log the boot's events of a scenario that fails after a resume,
so the next red names its cause. Then fix it in the host's wait before the resumed phase: the
device as a user finds it after a restart, on the home screen and unlocked (STEPS.md 4.1). The
scenario's expected value stays.

### 5n.2 Step 60's red: the cause, and the host's wait

The host now keeps the events buffer of a scenario that fails after a restart of the device
(`logcat-events.txt`, switch S1). The red came back in S1's PR run 50775973904, again at the first
scenario of a fresh emulator (the part `emulator-selftest-restarts`). Its events name the cause, and
it is H1 with a different trigger:

- SystemUI started 8 s before the boot completed. Its `KeyguardService` did not answer within the
  platform's 20 s: `am_anr … executing service com.android.systemui/.keyguard.KeyguardService,
  waited 20005ms`, 28 s after SystemUI's start.
- The platform ended SystemUI for it (`am_kill … user request after error`), and the restarted
  SystemUI showed the keyguard (`wm_set_keyguard_shown: [0,1,…]`). The host had already dismissed
  the keyguard and started the resumed phase.
- The launched `MainActivity` was paused and stopped behind it (`wm_pause_activity … sleep`).
  4 s later the keyguard went (`wm_set_keyguard_shown: [0,0,…]`), and the activity started and
  resumed again: `paused stopped saved started resumed`.

The fix is in the host's wait after the restart, not in the expected value. The host now waits until
SystemUI's process has run `SYSTEMUI_SETTLE_S` (40 s) without a restart, read from
`/proc/<pid>/stat` and `/proc/uptime`. Only then does it dismiss the keyguard. A SystemUI that an
ANR ends starts again, and its age with it, so the wait covers the window in which the platform
judges SystemUI's start. A user finds the device unlocked after a restart (STEPS.md 4.1). The cost
is the part of the 40 s that the network's setup has not used, a few seconds a restart.

## 5o. The switch: the plan (4.8's second half and 4.9)

Written on 2026-12-21, before any step of it is built. It follows the product owner's decisions:
one runner, every scenario on the driver, then the in-process runner, its ghosts and the app's
test APK deleted (2026-12-20, 18:13 UTC); with the known-limits list empty, the gate deleted
(decision 4). Each step is one or more commits on the change's branch. A step starts only when
the pull request's CI of the step before it is green. No commit leaves CI red for a reason the
step does not name.

### 5o.1 The facts it starts from

Measured, not estimated:

- **PR run 50705225485** (in-process, the A/B's base). The first job starts at 01:06:40 UTC and
  the last emulator job ends at 01:34:22 (28 min). The APKs are built after 5.5 min, and every
  emulator job starts from then on. The emulator jobs:
  - the 13 shards: 736 s to 983 s;
  - the 4 self-test parts: 911 s to 1275 s (already over the 900 s budget);
  - the lifecycle set: 1025 s;
  - timing: 454 s;
  - the cases: 253 s;
  - the other profiles: 519 s.

  The free plan's 20 concurrent jobs queue the last shards by up to 7.5 min (shard 13 started at
  01:19:53), because the JVM's 2 shards and the web's 6 run at the same time.
- **Spike run 50708644664** (every scenario on the driver). The 13 shards take 753 s to 1066 s,
  11 593 s in all. The 4 self-test parts take 957 s to 1320 s, 4605 s in all. The profiles take
  467 s.
- **The restarts set** (PR job `android-restarts`): 7 scenarios in about 590 s. Its 5 self-test
  scenarios, with a reboot each, take about 75 s to 90 s each.
- An emulator job spends about 3 min before its first scenario (the boot and the installs).

Emulator work after the switch, in job-seconds:

| Part | Job-seconds |
| --- | --- |
| Shards | 11 600 |
| Self-test parts | 4600 |
| Restarts, with their self-tests | 1300 |
| Timing | 450 |
| Cases | 250 |
| Profiles | 470 |
| **Total** | **about 18 700** |

The emulator phase has about 16 slots in its first 10 minutes and more after. So, with perfect
packing, the phase lasts at least about 19 min, and the run about 25 min. The 25 min target
holds only if the jobs are of about equal length and the longest start first. The switch
measures the run's wall clock and reports it. Shortening the boot of each job is the lever if it
is missed. That is a decision for the product owner, not part of this plan.

### 5o.2 The steps

| # | What | Check |
| --- | --- | --- |
| S1 | **CI's jobs to the driver** (`ci.yml`, `emulator-run.mjs`, `verify-local.sh`, their node tests); see the list below. The selftest entries of steps 209 and 29 leave `known-limits.json` in the same commit: both pass on the driver (spike runs 50701005415, 50695230291, 50737741283), and the gate fails a listed scenario that passes (`passedProblem`). The list is then empty. | `node --test android/scripts/` (291+, the new plan's tests among them); `emulator-run.mjs --plan` lists 13 shards, 5 self-test parts and 2 restarts parts, and the plan's counts add up to every scenario exactly once; `verify-local.sh --quick`; the PR's CI green, every emulator job on the driver (its log names `driver-agent.apk`), the merged report complete with no failure and the self-test union "as expected" |
| S2 | **The weights measured again** from S1's PR run: `weights.mjs` over the shards', parts' and jobs' records into `android/harness/weights.json`. | `node --test android/scripts/`; the next PR run: shard and part durations within ±15 % of their mean, the run's wall clock reported (target 25 min) |
| S3 | **The in-process runner deleted**; see the file list below. | `style`, `node --test android/scripts/`, `unit` (all modules), `apks`, `lint` (Lint, Licensee, the notices), the JVM suite 977 of 977 normal and loopback, the JVM self-test, `verify-local.sh --quick`; `grep -rn "androidTest\|HarnessRunner\|EmuDevice\|EmuGhosts\|TEST_APK" android/ .github/ scripts/` finds nothing but history; the PR's CI green |
| S4 | **The gate deleted (4.9, decision 4)**; see the list below. | `node --test android/scripts/`; `verify-local.sh` (full); `trust.mjs --check`; the PR's CI green; a deliberately red scenario on a spike branch turns `report-android` red (the gate's deletion must not let a red through) |
| S5 | **The documents** (GEN-3, GEN-10); see the list below. | `openspec validate emulator-driver --strict`; `trust.mjs --check`; `verify-local.sh --quick`; `grep -rn "known-limits\|known limits\|in-process\|androidTest" CLAUDE.md docs/*.md android/README.md` finds only history or the driver's own words |

S4 and S5 may share a commit where a document states the gate's rule (CLAUDE.md, test-report.md).
Then CLAUDE.md never names a file that no longer exists.

### 5o.3 S1: the jobs

`--driver` becomes what every emulator command does. `emulator-run.mjs` keeps the flag for S1
only, so that CI's commands name it; S3 removes the flag together with the in-process path.

| Job | After the switch |
| --- | --- |
| `android-emulator` | `--driver --shard n/13`. The lifecycle set returns to the shards: it had its own job only because the in-process runner could not run it. `plan()` stops counting a `lifecycle` job, and `lifecycleOf`, `--lifecycle` and its node tests go. The restarts set stays out of the shards, since a reboot in a shard would cost the shard's next scenarios the device's state. |
| `android-driver` (the lifecycle set) | Deleted; `report-android`'s `needs` loses it. |
| `android-restarts` | A matrix of 2 parts: `--driver --restarts` (the set) and `--driver --selftest --restarts` (step 60's and 219's 5 self-test scenarios). Each part takes about 10 min. The self-test part's report goes to `android-emulator-selftest-complete`. |
| `android-emulator-selftest` | `--driver --selftest --shard n/m`, leaving out the restarts' self-test scenarios (`selftestSelection` without `restartsOf`). `selftest.scenarioS` in `emulator-images.json` goes from 5 to 7 (4605 s on the driver over 608 scenarios, less 4 boots, is about 6.4 s each). With `partS` 900 that makes 5 parts of about 13 min each. `selftest-complete` reads 5 + 1 parts. |
| `android-timing` | `--driver --timing` (BUDGET-2 on the driver: 25 of 25 and the timing self-test 9 of 9 in spike run 50736489851). |
| `android-device-cases` | `--driver --cases` (96 of 96 in spike run 50736489851). |
| `android-devices` | `--driver --profile <p> --part shard-14 --append` for android-10, android-12, android-13 and no-play. |
| `android-targeted` | `--driver` before its selection, for a scenario, a rule, a capability or `--failed`. |
| `report-android` | Unchanged but for its `needs`. Its known-limits step goes in S4. |

The emulator jobs are 13 + 5 + 2 + 1 + 1 + 1 = 23, one more than now (22). If S2's run shows the
queue past 25 min, the cases fold into the timing job (one boot fewer, about 12 min). That is
measured, then decided.

### 5o.4 S3: what goes, what moves

Goes:

- `android/app/src/androidTest/`: its manifest, the empty `java/` tree, and in
  `kotlin/sunshine/emulator/` `HarnessRunner.kt`, `ScenarioOnDevice.kt` and `EmuApplication.kt`,
  and `device/` (`EmuAppProcess`, `EmuCompassApp`, `EmuDevice`, `EmuFiles`, `EmuGhosts`,
  `EmuInstalledApp`, `EmuJobs`, `EmuLocationApp`, `EmuNoticesApp`, `EmuOpened`, `EmuRadio`,
  `EmuScreen`, `EmuWindowApp`, `FeederClient`).
- `android/app/build.gradle.kts`: the `androidTest` source set's `emulatorShared` directory,
  `testInstrumentationRunner`, and the `androidTestImplementation` lines. The locks are written
  again (`run.mjs`'s lock mode), so that no `androidTest` configuration is left; a catalog entry
  that only they used goes (`uiautomator` stays: the driver uses it).
- `emulator-run.mjs`: `TEST_APP`, `RUNNER`, `TEST_APK`, `--apk`, `--test-apk`, the in-process
  `am instrument` and its statuses, and `--driver` itself. `run.mjs apks` no longer builds
  `assembleReleaseAndroidTest`; `apk.mjs` drops the test APK's checks. 4.8's last item comes
  with it: `apk.mjs` checks the agent build's difference from the delivered APK (the agent's
  code and manifest entries only).
- The harness's code that only the in-process runner used. The JVM's and the loopback's ghosts
  stay, and so does `FaultyStorage.cut` (they run on the JVM). Its KDoc no longer names the
  in-process runner.

Moves: `android/app/src/emulatorShared/kotlin/sunshine/emulator/` (`CasesOnDevice`, `OnDevice`,
and `device/` `EmuCompass`, `EmuDialogs`, `EmuInstalled`, `EmuNotices`, `EmuPositions`,
`EmuShell`, `EmuWindow`, `LocationApp`, `WindowApp`) goes by `git mv` to
`android/driver/src/main/kotlin/sunshine/emulator/`. Only the driver compiles it now. The
driver's `srcDir("../app/src/emulatorShared/kotlin")` goes, and so does `check-boundaries.mjs`'s
`emulatorShared` rule, with its test changed to the driver's path. Package names stay, so no
import changes.

### 5o.5 S4: the gate

With S1 the list is empty. S4 deletes:

- `android/known-limits.json`, `android/scripts/known-limits.mjs` and
  `android/scripts/test/known-limits.test.mjs`;
- in `emulator-run.mjs`: `readLimits`, `byLimits`, `passedProblem` and `ctx.limits`. A failed
  scenario is then simply failed. The self-test union expects each scenario's own tag, with no
  list;
- `report-android`'s step "Every test passed, apart from the known limits". The report check's
  step no longer accepts exit code 3 (`EXIT.red`), so a red test fails the job, as on the web;
- the step in `verify-local.sh` (lines 75 and 173);
- CLAUDE.md's paragraph "`android/known-limits.json` lists the tests …". The rule before it
  ("Never weaken, skip or delete a test …") stays.

### 5o.6 S5: the documents

- `android/README.md`: the emulator run (the driver only; the commands without `--driver`), the
  rows of `app/src/androidTest/` and `app/src/emulatorShared/` (gone, moved to `driver/`), the
  known limits.
- `CLAUDE.md`: the table's rows of `android/app/` ("the test source sets that start the JVM's
  suites and the emulator's runner" becomes the JVM's suites only), `android/harness/` and
  `android/scripts/` (no `known-limits.mjs`); the gate's rule (S4).
- `docs/implementation-overview.md`: the emulator's runner is the driver in its own APK.
- `docs/trust-critical-files.md`: the deleted files' rows go and the moved files' paths change
  (`trust.mjs --check` holds the list complete).
- `docs/test-report.md`: its known-limits section goes. The report names every red as failed,
  and CI fails on it.
- Not changed: STEPS.md 4.8's text. It is section 6's last step (stage 6) and needs the product
  owner's approval. Other open changes that name known limits (`emulator-probe`,
  `emulator-dialog-providers`, `emulator-compass`, `steps-position-accuracy`,
  `emulator-overhead`) record history and stay as they are.

### 5o.7 Risks of the switch

| Risk | If it happens |
| --- | --- |
| The driver's step 61 cut on API 31 and 29 (the race of 5d) has not yet run on the driver's other profiles | S1's run shows it. A red stays red and is reported (QA-2), and the kill at the write is checked again on that level. |
| The restarts' self-test part with 5 reboots runs past 15 min | It is split by scenario into 2 parts, the same way as the self-test parts. |
| The wall clock is over 25 min | It is reported with the measured critical path. The cases fold into timing; any further lever goes to the product owner. |

### 5o.8 S1 and S2 as built

**S1** (e8127d8): every emulator job of CI runs from the driver, as 5o.3 lists. Two things beyond
the list:

- `app-start.mjs` also uninstalls the driver, so that the delivered APK starts alone after the
  cases.
- The host keeps the events buffer of a scenario that fails after a restart of the device
  (`logcat-events.txt`, 5n.1's next step).

The self-test's union takes the restarts set's part (`restarts: true` in its record) beside the
parts n of m. A missing part shows as its scenarios that ran in no part.

PR run 50775973904 (S1):

- **The report is complete:** all 1313 tests passed (1217 scenarios, 96 cases), with the known
  limits at 0 of 0. The lifecycle set passed in the shards.
- **The self-test's union:** 606 of 608 as expected, and 233 of 233 steps defined and run. Steps
  209 and 29 were as expected, without a list.
- **The two not as expected:**
  - Step 60's red, whose cause the events buffer now names (5n.2, fixed in afd9a2f).
  - Step 235's heading in part 3. The sensor service stayed in
    `HAL_BYPASS_REPLAY_DATA_INJECTION` without a package through 28 requests for `NORMAL`, the
    goldfish HAL's refusal that `EmuCompass.normal` already retries (`emulator-compass`). Seen
    once on the driver. It is reported as a flake candidate, not fixed.
- **Wall clock:** 31.6 min, from the first job at 10:02:44 to the last at 10:34:22 UTC.
  - The shards took 763 s to 1383 s. Their scenario seconds ran from 597 s to 1168 s, because the
    lifecycle set's 33 scenarios had no weight and the weights were the in-process runner's.
  - The last shard to start (shard 2) waited 6.5 min for a runner.
  - The self-test's parts took 736 s to 1116 s, and their scenarios averaged 6.4 s, under the 7 s
    that sizes them.

**S2:** `weights.mjs` over two rounds on the driver, spike run 50708644664 and PR run 50775973904,
gives 1652 weights. Over the compiled scenarios they predict 776 s to 781 s of scenarios for each
of the 13 shards, and 769 s to 770 s for each of the 5 self-test parts. The in-process weights had
predicted 698 s to 708 s for the shards, against the 597 s to 1168 s measured. The next PR run
checks the ±15 % and the wall clock.

### 5o.9 The compass's normal mode: the cause and the fix

PR run 50782475679 failed steps 203 and 235 in self-test parts 1 and 3 the same way as S1's run:
the sensor service stayed in `HAL_BYPASS_REPLAY_DATA_INJECTION` without a package through 27 to
30 requests for `NORMAL`, at the scenario's start, with no compass scenario before it in the part.
Every scenario's start and end switch the mode (`EmuCompass.start`, `finish`), so a refusal at any
end leaves it stuck. The cause, read in AOSP (`main`, `android16-qpr2-release`):

- The goldfish HAL refuses `setOperationMode` while any sensor is active in it
  (`MultihalSensors::setOperationMode`).
- In an injection mode `SensorService::enable` lets every client activate sensors; only the
  RESTRICTED mode checks the package. The system's own clients (the window manager's orientation
  listener, Play services) can hold a sensor in the HAL across the switch, not only the app.
- AOSP clears the HAL (`dev.disableAllSensors()`) before leaving the replay mode, not before
  leaving the HAL bypass.
- A refused switch is not harmless: `SensorDevice::setMode(NORMAL)` and the HAL wrapper have
  already left the bypass when the HAL refuses, so injected events go to the HAL, which drops
  them. The stuck mode cannot be used, which matches `emulator-compass` try 3.

The fix (`EmuCompass.normal`): after 5 quick requests, the platform's "sensors off" (the
all-sensor privacy, `SensorPrivacyManager.setAllSensorPrivacy`, under the shell's
`MANAGE_SENSOR_PRIVACY`) clears the HAL (`SensorService::disableAllSensors`), the requests go on
for up to 3 s, and the sensors are turned on again. A refusal logs the active sensors, so a red
that remains names the client. The same code runs in both runners.

### 5o.10 As built: S3 to S5, the last reds, the review

- **S3** (0ca026b): the in-process runner, its ghosts and the test APK are deleted; the driver
  holds `emulatorShared`. Found on the way (7443e0b): the agent build had
  `androidx.concurrent:concurrent-futures` 1.2.0 where the app delivers 1.1.0. Its classpath now
  resolves consistently with the release's.
- **S4** (45fe929): the known-limits list, its gate and its rule in `CLAUDE.md` are deleted.
  `report-android` fails on any test that did not pass. Checked with a real report in which one
  test was set to failed: the step "Every test passed (QA-2)" fails, the completeness check passes.
- **S5** (13d1d47, 0b2484a): the documents, and STEPS.md 1.6 for approval.
- **Runs:** 50969786958 and 50976162954 passed (1313 of 1313 tests, the self-test 608 of 608).
  50982321933 failed on step 253 alone. 50992974534 passed.
- **Step 253:** the platform's log shows the free window's start about 100 ms after
  `enable_freeform_support` was written, and the task stayed full screen. The window manager reads
  that setting in an observer, after the write has returned; that the start came first is inferred
  from the log, not observed. `EmuWindow.free` repeats the start, three times at most, until the
  activity is in a multi-window mode (12cd5f9).
- **Wall clock:** 31.8, 32.0, 34.2 and 31.4 min; the jobs add up to 400 min, so 20 runners need at
  least 20 min. Shards that wait for a runner are the tail: in 50992974534 four of the 13 started at
  13 to 16 min, behind shorter jobs that became ready at the same moment. The job
  `android-shards-queued` becomes ready with the shards, and the shorter jobs wait for it.

**The review** of the pull request by an agent that had not seen the work (2026-12-22, head
d638fd3) found no false green. What it found and what became of it:

| Finding | Result |
| --- | --- |
| STEPS.md 4.8 said that the job scheduler judges the storage. `cmd jobscheduler run` is a soft run, which passes over the storage (`JobStatus.SOFT_OVERRIDE_CONSTRAINTS`, read in `android12-release` and `main`); `conditionsHold` judges it | The text and `DriverJobs`' comment corrected |
| 4.8's models read as a full list and lacked the app's own view of the network, steps 111 to 113, 213, and the kills of 58, 61 and 219 | Added, and named as the main ones |
| Every request had the process 0, so step 175 counted across launches (stricter than STEPS.md, never looser) | The driver's side tags each request with the process's number; a unit test and a self-test scenario with a second launch |
| `apk.mjs --delivered` compared class names and the manifest only | It compares every other file, every resource by name, and the library versions of the lockfile. The code inside a class is not compared |
| After the real limit the host stopped the app but not the driver, and changed settings stayed | The host stops the app at the limit, gives the driver 30 s to fail its step and set the device back, then stops the driver |
| `AgentApplication.startActivity` skipped the platform's check of `FLAG_ACTIVITY_NEW_TASK` | It makes the check |
| A restart of the device dropped the window's settings without a word | `Carry` fails the step and names the step whose state is lost |
| A restart step did not check the step's real-time limit | It runs the checks of every step |
| Code and comments left from the deleted runner | Removed (`SpikeTest`, its seam methods, the harness's own position listener, comments) |
| Suspected: a report of an ended process, read after the next process arrived, counts for the new one | Left. The next process arrives after a cold start of over a second, and the reports of the ended one would have to wait that long in the driver's queue; no log shows it |

### 5o.11 Android 10's `OutOfMemoryError` at step 1: the cause and the fix

The failure noted in 5d and 5k came back in the run of `main` after the merge (51009559873): all
three scenarios of the profile `android-10` failed at step 1 with a 7.3 MB allocation against a
growth limit of 16 MB. The same job passed in the pull request's runs.

- **Read in AOSP (`android10-release`).** `init.rc` triggers `zygote-start`, which starts the
  zygote, before `boot`. The goldfish image sets `dalvik.vm.heapsize` in `on boot`
  (`init.ranchu.rc`). `AndroidRuntime.cpp` reads the property when the zygote starts and takes
  `-Xmx16m` where it is absent.
- **Inferred.** A boot in which the zygote reads the property before init has set it gives every app
  a heap of 16 MB until the next start of the zygote. The order in the failing boot was not logged.
  This also explains 5d's failure, which was laid to the screen's wake.
- **Fix.** On API 29 `emulator.sh` restarts the platform's runtime once after the boot, when the
  property stands, and waits for the boot again. It prints the zygote's heap before and after.

### 5o.12 Step 60 with work owed: the boot's start, given up before the driver ran

PR run 51010483783: "The platform resumes a region download after the device restarts" failed with
"the platform did not start the app's process for its owed work within 120 s". The kept events name
the cause:

- The platform did start the app for WorkManager's `RescheduleReceiver`, 29 s after the boot
  completed (10:03:17). The process asked the driver, was answered `resuming` and waited.
- Android 17 ends a process that has not completed its startup within 15 s (`am_anr … failed to
  complete startup`; `BIND_APPLICATION_TIMEOUT` in AOSP's `ActivityManagerService`). It started the
  app once more for the broadcast, ended it the same way at 10:03:48 and gave the broadcast up. The
  limit of 60 s that 5l assumed is the receiver's, not the startup's.
- The resumed phase started at 10:03:50. The host had waited 42 s for SystemUI to have run 40 s
  (5n.2), against 10 to 19 s in most restarts, because SystemUI had been started again in that
  boot. So the scenario failed whenever 5n.2's case met a restart with work owed.

**Fix.** The wait moves from the host into the driver (`DriverProcess.awaitSystemUi`). The host
starts the resumed phase as soon as the network is set up (11 to 19 s after the boot completed in
that run). The driver takes the boot's start first, then waits until SystemUI has run 40 s, then
dismisses the keyguard. No step runs earlier than before. (Not enough: 5o.13.)

### 5o.13 The same scenario again: the network's setup, too, came before the driver

After 5o.12's fix the scenario still failed in 2 of 15 restarts of a stress run on CI (51051366757):
"its process ended while the harness called `probe.graphId`". The host still set the network up
before it started the resumed phase, which took until 11 to 21 s after the boot completed, so the
process that the boot started could reach the platform's 15 s before the driver answered it. (The
kernel's log shows a process ending about 15 s after the app's probable start; that it was this limit
is inferred, the events buffer of these runs was not kept.)

**Fix.** After a restart the host sets only what keeps the device off the network (airplane mode and
the reject rule, `isolateNetwork`) and starts the resumed phase at once, 1 to 3 s after the boot
completed. The driver takes the boot's start, then ends airplane mode and waits for the network
(`DriverDevice.resume`), then for SystemUI. In 12 runs of the restarts' set (51061547611, 84
scenarios) all passed.

### 5o.14 A restart that never completes: the emulator's graphics fences

Main's run 51028978147: "the device did not complete its boot within 180 s of svc power reboot", in
both restart jobs; 1 of 146 restarts of the stress run 51051366757. The guest's kernel log of that
one names the cause:

- The guest's graphics hand their fences to the kernel driver `goldfish_sync`. Its queue holds 32
  commands (`GOLDFISH_SYNC_MAX_CMDS`), which a kernel worker empties. When the worker is late, the
  33rd command only raises a warning (`goldfish_sync.c:408`) and is written behind the queue, over
  its counter and its lock.
- RenderEngine's next fence then waits for that lock for ever, with a processor of its own. The
  boot stands still.

Every window of every process adds fences, because the emulator offers the guest asynchronous
buffer swaps (its feature `GLAsyncSwap`).

**Fix.** `emulator.sh` starts the emulator with `-feature -GLAsyncSwap`. The driver's interrupts
until a restart's boot completed fell from about 300 to 4, until the first boot completed from about 700
to 23 (run 51070415351); the restarts' set takes as long as before. What is left comes from the
display's composer, one fence for each frame shown. The platform waits for a frame's fence before
it shows many more, so 33 at once are not expected; this is read from the sources, not proven. The
emulator now also writes the guest's kernel log into its own log (`-show-kernel`), which CI keeps, so
that another hang names its cause.

### 5o.15 The sensor service that froze, and the platform with it

PR run 51073368079, part 3 of the self-test: "the app is not installed after the scenario: cmd: Can't
find service: package". The driver's switch into the injection mode (`dumpsys sensorservice
hal_bypass_replay_data_injection`, `EmuCompass.start`) never returned; 66 s later the platform's
watchdog ended the system process. Run 51098235718 repeated the self-test's compass scenarios on
eight emulators for 17 min and kept the threads' stacks: seven of the eight froze, after 26 to 117
scenarios each.

**Cause**, from the stacks and the AOSP source:

- The thread `batchThread` of the emulator's sensors HAL (goldfish `MultihalSensors`) runs without
  end and holds the HAL's lock. The service's next call to the HAL waits for that lock and holds the
  service's own; the platform's threads that call the service wait behind it.
- `batchThread` posts an event that is due, adds the sensor's sampling period to its time, and
  goes on until the time is in the future. A period of `INT64_MAX` overflows the time to a
  negative one, so the event is always due.
- The sensor service asks for that period when it turns all sensors on again
  (`SensorDevice::enableAllSensors`) and the only client of a sensor belongs to an idle app:
  `selectBatchParams` leaves idle clients out and keeps its default, `INT64_MAX`.
- The driver made that state at the end of a scenario. It ended the app and then closed its
  injection, which sets the service back to its normal mode and turns all sensors on again. In
  between, the ended app counts as idle until the service has let go of its listeners.

**Proof.** Run 51118179009 made the state on purpose: a listener of the driver on the magnetometer,
which no other client held, its uid set idle (`cmd sensorservice set-uid-state`), then the injection
closed. The next switch froze the platform at the first try. The control, the same with the
listener unregistered before the injection was closed, passed 138 scenarios. On that run's four
other frozen emulators, the scenario before the freeze had reported a heading, with the app the only
client of the orientation sensor.

**Fix.** `EmuCompass` waits until the service's record lists no listener of the ended app before it
closes the injection or switches the mode (`CompassApp.awaitReleased`).

**The record's wording.** The driver had never found a listener of the app in the record, so a step
never waited for the compass's reading on its way to a new listener (`EmuCompass.motion`). Two
reasons: the record names a connection by its listener's class, not by the app's package, and
since Android 16 it says `N open event connections` where it said `N active connections`. The driver now
finds the listeners by the app's uid and reads both wordings; a record with neither fails the
scenario. This corrects the compass's paragraph in design-stages-2-3.md ("named by its package").

**Checked.** Run 51126240107 repeated the compass scenarios on eight emulators for 17 min: no freeze
in 1595 scenarios. The wait found a listener still held 34 times. The same loop without a working
wait had frozen 13 times in 2306 scenarios (runs 51098235718, 51107558037 and 51118179009).

An earlier version of this fix kept the injection mode between the scenarios. It did not cure the
fault: closing the injection sets the service back to its normal mode by itself. Should the platform's
system process still end, the scenario's artifacts hold the watchdog's traces (`/data/anr`).

## 6. The order of the build

Each step is green on CI (API 37 and 31) before the next; the JVM suite stays green throughout.

| Step | What | Check |
| --- | --- | --- |
| 4.0 | The probes of section 5; their findings recorded here ("as built"). | The job's output on three API levels; every [B] of section 2 turned into [M] or the design changed |
| 4.1 | L2 and L3 without any new step: `arrived` and the hold, `expects`, the death window, the cleanup by attach number, `seam.die`. In the loopback a "process" can end and arrive again. | JVM: tests of the arrival's order, of a dead process's timers and nodes; emulator: `SpikeTest` ends the agent, launches again, sees attach 2, no timer of attach 1 fires, an unexpected start is named with its hosting type |
| 4.2 | The front and the background: 51 on a running app, 55, 56, 57, 252; L8. | The self-test's stages of these steps; `platform-android`'s split-screen scenarios; `my-location`'s "Position updates stop while the screen is off" |
| 4.3 | The ends: 54, 58, 59, 61, 254, with the exit-reason checks. | Their self-tests (base and device); the 7 return scenarios of `screens-and-navigation`; `storage`'s two interrupted writes; `platform-android`'s launch and force-stop scenarios |
| 4.4 | L6 as 5g revised it: the real WorkManager on S, `DriverJobs`' soft run, the network's mirror and the host's setup (no airplane mode); `AppJobs`, `AgentJobs` removed. | "Step 58 lets the platform go on with the app's background work"; `offline-regions` and the notification scenarios as green as in 3b; the scenarios of step 257 without "the agent is not ready" |
| 4.5 | Step 26 after the launch; L7 with its new self-test; L9. | `my-location` 60 of 60 on API 37 (API 31 less step 141's fact); the three known limits removed |
| 4.6 | L10: the update build, step 209, the host's reinstall, `apk.mjs`'s check. | The 4 update scenarios and the self-test; the fourth known limit removed |
| 4.7 | The lifecycle set (D8: 67 scenarios and their self-tests) in its own CI job; the report merge prefers it for these scenarios. | The job green in the pull request's CI; `known-limits.json` lists nothing that the job passes |
| 4.8 | L1: the timing steps in the agent, the other profiles, the cases; the full A/B (both runners, every scenario, one CI run); the shards, the self-test's parts and the timing job switch to the driver; the in-process runner, the ghosts and the test APK deleted; the weights measured again; the agent build's difference from the delivered APK checked by `apk.mjs`. | The merged report equals the last in-process report but for the differences listed by name; wall clock at most 25 min; `check-boundaries.mjs` knows no `emulator` source set of the in-process runner |
| 4.9 | L11: the gate removed. | `verify-local.sh` and CI green without it; `trust.mjs --check` |
| 5.1 | The checkpoint in the driver (`Carry`), each part with a round-trip test. | JVM: every part written and read back; a part that cannot be carried fails by name |
| 5.2 | The host's phase and the resume (`emulator-run.mjs`, node tests from dd3d74c's, with the kind `reboot`). | `node --test android/scripts/`; a dry run |
| 5.3 | The agent's wait on `resuming`; the boot's arrival. | The spike on the emulator: a restart with a download owed, the arrival taken, the download ends without a launch |
| 5.4 | Steps 60 and 219; the job of the restarts. | The 7 scenarios and the self-tests of `platform.feature` green |
| 6 | D10's text for STEPS.md 4.8, now "every scenario runs in a driver outside the app's process", with the driver's models named (the freezer, airplane mode with forced jobs, step 219's cut); CI green. | The product owner's approval in the pull request |

## 7. Risks

| Risk | Seen in | If it fails |
| --- | --- | --- |
| ~~A forced job behaves unlike a normal one~~ Happened (5e: WorkManager stopped the forced work, reason 7); 5g took the mirror and the soft run. Left: the platform's scheduler starts work at a real-time instant that S does not know | P4, 4.4, 5g | The soft run starts only due, owed work; a start that S did not expect fails by name with the job's line; the platform's own trim of an empty process is expected (N7) |
| The freezer cannot be switched off on a level without a boot | P3, 4.2 | One more boot a job (about 40 s); or unfreeze before each call on API 34 and later |
| The hold of an arrival meets a platform limit (a job service's bind, a broadcast) when D is in a long step | 4.1, 5.3 | Arrivals are also taken by the watchdog thread's timer, which only releases with S while D is provably between two events |
| `am stack remove` differs on API 29 and 30 | P1 | `IActivityTaskManager.removeTask` by reflection under the shell's identity (the driver already runs with `--no-hidden-api-checks`) |
| The platform restarts the app by itself after `SIGKILL` in front on some level (a loop, as 3b.1 saw at the start) | P2, 4.3 | Step 58 in front removes the task first where the probe shows the restart, and records it as that level's fact |
| The exit-reason check is too strict across levels (names changed between 12 and 16) | 4.3 | The check compares reason codes, not texts; a level without `exit-info` (29) skips it |
| A scenario of the full A/B passes in-process only because the process was pinned | 4.8 | It stays red and is reported (QA-2); the spec binds, not the old runner |
| `BOOT_COMPLETED` reaches the app later than the resumed driver's first steps, so the work resumes "late" in S | P6, 5.3 | The resume waits (real time, at most 60 s) for the boot's arrival when work is owed, before its first step |
| The update build doubles the agent APK's build time in CI | 4.6 | Build it in the job that builds the APKs only, in parallel; it is a second `assembleAgent` with one property |
| The 20-job limit with the restarts' job | 5.4 | The plan drops one self-test part or folds the restarts into the last shard by weight |

## 8. Open questions for the product owner

1. **L1 replaces the A/B gate of decision 2** with the measurement of 3b.6 and a full-suite
   comparison inside stage 4. Confirm, or keep two runners until change 7.
2. **The scenarios test the agent build**, not the delivered APK (L1's first risk); the delivered
   APK keeps `apk.mjs`, the cases and `app-start.mjs`. Confirm that this is the report of QA-3.
3. **Three models stay on the driver** and go into STEPS.md 4.8's text: the freezer off (L8), the
   device's network as a mirror of the world's, validated without a probe and reaching nothing,
   with WorkManager on S's clock and the soft run of due work (L6 as 5g revised it), step 219's
   loss as the world's cut (section 4). The text needs the approval D10 already asks for.
