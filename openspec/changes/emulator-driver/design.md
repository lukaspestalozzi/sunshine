# Design

## Context

Today (design D6.3 of `android-app`) one `am instrument` a scenario runs in the app's process:
`HarnessRunner.newApplication` swaps in `HarnessApplication`, whose platform is built from the
world, and every step, the world, S and every read of the user interface live there. The survey
for this change (2026-12-19) measured what moving the driver out means:

- The harness's reads of the user interface (`harness/ui/`, about 5,200 lines) use the unmerged
  semantics tree with the app's own keys (`SunshineSemantics`), text layouts, Compose's test input,
  `PixelCopy` right after a frame, the app's graph and private files; idle (`run/Idle`) and the
  advance of S and T (`run/Advance`) read in-process objects. The `Device` interface (about 86
  members) is the smaller part.
- The world holds lambdas and the app's callbacks; it is not serializable.
- `am instrument` force-stops its target (the task and its saved state go); `--no-restart`
  attaches only after the process has created its `Application`.
- The lifecycle probe (`emulator-probe-lifecycle.sh`, CI run 50473317180, API 37 and 31): a
  withdrawal ends the process at once (in front the task goes, in the background it stays with
  its saved state); the platform starts the app by itself neither after a withdrawal nor after an
  update; a grant "only this time" ends 60 to 67 s after the app left the front, ending the process.

Change `emulator-real-ends` (option 1, in phases) passed all four tests but kept the ghosts and
the pinned process; it is replaced by this change.

## Decisions

Stages 2 and 3 are designed in detail in `design-stages-2-3.md`. Its changes O1 to O11 amend
this design where they differ: stage 2 cuts the whole of the app's side (`AppSide`: the user
interface, T and idle, named reads of the graph, the private files), not only the reads (D4); S
keeps one queue, in the driver, whose entries for the app's timers call the agent (D5); checks
between two frames run in the agent (D4); a loopback mode proves the remote side on the JVM
(stage 3a) before the emulator (3b); the stub comes by an `AppComponentFactory` (D9); the roots
come from `WindowInspector` (D3).

### D1. Three APKs, two processes

| APK | Package | Process | Holds |
| --- | --- | --- | --- |
| `app-release.apk` | `com.sunshine.app` | the app's | The delivered app. Unchanged; the in-process runner tests it until change 7. |
| `app-agent.apk` | `com.sunshine.app` | the app's | The same code with the agent (D3): `AgentApplication`, debug-signed like the delivered one. Never delivered. |
| `driver.apk` | `com.sunshine.driver` | its own | The self-instrumenting test module `:driver`: the runner, the steps, the world, S, the report (D2). |

The agent build is a build type `agent` of `:app` with the module `:agent` as its only extra
dependency and `AgentApplication` as its application; `apk.mjs` checks that the delivered APK
holds no class of `:agent`, `:harness` or `:driver`. `:driver` is a `com.android.test` module with
`android.experimental.self-instrumenting` (Macrobenchmark's layout; Patrol 5.0 uses it).

Alternatives considered:
- The agent as a second instrumentation of the app (today's test APK): it pins the process at the
  foreground-service state, dies with it, and its start force-stops the app; a process that the
  platform starts has none. Not the best end state.
- The whole runner in the host (Appium, Maestro): every step rewritten outside Kotlin, a network
  hop per command, no access to the app's semantics keys.

### D2. The driver holds the world, S and the scenario

The driver runs the step loop, the step definitions and the world as today's `ScenarioRun` does,
in its own process, which no end of the app's process touches. It acts as the user and the system
do: the shell through `UiAutomation` (grants, `pm`, `am`, `cmd`, settings, input, screenshots), the
platform's windows through UI Automator, the test location providers as their owner (today's
`PositionFeeder` moves here), the sensor injection under the shell's permission.

### D3. The agent: the app's side of the seam and of the reads

`AgentApplication` attaches to the driver in `onCreate`, before the app's graph exists: a
synchronous `ContentProvider.call` on the driver's provider (signature-checked, as
`PositionFeeder` checks its caller today) hands over the agent's Binder and returns the world's.
Then the platform is built:

| Seam | In the agent build |
| --- | --- |
| `clock` | S's value as the driver last pushed it; the app's timers in a local queue whose first due time the driver reads (D5) |
| `http` | `SimulatedHttp`'s client side: each exchange is a Binder call to the driver's servers; the events come back on a callback Binder |
| `connectivity` | the driver's radio model, pushed |
| `storage` | the real files, wrapped by `FaultyStorage` asking the driver's world for conditions and armed ends; an armed end kills the process mid-write (D6) |
| `hook` | one-way calls to the driver's hook |
| `tasks`, `ambient`, `decoder` | local, counted by the agent's `Busy` |
| `location`, `device` | the real ones |
| `work` | the real `WorkManager` on the platform's job scheduler (D6) |

When no driver is attached (no scenario runs, or it does not answer within 30 s) the agent ends
its own process: the agent build has no route to a live server (QA-6), and the driver reports
every start of the app that it did not expect.

The agent also serves the driver: snapshots of the user interface (D4), input into the app's
views with event times on T, idle, Compose's clock, frame shots, the app's graph where a step
reads it, the app's private files. It installs a test frame clock with
`WindowRecomposerPolicy`, as Compose's test environment does, so that T moves only when the driver
moves it.

The RPC is one AIDL pair (`IWorld`, `IAgent`): `call(method, Bundle) : Bundle` with typed wrappers
on both sides, so that adding a member needs no new AIDL.

### D4. The reads of the user interface behind `UiSource`

