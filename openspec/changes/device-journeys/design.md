# Design

## Context

`test-tiers` (merged 2026-12-24) made a pull request run 433 of Android's 1,007 scenarios on the
emulator and left every scenario on the emulator to `main`. Its first run on `main`
(51537507648) took 31 min and was green. The product owner then asked whether a few user stories
that use several features in succession could replace the device suite, and decided: journeys
only, the timing scenarios and the cases stay on the device, the 30 emulator-only scenarios are
folded into the journeys and the APK's checks, and the iPhone follows after pull request 60.

What a device run costs, measured in run 51497329010: a shard of 42 scenarios took 497.5 s, a
mean of 11.7 s a scenario, of which the two launch steps take about 5 s; a device job spends
about 1.9 min before its first scenario; the restarts set takes 76 s a scenario. The JVM runs the
same scenarios in 1.2 s each.

What the device found, from the generations' records (`journeys/README.md`): 5 to 11 faults of
the app on Android and 4 to 7 on the iPhone, against about 110 groups of failures of the harness,
CI or the platform. Three of the iPhone's faults were found in the pictures that CI takes and by
no scenario.

Constraints that shaped the design:

- A requirement's name starts with the id of a rule of sections 1 to 6, and a scenario's tags
  follow its requirement's scope (`openspec/STEPS.md` 2.2, 2.4; the rule check).
- Every requirement needs a scenario, a case or a manual check for each platform of its scope
  (QA-1); on the iPhone a journey, or nothing, may stand in for it (D9, `openspec/STEPS.md` 2.4).
- Each scenario with a device tag runs on one image, chosen before its first step (2.7).
- `android/scripts/apk.mjs` reads the permissions it expects from the table of step 184 in a
  scenario of ANDROID-2.
- The emulator exists only in CI. A journey can be run locally only on the JVM.

## Goals / Non-Goals

Goals: the device proves what only a device shows, once per kind and in few launches; a pull
request and `main` run the same; every rule keeps a scenario; the journeys are reviewed as text
before any code changes.

Non-goals: a faster run without a device; fewer scenarios without a device; a real phone.

## Decisions

### D1 A journey is a scenario named `Journey: …`

A journey is a scenario of the capability specs whose name starts with `Journey: `, as a manual
check's starts with `Manual check: `. It is written in the step vocabulary and may hold several
actions and checks, which 2.3 already allows. It carries `@android @ios` or one of the two, never
`@web`: the website's every scenario runs in the browser, so a journey would prove nothing there.

A journey stands under the rule it mainly proves, in a requirement whose scope has no website:
either an existing requirement of the apps or of one platform, or a requirement of its own named
`<ID> <Title> – journey` whose text starts with `Apps:`, `Android:` or `iOS:`. The generator adds
the tag `@journey` to its runnable copy, and the listing gives `journey: true`.

Alternatives considered:

- A capability `journeys` under a new rule of section 7. The rule check refuses a requirement
  named after a rule of section 7, and three requirements whose every scenario is emulator-only
  would be left without any (D4).
- A tag `@journey` in the tag line. 2.3 allows only platform tags there, and a name is what the
  report and a targeted run already use.
- Journeys outside the specs, as test code. They would escape the step vocabulary, the scenario
  check and the product owner's review of their text.

### D2 Which run counts

| Kind of test | Run that gives its result |
| --- | --- |
| A scenario that is no journey, no timing scenario and no case scenario | Without a device: the JVM (Android), the model on Linux (iPhone), the browser (website) |
| A journey | The device: the emulator, the simulator |
| A timing scenario, a case | As today: Android on the emulator in their own job, and the JVM's case job |

A pull request and `main` run the same; the tier of `test-tiers` goes. The JVM run also runs each
journey that uses no emulator-only step, so that a journey can be run and debugged locally. That
result is not the report's: the report check takes a journey's result from the device's report
only, as it takes a device scenario's today.

A scenario whose result rests on a model passes only as far as the model is right. The journeys
cross each modelled part of the platform once: the permission dialog and its withdrawal (j04),
rotation and the end of the process with saved state (j06), an update (j06), a device restart and
a power loss (j07), the network's state and low storage (j08), the windows (j09), and the old
system images (j10).

### D3 The journeys

