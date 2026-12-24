# Design

## Context

See `proposal.md` for the motivation and the product owner's decisions. What shapes the approach:

- Every full job of `.github/workflows/ci.yml` has the same condition: a pull request, or a push
  to `main`. No job looks at the changed files.
- Android's scenarios run twice. The JVM run (Robolectric with the app's real Compose UI, 977
  scenarios, 1.4 s each) is checked by `android/scripts/verify-jvm-report.mjs` and counts for
  nothing. The emulator run (1,007 scenarios in 13 shards, 9.9 s each) writes the platform's
  report (STEPS.md 4.8, "Which run counts").
- STEPS.md 4.8 already lists the steps that need the emulator and the steps that the JVM models.
  `tools/spec/lib/steps-doc.mjs` reads the first list from the document, the vocabulary gives
  each step `needsEmulator`, and the harness's self-test compares it with the definitions.
- `tools/checks/merge-reports.mjs` joins parts and refuses two different results of one entry.
  `tools/checks/report-check.mjs` knows one report per platform.
- `main` has no required status check (ruleset 29182895 holds only the pull request rule), so a
  job that is skipped blocks no merge.
- GitHub's Free plan runs 20 jobs at once, 5 of them on macOS.

## Goals / Non-Goals

**Goals:**

- A pull request spends runner time only on what can change its verdict.
- One definition of "device scenario", read by the runner that selects and by the check that
  judges, so that the two cannot disagree.
- A scenario's result in a pull request's report never rests on a model of the platform.
- `main` after a merge proves everything on the devices, as a pull request did before.

**Non-Goals:**

- Fewer scenarios, merged scenarios or scenarios moved to unit tests (decision 5a).
- A faster emulator scenario or a faster JVM run (`test-speed-repairs`).
- iOS's jobs (`ios-test-tiers`).

## Decisions

### D1 Android's device steps stand in STEPS.md 4.8

A step is a device step on Android when its result on the JVM rests on something other than the
app's own code: a model of the platform, or the platform's layout, drawing and assistive
technology. The list stands in STEPS.md 4.8 beside the two lists it builds on, and the product
owner approves it by merge.

| Group | Steps | Scenarios |
| --- | --- | --- |
| The steps that need the emulator (4.8, unchanged) | 30, 60, 181 to 184, 211 to 213, 219, 244, 245, 252, 253, 259, 263 | 30 |
| Location that the platform gives or asks for | 25 to 29, 31, 203, 256 | 90 |
| Storage that the platform owns | 38, 42, 43 | 12 |
| The device, the window and the app's life | 44, 45, 46, 48, 49, 54 to 59, 61, 209, 254 | 118 |
| The system's back and its keyboard | 81, 119 | 20 |
| Layout and drawing | 101 and every step of 6.11 | 136 |
| The map's pixels and frames | 143 to 146, 235, 238, 239, 240 | 80 |
| Accessibility | 87 and every step of 6.15 | 13 |

Together: 399 of the 1,007 scenarios outside the timing job, 80 of 173 minutes of emulator
scenario time (`android/harness/weights.json`). A scenario counts once, in every group it uses.

No device steps, with the reason:

- The launch (51, 52): every scenario has one, and each device scenario and the timing job launch
  the app on the emulator.
- The network (5 to 7) and what the app opens outside itself (111 to 113): the emulator models
  them as the JVM does (4.8, "the main models that remain").
- Taps, typing, sliders and map gestures (6.7, 6.9): on both runs they reach the same Compose
  input code. The JVM does not hit-test as a finger does; steps 101, 127 and 229 check what a
  finger needs, and they are device steps.
