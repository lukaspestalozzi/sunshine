# Test tiers

## Why

A pull request costs about 1,000 runner-minutes and up to 3 hours of wall clock (CI run
51250980328), and almost 90% of that is the Android emulator and the iOS simulator repeating
scenarios that the in-process runs (the JVM, the model on Linux) have already passed. Only 39% of
the Android scenarios and 19% of the iOS scenarios hold a step whose result depends on the device.
A pull request that changes one platform also runs the other platforms in full. The analysis is
in the document "Test efficiency: code analysis" of 2026-12-23; the product owner decided on
2026-12-24 (1a, 2b, 3a, 4a, 5a) what this change builds.

Off-roadmap: the roadmap lists the generations; this is work on CI and the harnesses after them.
It gets a row 4b.

## What Changes

- **Rules (the product owner's, approved by the merge).** `spec/SPEC.md` becomes draft 0.15: DX-4
  says what a pull request and `main` run, DX-3 gets a figure for iOS. `openspec/STEPS.md` becomes
  version 1.7: section 4.8 names Android's device steps and says which run counts when. The lock
  (QA-5) fails on both by design.
- **A pull request runs only the platforms it touches** (decision 1a). A change to a shared input
  (the spec, the scenarios, STEPS.md, the shared tools, CI) touches every platform; a change to
  documents alone touches none. `main` runs every platform after each merge. A new job `plan`
  decides from the changed files, with `tools/checks/ci-plan.mjs`.
- **Device scenarios** (decision 2b). A scenario is a device scenario of a platform when it uses a
  device step, or when it is the first scenario of a rule that has no such scenario. In a pull
  request the emulator runs Android's device scenarios (433 of 1,007, about 85 of 173 minutes of
  scenario time), the timing scenarios, the restarts set and the other profiles; the JVM run
  gives the result of every other scenario. On `main` the emulator runs every scenario, as today.
- **The report check knows both runs.** `tools/checks/report-check.mjs --in-process <report>`
  takes a scenario's result from the in-process report only where the scenario is no device
  scenario, no timing scenario and no case scenario. A device scenario that the device did not
  run is missing, whatever the JVM said.
- **The emulator's self-test** (decision 3a) runs in a pull request only when the pull request
  changes what it tests: the harness, the driver, the agent, Android's scripts, its build files,
  STEPS.md, the shared tools or CI. It runs on `main` after each merge. The JVM's self-test stays
  in every run.
- **Documents:** `docs/test-report.md`, `android/README.md`, `CLAUDE.md`, `openspec/config.yaml`,
  `docs/trust-critical-files.md` and `docs/roadmap.md` follow.

## Non-goals

- No scenario, case, tolerance or expected value changes, and none is removed (decision 5a: no
  scenario diet). Every scenario still runs on the device, on `main` after each merge.
- No change to the app's code on any platform.
- iOS. The iPhone app is in pull request 60 and not on `main`. Its tiers (the model's results
  count, the simulator's subset, the simulator's self-test, timing and cases on Linux; decision
  4a) are the follow-up change `ios-test-tiers` once pull request 60 is merged. The spec's wording
  for iOS is part of this change, so that the product owner approves the rules once.
- The repairs that need no rule (the JVM suite's forks, the website's launch, the website's shard
  weights) are the follow-up change `test-speed-repairs`.
- The website keeps its one run in the browser. It has no in-process runner, and its suite takes
  5 to 9 minutes per shard.
- No paid plan, no more concurrent jobs (decision of 2026-12-18).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Rules of section 4.2 and of section 7 have no requirements (QA-1), and no scenario changes
(`skip_specs: true`).

## Impact

- Spec rules: DX-3 and DX-4 change. QA-3 is read as before: every scenario runs as an automated
  test and is in the platform's report; which run gives a scenario's result is DX-4's and
  STEPS.md 4.8's matter. QA-8: the new and changed files below are trust-critical. BUDGET-2 is
  untouched: the timing scenarios keep their serial job on the emulator in every run.
- Trust-critical files (QA-8): `.github/workflows/ci.yml`, `scripts/verify-local.sh`,
  `tools/checks/ci-plan.mjs` (new), `tools/checks/report-check.mjs`, `tools/checks/lib/`,
  `tools/spec/lib/` (the vocabulary and the listing learn the device steps and scenarios),
  `openspec/STEPS.md`, `android/scripts/emulator-run.mjs`, `android/scripts/shards.mjs`,
  `android/scripts/features.mjs`.
- Expected per pull request that changes only Android's app code: about 175 runner-minutes
  instead of 338, and about 20 minutes of wall clock instead of 30. Per pull request that changes
  only the website or only documents: no Android scenario job at all. These are estimates from
  the measured weights; task 5.2 measures them.
- A fault that only the device shows in a scenario that is no device scenario is found on `main`
  after the merge, not in the pull request.
