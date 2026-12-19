# Design

## Context

The emulator runs each scenario as one `am instrument` in the app's own process (design D6.3 of
`android-app`). The world, S, the step definitions and every read of the user interface (the
unmerged semantics tree with the app's own keys, idle, Compose's clock, frame shots, the app's
graph and private files) live in that process. Ends of the process are modelled there by ghosts
(`EmuGhosts`). Four tests remain known limits because the platform itself must end the process:
a withdrawn location permission (two my-location scenarios), the end of a grant "only this time"
(self-test of step 29) and an update (self-test of step 209).

The survey for this change found that a driver in a process of its own (the research's target)
would have to serve nearly all of `harness/ui/`, `run/Idle` and `run/Advance` through an agent in
the app: a rewrite. The product owner was asked to choose between three scopes; this design is
option 1, the smallest.

### The probe

`android/scripts/emulator-probe-lifecycle.sh` ran the delivered app, without the harness, in
airplane mode on API 37 and API 31 (CI run 50473317180, 2026-12-19). Same on both:

| What | What the platform did |
| --- | --- |
| `pm revoke` of the location permissions, app in front | Ended the process at once (exit reason `PERMISSION CHANGE`) and removed the task. Did not start the app again. |
| The same, app in the background | Ended the process at once; kept the task, its activity destroyed with its saved state. Did not start the app again. |
| `install -r` while the app was closed | Did not start the app (10 s watched). |
| A grant "only this time" (the real dialog), app in the background | Took the grant back 60 to 67 s after the app left the front, ending the process (`one-time permission revoked`); kept the task. |
| `am force-stop` (what `am instrument` and the end of an instrumentation do) | Removed the task. |

## Decisions

### D1. Phases: one instrumentation per life of the app's process

A scenario runs as one or more phases. A step whose platform action ends the app's process:

1. writes a checkpoint (D3) to the app's external files, where the reports already go;
2. sends the status `phase` with the checkpoint's name and what the host is to do (D5);
3. lets the platform end the process (a withdrawal), or ends its instrumentation (the others).

The host (`emulator-run.mjs`) reads the `phase` status, does its part, and starts the next
instrumentation with `-e sunshine.resume <checkpoint>`. That phase builds the run from the
checkpoint and goes on where the step left off. The host joins the phases into one entry of the
report: one result, the sum of the durations, the phases' timings each under its own name. A
process that dies without a `phase` status is a failure as before.

Alternatives considered:
- A driver in its own process with an agent in the app (option 3): a rewrite of the user
  interface's reads; not taken.
- `am instrument --no-restart`, which attaches to a running process without the force stop: the
  process would already run the delivered `SunshineApplication` with its real platform, since the
  harness enters only through `HarnessRunner.newApplication`; it would reach live servers (QA-6).

### D2. Which ends are real

| Step | When | What ends the process |
| --- | --- | --- |
| 26 | After the launch, withdrawing a location permission the app holds | The platform, at `pm revoke` (its own rule since Android 14 and on the probe's API 31). |
| 54 | While the app holds a grant "only this time" | The end of the phase (the close as today, then the instrumentation's end, whose force stop is the removal from the recent apps); the host then waits until the platform has taken the grant back, at most 90 s. |
| 209 | Always (the app is closed, as the step requires) | The end of the phase; the host installs the update APK (D6). |

Every other end (steps 54 otherwise, 58, 59, 60, 61, 219, 254) keeps the ghost model. Option 2 of
the decision would move them to this runner.

### D3. The checkpoint carries data, and fails by name on anything else

The world is not serializable (lambdas, the app's callbacks in held exchanges). The checkpoint
carries, as JSON with a parcelled bundle:

- the step to go on at (D4: a withdrawal in front runs step 26 again, which finds the grants as
  they are, then returns the app to the front);
- S (its time and the app's zone) and the world's clock (the device's zone, the start, launched);
- the world's network and the request log, numbered on across processes (a new process is a new
  number; an exchange still open at the end ends as failed, "the app's process ended");
- the stored files and their reads, as the world's storage holds them;
- the positions as the device part set them (the last known position, given again as the
  platform's last known one); the grants and the location switch stay on the device;
- the self-test's stub (its elements and taps);
- the state that the platform keeps for the app's activity (D4);
- the steps that ran, and the run's phases so far (an earlier phase's under `phase n: `).

A part that holds anything else at that moment fails the step: "<part> holds <what>, which cannot
be carried across a real end of the app's process (change `emulator-real-ends`)". In the world: a
rule (also the mobile data's), a server override, a held request, a stated terrain, horizons, a
storage condition, a failing removal, an armed end. On the device: a changed window (language,
time zone, animation scales, clock, screen reader, free windows, rotation, size, density, text
size, dark mode), a reported heading, a forced storage condition, a network that is not online or
is metered, a refusal of foreground jobs, and background work that WorkManager's test mode, which
lives in the instrumented process, has not finished. Each such part is added when a scenario needs
it; none is dropped.

The hook's entries and the records of opened links are per life of the app's process: a phase
starts with them empty, as the app's own memory after a real end. (They do not fail the step: a
real end empties them on a phone too.)

The checkpoint is the file `sunshine-phases/<scenario's slug>-<phase>.json` in the app's external
files (`OnDevice.phases`); the status `phase` carries its path, its kind and the step to go on at.
The step's device part throws `RealEnd` (`harness/run/RealEnd.kt`); `ScenarioRun` writes the
checkpoint (`harness/run/Carry.kt`), sends the status, then does the end: a withdrawal revokes and
waits at most 10 s for the platform to end the process (else the step fails by name); the other
kinds end the phase, and the test ends without an entry. At a phase end the device undoes only
what the next instrumentation sets again (the test providers, the mock location app op); the
host's reset runs only before the first phase, so the grants, the location switch and the stored
data stay as the scenario left them.

### D4. The kept task is carried by the harness

The next phase's `am instrument` force-stops the app, which removes the task that the platform
kept (probe). So the checkpoint carries the activity's saved state, as the platform keeps it
(parcelled, `EmuAppProcess.keptState` and `Carry.parcel`), and the next start of the activity
gets it (`EmuGhosts.restore`, set by `EmuDevice.keptState`), as the ghost model does today: a return after the end restores, a launch
does not.

Step 26 after the launch is "a change made outside the app" (STEPS.md 6.4). On Android a user makes
it in the system settings, so the app is not in front at that moment. With the app in front the
definition therefore sends it to the background (step 55), withdraws, and returns it to the front
(step 56) in the next phase; in the background it only withdraws. (GEN-6 reading; the JVM's model
is unchanged.)

### D5. The host's part

| Status `phase` says | The host |
| --- | --- |
| `ended` (step 26) | waits until the app's process is gone, at most 10 s |
| `once` (step 54) | waits until `dumpsys package` shows no granted permission with the flag `ONE_TIME`, at most 90 s of real time |
| `update` (step 209) | installs the update APK over the app (`install -r`), then, after the scenario, the delivered APK and the test APK again (`install()`) |

Before it starts the next phase it reads the event log (`am_proc_start`) since the end: if the
platform started the app meanwhile, the scenario fails ("the platform started the app outside the
harness", QA-6). The probe saw no such start.

### D6. The update APK

`run.mjs apks` also builds `app-update.apk`: the same app with version code 101
(`-Psunshine.versionCode=101`, read by `app/build.gradle.kts`); `apk.mjs` checks it as the
delivered APK, but for its version code. The host pushes nothing for it; it installs it from the
runner.

### D7. STEPS.md 4.8

A bullet in 4.8 says, for the next generation, why the emulator ends the app's process for real
in these steps and how a run goes on (phases, the world carried as data). STEPS.md goes to 1.6
with a row in its changelog. The product owner approves the text in the pull request.

## Risks

- A real end costs real seconds: about 5 s for a withdrawal, 5 to 65 s for a grant once, about
  10 s for an update and the reinstall. Eight tests have one today (two my-location scenarios,
  four scenarios with step 209, the self-tests of steps 29 and 209), in the existing shards.
- The checkpoint carries only what the four tests need today; the next scenario with a real end
  may meet a part that fails by name (D3), which is the point.