- What an element shows, whether it is shown, selected or enabled (6.10 without 101 and 119),
  requests (6.13) and stored data (6.14 without the emulator's steps): the app's own state, read
  through the same semantics tree.

Alternatives: (a) The list in a file of `android/harness/`, as an implementation's own. Rejected:
4.8 already holds the lists it extends, the tools already read 4.8, and a second place would have
to be kept equal. (b) Only the steps that 4.8 calls models, without layout and pixels. Rejected:
the faults that only the emulator found in the generation were memory, layout, clipping and
speed. (c) Every step that touches the UI. Rejected: that is every scenario.

### D2 Device scenarios, and one smoke scenario per rule

A scenario of a platform is a device scenario when it uses a device step of that platform, or
when it is the first scenario, in the order of its capability file, of a rule none of whose
scenarios uses one. The second part adds 34 scenarios (4.6 minutes): every rule of the spec that
has an Android scenario then runs at least once on the emulator in every pull request, so a part
of the app that does not start or draw on the device is seen before the merge. Timing scenarios
are not counted here: they always run on the device, in their own job.

`tools/spec/lib/generate-core.mjs` computes it in `listing()`, as `device: ["android"]` on each
scenario, from the vocabulary's new `deviceOn` of each step. `list.mjs` prints it. Android's
`features.mjs` copies it into `android/build/scenarios.json`. No tag is generated and no runnable
copy changes: the JVM run does not leave device scenarios out, so no runner needs to see the
property in the feature file.

Alternatives: (a) No smoke scenarios. Rejected: `selected-location` and `terrain` would have no
scenario on the emulator in a pull request. (b) One per requirement: 106 scenarios and 15.6
minutes for little more. (c) A hand-picked set: a list to maintain, and nobody to say when it is
wrong.

### D3 Which run counts (STEPS.md 4.8, version 1.7)

The bullet "Which run counts" is replaced, and a bullet "Device steps" is added before it with
the table of D1 as a list. The new text:

> - **Device steps.** On the JVM the result of these steps rests on a model, or on a platform that
>   is not there, so for a scenario that uses one only the emulator's result counts.
>   The device steps are: the steps that need the emulator; the location that the platform gives or
>   asks for (steps 25 to 29, 31, 203 and 256); the storage that the platform owns (38, 42 and 43);
>   the device, the window and the app's life (44, 45, 46, 48, 49, 54 to 59, 61, 209 and 254); the
>   system's back and its keyboard (81 and 119); what the platform lays out and draws (101,
>   every step of 6.11, 143 to 146, 235, 238, 239 and 240); and what assistive technology gets (87
>   and every step of 6.15). A scenario is a device scenario when it uses a device step, or when it
>   is the first scenario, in its capability's file, of a rule none of whose scenarios uses one. A
>   timing scenario and a case scenario are left out of both: they have their own jobs (2.7).
> - **Which run counts.** On `main` the emulator runs every `@android` scenario, and its results
>   are the platform's test report (QA-3). In a pull request the emulator runs the device scenarios
>   and the timing scenarios, and the JVM run gives the result of every other scenario (DX-4); the
>   report check takes no device scenario's result from the JVM. A scenario whose result rests on a
>   model passes on the JVM only as far as the model is right.

The lock (QA-5) fails on the replaced bullet, as it does for every version of STEPS.md.

### D4 The spec's wording (draft 0.15)

DX-3's last row becomes two rows:

> | Full CI of a pull request, for the platforms it touches (DX-4), wall clock | SHOULD ≤ 20 min |
> | iOS: the same with the simulator's jobs on GitHub's macOS runners | SHOULD ≤ 60 min, the verdict of the jobs on Linux ≤ 10 min |

DX-4 becomes:

> **DX-4 What CI runs when.** A push to a branch without a pull request runs only the fast jobs
> of DX-3. A pull request also runs, for each platform it touches, the scenario suite, split into
> parallel shards of similar duration, and the timing tests in their own serial job (BUDGET-2).
> It touches a platform when it changes a file of that platform's folder, and every platform when
> it changes the spec, the scenarios, `openspec/STEPS.md`, a shared tool or CI itself. On the
> apps, a pull request's run on the device (the emulator, the simulator) holds the device
> scenarios, which `openspec/STEPS.md` defines, and the run without a device gives the result of
> every other scenario; the harness's self-test runs on the device only when the pull request
> changes what it tests. `main` runs everything after each merge: every platform, every scenario
> on its device, and every self-test.