`harness/ui/` reads an interface, `UiSource`, not Compose's nodes: roots, nodes (id, parent,
bounds, the semantics entries the harness reads, among them the app's keys), text layouts reduced
to what `Text` and `Fonts` read (lines, glyph boxes, fonts), the activity's views behind a platform
window, input, frame shots. Two implementations:

- `LocalUiSource` over the app's nodes in the process (the JVM and the in-process runner): today's
  code paths, so that both runs are unchanged;
- `RemoteUiSource` over the agent: a snapshot per root, taken by the agent at an idle point and
  cached until the next action or advance; input and frame shots as agent calls.

One copy of every check, whichever runner runs it.

### D5. S, T and idle across the two processes

S's value and the world's timers live in the driver, the app's timers in the agent. `Advance.to`
merges them: it reads the agent's first due time, moves S to the next instant (driver's or
agent's), pushes S to the agent, fires the world's timers, then the agent's on its main thread, then
waits for idle. Idle (STEPS.md 5.2) is both sides idle: the driver's (servers, world timers) and the
agent's (its `Busy`, Compose's pending work, its main looper, no due timer, the platform's motion).
T moves only by the driver's `passT` and `frame`, carried out by the agent.

### D6. Real lifecycle in the driver

| Step | On the driver |
| --- | --- |
| 51, 56 | the launcher's intent, `am start` as the shell |
| 55 | the home key |
| 54 | the task removed from the recent apps, as the user removes it (the shell's `REMOVE_TASKS`; probe) |
| 57 | the sleep and wake keys |
| 58 | the agent kills its own process (`SIGKILL`, no code of the app runs); the platform keeps what it keeps |
| 59 | 55, then 58 |
| 61, 219 | the armed end: the agent writes the part of the tile, then kills its process; 219 then restarts the device (D7) |
| 254 | `am force-stop` |
| 26 | `pm grant` / `pm revoke` and the flags; a withdrawal is the platform's end of the process |
| 29 | the platform's dialog through UI Automator; a grant once ends when the platform ends it: 5 s after the app's last process, or 60 s after the app left the front with its process alive, which ends the process (the driver waits, at most 90 s of real time, where a step or S's advance needs it gone; L7) |
| 209 | `pm install -r` of the agent build with version code 101, while the app is closed |
| 60 | the device restarts (D7) |

Background work: the real `WorkManager` on the platform's job scheduler, on S's clock; the
device's own network mirrors the scenario's (validated without a probe, nothing leaves the
device), and the platform's scheduler decides by its own rules; the driver only runs a job that is
due and owed with the soft `cmd jobscheduler run` (no `-f`, no `timeout`), and expects the
platform's trim of the app's empty process (design-stages-4-5.md 5g, which replaces the forced runs
and airplane mode first planned here); no test mode in the agent build.

### D7. A restart of the device is a phase of the host

A reboot ends every instrumentation. The driver saves its world as data to its own files (S, the
clock, the request log, rules, storage, positions, the report so far; a part that holds anything
else fails the step by name), and sends the status `phase`. The host runs `adb reboot`, waits for
`sys.boot_completed`, and starts the driver again with `-e sunshine.resume`. An agent started by
the platform meanwhile (its job scheduler after the boot) waits for the driver as D3 says.

### D8. Which scenarios run on the driver

Every scenario, by the product owner's decision of 2026-12-20 (design-stages-4-5.md, L1): stage 4
moves the lifecycle scenarios first (54, 58, 59, 60, 61, 209, 219, 254, 26 after the launch, 29
"once") and then, after a full-suite comparison of both runners, all others; the in-process
runner and the ghost model go. The JVM keeps its models (4.8).

### D9. The self-test on the driver

The agent build carries the self-test's stub; with the suite `selftest` the agent starts the stub
in place of the app's activity, as `HarnessRunner.newActivity` does today.

### D10. STEPS.md 4.8

A bullet says: on the emulator the scenarios of the app's lifecycle run in a driver outside the
app's process, against a build of the app whose platform reaches the world wherever its process
was started; the platform ends, restarts and updates the app for real; the world lives in the
driver and is saved across a restart of the device. STEPS.md goes to 1.6; the product owner
approves the text.

## Delivery

One OpenSpec change, delivered in stages on PR 56; each stage green on CI before the next.

| Stage | What | Proves |
| --- | --- | --- |
| 1 | Spike: `:agent`, the build type, `:driver`, the attach, one scenario (launch, an element shown) | AGP's self-instrumenting module, the attach before the graph, Compose's clock in the app without instrumentation, one snapshot |
| 2 | `AppSide` with `LocalAppSide` (O1); the harness outside `side/local/` reads only it | no change: JVM and in-process runs green |
| 3a | The remote side (`RemoteAppSide`, the seam of D3, one queue of S) through a loopback on the JVM (O5) | the JVM suite green in loopback |
| 3b | The same between the driver and the agent on the emulator | a capability without lifecycle (e.g. `map-screen`) green on the driver |
| 4 | D6 without restarts, D8, D9; the four known limits leave | the lifecycle set green on the driver; ghosts gone |
| 5 | D7 | steps 60 and 219 green |
| 6 | D10; the gate removed (decision 4) | CI green, STEPS text approved |

## Risks

- Compose's test clock in a process without instrumentation (stage 1 shows it or not).
- Frame-exact checks (steps 235, 238 to 242) across two processes: the frame shot is taken by the
  agent right after the frame, as today.
- Speed: a Binder call per read; snapshots cached per idle point. Measured in stage 3 and change 7.
- AGP's self-instrumenting flag is experimental.
- The job scheduler's real behaviour after a reboot may differ from today's model; that is the
  point, and a scenario that disagrees stays red and is reported (QA-2).
