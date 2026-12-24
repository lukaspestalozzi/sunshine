# Device journeys

## Why

The product owner decided on 2026-12-24 that only a few journeys run on a device, and that every
other scenario counts from the run without a device. A journey is one long scenario that uses
several features in succession with as few launches as it can.

The device suite costs more than it finds. On the emulator a scenario takes about 12 s, about 5 s
of it for the app's launch, and 1.2 s on the JVM (run 51497329010). After `test-tiers` a pull
request still runs 433 Android scenarios on the emulator in 13 device jobs, `main` runs 1,007
after every merge and holds all 20 runners for about 30 min (run 51537507648), and a full iPhone
run takes nearly 3 h on 13 macOS jobs. In the generations' records the device runs produced about
110 groups of failures caused by the harness, CI or the platform, against 9 to 18 faults of the
app. Those faults are mostly layout on unusual windows and text sizes, and speed or memory on the
device; none is recorded in the permission dialogs, the end and restart of the process, rotation,
the keyboard or the compass (`journeys/README.md` lists them with their sources).

## What Changes

- **Journeys.** 23 scenarios named `Journey: …` are added to the capability specs, each under the
  rule it mainly proves, for the apps only (`journeys/`, design D1 and D3). They cover a first
  look, a long session with the overlay, the search, the location, a region's download, the
  app's interruptions, a download across a device restart, a bad connection, every screen in five
  shapes, at Android's largest text and in its split and free windows, four old or bare Android images, and the
  device's backup.
- **Which run counts.** The run without a device gives the result of every scenario that is no
  journey: the JVM on Android, the model on Linux for the iPhone. The device runs the journeys,
  the timing scenarios and the cases, in a pull request and on `main` alike (design D2).
- **The 30 Android scenarios that run only on the emulator are removed.** The journeys and the
  APK's checks carry their checks, apart from two that design D4 names. Six of them are also
  iPhone scenarios and go for both apps.
- **The approved inputs say so.** `spec/SPEC.md` draft 0.16 (QA-1, QA-3, DX-3, DX-4) and
  `openspec/STEPS.md` version 1.8 (2.3, 2.7, 4.8). The product owner approves both by merging;
  the lock (QA-5) fails on this pull request by design.
- **CI.** The emulator's shards of single scenarios, the two tiers, the restarts job and the job
  of the other profiles go. Android keeps about 7 device jobs: the journeys in shards by measured
  duration, the old images, and the timing scenarios with the cases. The JVM's scenarios run in
  4 shards instead of 2 so that they do not hold the report back (design D6).
- **The harness's self-test on the device** shrinks to the steps that a journey uses (design D7).
- **Later, in a pull request of its own:** the device definitions of steps that no journey uses
  are removed, once the journeys have run green three times (design D8).
- **The iPhone** follows in this change after pull request 60 is merged: the same journeys on the
  simulator, and the 67 scenarios that its model cannot run today (design D9).

## Non-goals

- No change to the website's runs: the browser already runs every scenario in a pull request.
- No scenario leaves the run without a device, apart from the 30 that never ran there.
- No repair of the JVM suite's forks, the website's launch or the fast jobs' double run: the
  product owner chose to stop those on 2026-12-24.
- No test on a real phone. The manual checks stay as they are (QA-7).
- No file of `ios/`, of the iOS section of `ci.yml` or of row 5 of `docs/roadmap.md` is touched
  before pull request 60 is merged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

No requirement changes its meaning. These capability specs gain journeys or lose
emulator-only scenarios, edited directly by the tasks as the earlier test changes did:
`screens-and-navigation`, `map-screen`, `sun-and-shade-overlay`, `place-search`, `my-location`,
`offline-regions`, `common-states`, `platform-android`, `privacy` and `storage`; `platform-ios`
after pull request 60.

## Impact

- Approved inputs: `spec/SPEC.md`, `openspec/STEPS.md`, `openspec/specs/` (10 files).
- Spec tooling (`tools/spec/`): the journey as a kind of scenario in the lint, the generator, the
  listing and the rule check. Shared checks (`tools/checks/`): the report check's two reports
  become the rule for every run; `ci-plan.mjs` loses the tier.
- Android: `android/scripts/emulator-run.mjs`, `features.mjs`, `shards.mjs`,
  `emulator-images.json`, `apk.mjs`, the harness's self-test selection, the JVM suite (it runs the
  journeys that need no emulator, for local use), `android/README.md`.
- CI: `.github/workflows/ci.yml` and `scripts/verify-local.sh`.
- Documents: `docs/test-report.md`, `docs/implementation-overview.md`,
  `docs/trust-critical-files.md`, `docs/roadmap.md`, `CLAUDE.md`, `openspec/config.yaml`.
- Expected, to be measured in task 7: an Android pull request reports after 11 to 12 min instead
  of about 16 and uses about 90 runner-minutes instead of about 183; `main` after a merge runs
  what a pull request runs.