The first line of the spec says `Draft 0.15` and names this revision. QA-3 keeps its text.
`docs/implementation-overview.md` and `docs/generation/ios-preparation.md` cite a draft by number
in sentences about the past and stay.

Decision 4a asks for iOS's Linux jobs to gate a pull request. GEN-9 keeps its text: a pull
request is marked ready when CI passes on its last commit, the simulator's jobs included. "Gate"
is read as the first verdict, within 10 minutes; the product owner can still merge on it.

### D5 The plan job and `tools/checks/ci-plan.mjs`

A job `plan` is the first job of every run. It gives the outputs `web`, `android` and `ios`
(`true` when the platform's full jobs run), `tier` (`pull-request` or `main`) and
`android-device-selftest`. Every full job needs `plan` and adds its platform's output to its
condition; the fast jobs and the targeted jobs do not change.

`node tools/checks/ci-plan.mjs --event <name> --ref <ref> [--base <ref>]` prints the outputs.
For a pull request it reads `git diff --name-only <base>...HEAD` (the job checks out the whole
history, as `lock` does) and sorts every changed path by the first row that matches:

| Paths | Touches |
| --- | --- |
| `web/`, `android/`, `ios/` | that platform |
| `docs/`, `openspec/changes/`, `.claude/`, `.agents/`, and at the root `*.md`, `LICENSE`, `NOTICE` | nothing |
| anything else: `spec/`, `openspec/specs/`, `openspec/STEPS.md`, `openspec/config.yaml`, `tools/`, `scripts/`, `.github/`, the root's `package.json`, `pnpm-lock.yaml`, `.node-version`, and every path that no row names | every platform |

A path that nobody thought of runs everything: the table can only err towards more tests. For a
push to `main` every output is `true`. For any other event the full jobs' own condition already
says no.

The emulator's self-test is wanted (`android-device-selftest`) on `main`, and in a pull request
when a changed path touches every platform or lies in `android/` outside the app's own sources.
The app's own sources are `android/core/src/`, `android/applib/src/` and `android/app/src/main/`,
without the parts of the harness that lie among them as `docs/trust-critical-files.md` names
them: the seam (`sunshine/app/platform/`), the hook (`sunshine/app/testhook/`) and `:app`'s
Kotlin. So a change to the harness, the driver, the agent, the hook, the scripts, a build file
or a lockfile runs it. The self-test on the JVM runs with every Android run as before.

For any event other than a pull request and a push to `main`, every output is `false` and `tier`
is `none`. The command prints nothing and exits with 2 when it cannot read the changes, so the
job fails and no full job runs unnoticed.

Alternatives: (a) `on.pull_request.paths` filters. Rejected: they filter the whole workflow, not
a job. (b) An action such as `dorny/paths-filter`. Rejected: the table is trust-critical and
belongs in a tested script of this repository; a third-party action would be one more pin.
(c) `main` filtered by the merge's changed files as well. Not taken: decision 1a says `main` runs
all, and that run is the net under the table above. It would save up to 3 hours of macOS jobs
after a merge that does not touch iOS; the condition is one line if the product owner wants it.

### D6 The emulator's shards in a pull request

`emulator-run.mjs` learns `--tier pull-request|main` (default `main`, so every local command and
every existing option behaves as before). With `pull-request`:

- `--shard n/m` and `--plan` take only the device scenarios of the default profile.
- `--plan` prints as `count` the number of shards that the selected scenarios need at
  `shardS` seconds of scenario time each, a new key of `emulator-images.json`, and never more
  than `shards`. The 417 device scenarios of the default profile weigh 74 minutes. `shardS` is
  480: 10 shards of about 7.5 minutes of scenarios, each a job of about 10 minutes with the
  image, the boot and the install. The restarts set's job takes about 12 minutes (run
  51141788022), so smaller shards would not bring the report sooner. Shards of 720 seconds, the
  size of `main`'s 13, would be 7 jobs of about 14.5 minutes: the same runner minutes, and the
  report about 4 minutes later.
- The restarts set, the other profiles and the timing scenarios run as on `main`: all their
  scenarios use a step that needs the emulator, or are timing scenarios.