23 scenarios in 12 files under `journeys/`, 1,185 steps, each file in the form of a delta spec that
the lint accepts, with a notes file that names the source of every value:

| File | Requirement | Scenarios | Steps | Tags |
| --- | --- | --- | --- | --- |
| `j01-first-look` | `VIEW-5 Launch – journey` | 1 | 59 | apps |
| `j02-sun-and-shade` | `OVL-7 The whole day – journey` | 1 | 96 | apps |
| `j03-finding-a-place` | `FIND-1 Search page – journey` | 1 | 61 | apps |
| `j04-where-am-i` | `POS-2 Permission – journey` | 1 | 69 | apps |
| `j05-packing-a-region` | `REG-5 Downloading – journey` | 2, one per platform | 73, 72 | Android, iOS |
| `j06-interrupted-and-back` | `VIEW-4 Nothing is lost – journey` | 1 | 64 | apps |
| `j07-android-download` | `REG-5 Downloading – notification on Android` | 1 | 68 | Android |
| `j08-bad-connection` | `STATE-2 Offline notice – journey` | 1 | 55 | apps |
| `j09-every-screen` | `VIEW-11 Layout – journey`, `VIEW-11 Layout – journey on Android` | 5, one per shape, and 1 | 46 to 59, 27 | apps, Android |
| `j09-android-windows` | `ANDROID-1 Devices and identity` | 3 | 50, 12, 58 | Android |
| `j10-old-and-bare-phones` | `ANDROID-1`, `ANDROID-2 Permissions – asking`, `ANDROID-3 Platform behaviour` | 4, one per image | 30 to 49 | Android |
| `j11-backup` | `PRIVACY-3 Local data – backups` | 1 | 13 | apps |

How they were made: four writers wrote them from the approved paths; three reviewers who had not
written them checked every value against its source scenario and found one wrong value and about
18 doubtful steps; the corrections are in. None has run. Each notes file lists what its journey
leaves out and, under `To watch at the first run`, what reading could not settle.

Where a journey differs from its approved path:

- j07: after the device restart and before the app is opened, the journey checks the stored tiles
  and the request counts, as the approved scenario does. The path said that the notification
  returns there. Android may refuse a foreground job that starts from the background, and
  ANDROID-3 lets the download go on without one, so the notification is checked only after the
  app is opened.
- j03: the path's check that the keyboard is gone after a choice is dropped, since no rule asks
  for it.
- j09: the landscape split screen is a scenario of its own, and Android's truncation check at the
  largest text is a sixth scenario for Android.

Rules for their text:

- Every set-up and every expected value comes from an existing scenario of the same rule. A value
  without such a source is listed in the journey's notes and is confirmed by the journey's first
  run on the JVM (task 4.1) before any device runs it.
- The same tour in several shapes is one scenario per shape, since the format has no outline and
  a window before the first launch chooses the device (2.7).
- Where only one platform has a step that the path needs, the journey is split into one scenario
  per platform in the same requirement (j05: Android's dialog for the permission to notify).

The journeys are longer than the 30 to 45 steps planned, 52 steps as the mean. Splitting one is
the first answer where a step runs into its real-time limit (5.5) on the emulator: j02 computes
about eleven whole days, and j05 fetches about 2,200 tiles.

### D4 The emulator-only scenarios go

The 30 Android scenarios that use a step of 4.8's list "Steps that need the emulator" are removed
from the specs. Each one's checks move as the table says. A reviewer compared the 30 scenarios'
97 checks with the journeys line by line; after the corrections two checks are not carried in
full, named below the table, and task 3.2 writes the comparison down.

| Removed scenarios | Carried by |
| --- | --- |
| The three of `REG-5 Downloading – notification on Android`; `A download goes on by itself after the device restarted`; `The button is enabled again when the page is opened again on Android`; ANDROID-3's two on the download's job and its resuming; the restart scenarios of VIEW-9, KEEP-1 (2) and ANDROID-3; KEEP-2's power loss | `j07-android-download`; the refused permission to notify in j10's Android 13 journey |
| ANDROID-1's split screen (2) and free windows | `j09-android-windows` |
| `The app runs on Android 10`, the Android 10 scenarios of ANDROID-2 and ANDROID-3, ANDROID-2's four on Android 12 and 13, the two without Google Play services, ANDROID-3's download where the platform refuses the foreground job | `j10-old-and-bare-phones` |
| The installed app's lowest version, id and name, and permissions | `j10`'s Android 10 journey reads them from the installed app (steps 183, 184 and 263); `apk.mjs` keeps checking the APK and reads step 184's table from that journey |
| PRIVACY-3's two on the backup | `j11-backup` |

Not carried in full:

- `A launch that goes on with an unfinished download asks for no permission`: j10 carries it
  with the permission already refused, not undecided. A stored unfinished region at the first
  launch would not fit the journey's terrain.
- `A download goes on by itself after the device restarted`: the request count is read for
  another elevation tile than the scenario's, because the journey's first view needs that tile.

Six of the 30 are also iPhone scenarios (the restarts of VIEW-9 and KEEP-1, KEEP-2's power loss,
PRIVACY-3's two). They go for both apps. j07 is an Android journey, so on the iPhone no journey restarts the device
or cuts the power; D9 and the open questions take that up.

Three requirements would be left without a scenario: `REG-5 Downloading – notification on
Android`, `ANDROID-3 Platform behaviour` and `PRIVACY-3 Local data – backups`. Their journeys
stand in them, which is why D1 lets a journey stand in an existing requirement.

Alternative considered: models of these steps on the JVM, so that the 30 stay. 4.8 says why not:
where the platform's own behaviour is what a step observes, a model would only test itself. The
product owner chose removal.

### D5 The approved inputs

`spec/SPEC.md`, draft 0.16:

- QA-1 gains: "A scenario named `Journey: …` is a journey: one run of the apps through several
  features in succession, written with the same vocabulary. A journey counts as its requirement's
  scenario."
- QA-3 gains: "On the apps, a journey runs on the device (the emulator, the simulator) and every
  other scenario runs without one; the report holds each test's result from the run that
  `openspec/STEPS.md` names for it."
- DX-4 loses the sentences on the device scenarios and on `main` running everything, and gains:
  "On the apps, a pull request's device jobs run the journeys, the timing tests and the cases;
  the harness's self-test runs on the device for the steps that the journeys use, when the pull
  request changes what it tests. `main` runs after each merge what a pull request of every
  platform runs."
- DX-3 keeps its rows.

`openspec/STEPS.md`, version 1.8:

- 2.3: the journey's name, its tags and where it stands (D1).
- 2.7: the generator's tag `@journey`.
- 4.8: "Steps that need the emulator" stays as the list of steps without a model. "Device steps"
  and "Which run counts" are replaced by D2. "How the emulator runs a scenario" stays.
- 7.2 (conventions for writers): the rules of D3 for a journey's text.
- The changelog's row 1.8.

Both files change existing lines, which the lock (QA-5) reports by design.

### D6 CI

| Job | Before | After |
| --- | --- | --- |
| `android-emulator` (shards) | 10 in a pull request, 13 on `main`, single scenarios | 3 shards of the journeys on the default image, dealt by measured duration (5 by the first estimates) |
| `android-restarts` | 7 scenarios, 11 min | gone: j07 runs in a shard, with one restart and one power loss |
| `android-devices` (other profiles) | 9 scenarios on 4 images | one job for each image, j10's four journeys: four short jobs without a loop over images, whose report parts need no appending |
| `android-timing` | timing, cases, the delivered app's start | unchanged |
| `android-jvm` | 2 shards of 11 to 12 min | 4 shards of about 7 min |
| `android-emulator-selftest` | 5 parts, 609 scenarios | 3 parts, 381 scenarios: those of the steps that the device's runs use (D7) |
| `android-shards-queued`, `android-selftest-queued` | order the 20-runner queue | gone: the device jobs no longer fill it |
| `plan` | `tier`, `android-device-selftest` | `tier` goes |
| `report-android` | two commands by tier | one: the device's report and the JVM's parts, on every run |

`emulator-run.mjs` selects the journeys (`journey: true` in the listing), and a journey with a
device tag goes to the job of its image. The shard count comes from the journeys' weights, with
at most 300 s of journeys a shard, so that a shard ends within about 8 min of its start. A
journey's steps keep their real-time limits (5.5). Where the runner limits a whole scenario's
time, task 5.1 sets that limit from the journey's steps.

Every job's command stays a step of `scripts/verify-local.sh`.

### D7 The harness's self-test on the device

The self-test proves each step's definition against the stub. On the device it keeps the
self-test scenarios of the steps that at least one journey uses, read from the listing, and runs
when a pull request changes the harness, the driver, `openspec/STEPS.md`, the journeys or the
image. The JVM's self-test keeps every step.

### D8 Removing what no journey uses

After three green runs of the journeys on `main`, a second pull request removes the emulator's
definitions of steps that no journey uses. (The tiers, the restarts set and their tests go in the
first pull request already: the new selection replaces them line by line.) The driver, the agent build, the emulator's start script and the
definitions that journeys use stay. It is a pull request of its own because it is hard to take
back: git keeps the code, but code that no run exercises stops working.

### D9 The iPhone

Nothing of the iPhone is touched before pull request 60 is merged. Then, in this change:

- **Jobs.** `ios-journeys` (iPhone 17) and `ios-devices` (the windows 375 × 667 and 820 × 1180) run the
  journeys, each with the gallery's pictures; `ios-timing` runs the timing scenarios, the cases and
  the delivered app's start; `ios27` runs the journeys of the iPhone 17 on iOS 27; `ios-selftest` runs only
  when what it tests changed, as on Android (D7), with 339 of 516 scenarios. The shards of single
  scenarios, `ios-process`, `ios-restarts` and the list `ios27.txt` go.
- **What the model cannot run.** 185 of the 994 `@ios` behaviour scenarios did not run on the model,
  not the 67 that this design first assumed. 38 of them run there now, most of them because the model
  does close the app (step 54). 147 do not: 58 read colours, 64 the
  place or size of elements, 25 the system. The product owner, asked on 24 December 2026 where they
  run, chose "Journeys only, drop them" over a job for them on the simulator. So they lose `@ios`, or
  go where they were for the iPhone alone; `docs/ios-not-checked.md` lists them with what still looks
  at each rule. (The question said 137: ten were counted wrongly.)
- **Five journeys for the iPhone alone** (`journeys/j12-iphone.md`): the iPad turned and halved, German and
  the 12-hour clock, the location questions, a download over a restart and a power loss, and every
  screen at the largest Dynamic Type size (310 %), which the shared journey at 200 % does not reach.
- **A journey that the model cannot run** is left out of the model's part, and the report check takes
  its result from the simulator only (D2).
- **Three repairs of the driver** (task 9.2). `mediaanalysisd` is switched off right after the boot
  (`launchctl disable` in the simulator, which holds over its restart); a socket's error keeps its
  `errno`; and "the app ended" is said only when its process has ended.

## Budgets and how they are checked

- Android pull request, time to the test report: 12 min or less as the median of 3 runs
  (DX-3 asks for 20). Task 7.1 reads it from the runs and writes it into `android/README.md`.
- Device jobs of an Android pull request that changes only the app: 7.
- No journey step fails on its real-time limit in 3 consecutive runs (task 7.1).

## Risks / Trade-offs

- A fault that only a device shows outside the journeys' paths is no longer found by CI. That is
  the decision's price; the records say such faults were rare and mostly of kinds that j02, j09
  and the timing job cover.
- A long journey stops at its first failing step and hides the checks after it. The single
  scenarios without a device still name each rule's failure.
- The journeys' values are not run yet. Task 4.1 runs each journey on the JVM before the device
  does; a value without a source is the first suspect.
- More steps per scenario raise the chance that one rare emulator fault fails a journey. The
  journeys have 1,185 steps where a pull request's 433 device scenarios have 3,433.
- j09 expects dialog buttons to be fully visible in low windows and at the largest text. No rule
  says so in these words; LOOK-5 and VIEW-11 are the basis. If the platform's own picker cannot
  fit, the journey states what the rule does ask.

## Migration Plan

1. This pull request holds the planning documents and the journeys' text only. Its merge approves
   the journeys' paths and the design.
2. After pull request 60 is merged: the implementation, as one pull request for the rules, the
   tools, the specs, Android and CI (tasks 1 to 7), with the iPhone's part (task 9) in the same
   one or right after it.
3. The removal (D8, task 8) after three green runs on `main`.

Rollback before step 3: revert the implementation's pull request; `test-tiers` works again.

## Open Questions

None. The product owner settled the iPhone's scenarios that its model cannot run (D9). The iPhone has one
journey with a restart and a power loss, as recommended, since the model can only imitate them.