- `--plan` fails when a device scenario is in no job, as it fails today for any scenario.

The job `android-emulator-plan` passes the tier of `plan`. The self-test's parts and the
restarts job's self-test part run when `android-device-selftest` is `true`; the job
`android-emulator-selftest-complete` runs with them.

### D7 The report check

`report-check.mjs --platform <p> --report <device report> --in-process <report>`:

- A scenario of the platform must be in `--report`, or, when it is no device scenario, no timing
  scenario and no case scenario, in `--in-process`. Otherwise it is `missing-scenario`, also when
  the in-process report holds it.
- A scenario in both reports must have the same result. Two results are the new finding
  `runs-differ`, which names both.
- `extra-…`, `skipped-…` and the other findings apply to both reports. The in-process report may
  hold device scenarios (the JVM runs them); they are not extra, and their results are compared
  with the device's.
- The summary says how many results come from each report.
- Without `--in-process` the verdict does not change. The summary then lists the failed scenarios
  that are no device scenarios under a heading of their own: a pull request did not run them on
  the device, so the list shows what the device steps of D1 miss.
- The check still has no option that accepts a finding.

`report-android` in a pull request merges the emulator's parts and the cases into the device
report, merges the JVM's parts into the in-process report, and checks both with the command
above. On `main` it runs today's command. `verify-jvm-report.mjs` stays in the JVM's own job: it
proves that the JVM run is complete on its own terms.

Alternative: merge all parts into one report and trust the runner's selection. Rejected: a
runner that selected too few device scenarios would be covered by the JVM's entries, and the
report would not show it. The check must know the difference; the runner and the check read the
same `device` property (D2).

### D8 The local check

`scripts/verify-local.sh` gets the step of `plan` (`ci-plan.mjs` with the local base, printing
what a pull request would run) and its tests. Its other steps do not change: locally it runs what
the machine can run, and this machine has no emulator. `BASE_REF` runs stay as they are.

## Budgets and how they are checked

- DX-3, full CI of a pull request ≤ 20 min for the platforms it touches: task 5.2 reads the wall
  clock of this change's own pull request runs and of one run with an Android app-only commit.
- DX-3, fast jobs ≤ 5 min: `plan` adds one job of under a minute and delays no fast job.
- DX-4 is what this change implements; `tools/checks/test/ci-plan.test.mjs` holds its table.
- BUDGET-2: untouched.

## Risks / Trade-offs

- [A fault that only the device shows, in a scenario that is no device scenario, reaches `main`.]
  → `main` runs every scenario on the emulator after each merge and goes red; the next change
  starts from that report. The generation's emulator-only app faults (memory, layout, clipping,
  speed) fall into the device steps, the timing job or the smoke scenarios.
- [The table of D5 skips a platform that a change does affect.] → Unknown paths run everything;
  the shared inputs are named; `main` runs all. The table's tests name one path per row.
- [`main` after a merge takes the 20 runners for about 30 minutes, and with iOS the 5 macOS
  runners for about 3 hours.] → Known and decided (2b). D5 alternative (c) is the remedy if it
  hurts.
- [The list of D1 is a judgement.] → It is in an approved input, and a step that proves wrong is
  moved by a new version of STEPS.md. Every such case shows itself: on `main` the report check's
  summary lists, under a heading of their own, the failed scenarios that are no device scenarios
  (D7), which no pull request ran on the device.
- [A pull request's report mixes two runs.] → The summary says so, and the check keeps device
  scenarios apart (D7).

## Migration Plan

1. Rules, tools and their tests land first on the branch; the full jobs keep running until the
   plan job is wired, so every commit is checked as before.
2. The pull request itself touches shared inputs, so its own runs are full runs on the
   `pull-request` tier: they show the Android part working.
3. Rollback: revert the commit that wires `plan` into the conditions; the tools are inert without
   it.
4. After the merge, `main`'s run is the full run as today.

## Open Questions

None that changes the tasks. The product owner reads D1 (the device steps), D3 and D4 (the
wording of the rules) in the pull request; the merge approves them.
