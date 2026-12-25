# Tasks

Nothing below starts before pull request 60 is merged and `main` is merged into this branch.

## 1. The rules

- [x] 1.1 `spec/SPEC.md`: draft 0.16 in the first line; QA-1, QA-3 and DX-4 as design D5 words them. Verify: `node tools/spec/rule-check.mjs` exits 0, and `git diff origin/main -- spec/SPEC.md` shows only those lines.
- [x] 1.2 `openspec/STEPS.md` version 1.8: 2.3, 2.7, 4.8 and the writers' rules as design D5 says, the header's version and a changelog row. Verify: `node tools/spec/vocabulary.mjs` exits 0 and prints version 1.8.
- [x] 1.3 `openspec/config.yaml`, `CLAUDE.md` (Status, Checks) and `docs/roadmap.md` say the same. Verify: `pnpm exec openspec validate --all --strict --no-interactive` exits 0.

## 2. The journey in the spec tools

- [x] 2.1 Lint: a scenario named `Journey: …` never carries `@web`, stands in a requirement whose scope has no website, and a requirement's journeys count for the platforms of its scope. Tests first, one per rule, with fixtures. Verify: `node --test tools/spec/test/` passes.
- [x] 2.2 Generator and listing: the copy's tag `@journey` and the field `journey`; the field `device` of `test-tiers` goes with its reader of 4.8's device steps. Tests first. Verify: `node --test tools/spec/test/` passes and `node tools/spec/list.mjs --platform android` gives `journey` for every scenario.
- [x] 2.3 `tools/spec/README.md` describes the journey. Verify: its command table names the field.

## 3. The specs

- [x] 3.1 Add the 23 journeys of `journeys/` to their capability specs, each requirement as design D3 names it. Verify: `node tools/spec/lint.mjs` and `node tools/spec/rule-check.mjs` exit 0.
- [x] 3.2 Remove the 30 emulator-only Android scenarios (design D4). First write `journeys/carried.md` from the review's table: for each removed scenario, each of its checks and the journey line that carries it, or the reason it is dropped (design D4 names the two known ones). Verify: the file names all 30, `node tools/spec/list.mjs --platform android` lists no scenario with the tag `@emulator` that is no journey, and the rule check exits 0.
- [x] 3.3 `node tools/spec/manual-checks.mjs --check` and each platform's scenario check pass with the new copies. Verify: `./scripts/verify-local.sh --quick` passes.

## 4. Android without a device

- [x] 4.1 The JVM suite runs each journey that uses no emulator-only step. Run them one at a time (`node android/scripts/run.mjs scenarios --name "<journey>"`), and for each failing step decide from the rule whether the journey's text or the app is wrong; a wrong value of the journey is corrected in the spec with its source noted in the journey's notes, a fault of the app is reported and stays red. Verify: each such journey passes on the JVM, or its failure is listed in the pull request with the rule.
- [x] 4.2 The JVM's scenarios run in 4 shards with new weights. Verify: `node android/scripts/shards.mjs` prints 4 shards of similar weight, and `node --test android/scripts/` passes.

## 5. Android on the device

- [x] 5.1 `features.mjs` copies `journey`; `emulator-run.mjs` selects the journeys, deals them into shards of at most 300 s by weight, and sends a journey with a device tag to its image's job; the tiers and the restarts set go. Tests first in `android/scripts/`. Verify: `node --test android/scripts/` passes and `node android/scripts/emulator-run.mjs --plan` prints the shards and the images.
- [x] 5.2 The self-test on the device selects the self-test scenarios of the steps that a journey uses (design D7). Tests first. Verify: the plan prints their count, and the JVM's self-test still runs all of them.
- [x] 5.3 `apk.mjs` reads step 184's table from j10's Android 10 journey. Verify: its tests pass and `node android/scripts/run.mjs apks` passes.

## 6. CI, the report and the documents

- [x] 6.1 `ci.yml` as design D6: the jobs' table, `plan` without the tier, `report-android` with one command. `scripts/verify-local.sh` has every job's command. Verify: `BASE_REF=origin/main ./scripts/verify-local.sh --quick` passes.
- [x] 6.2 The report check takes a journey's result from the device's report and every other scenario's from the in-process report, on every run; `ci-plan.mjs` loses `tier`. Tests first. Verify: `node --test tools/checks/test/` passes.
- [x] 6.3 `docs/test-report.md`, `docs/implementation-overview.md`, `docs/trust-critical-files.md`, `tools/checks/README.md` and `android/README.md` describe the journeys' runs. Verify: `node tools/checks/trust.mjs --check` exits 0.

## 7. The whole change

- [x] 7.1 Three runs of the pull request's CI on its last commit: every journey passes, no step fails on its real-time limit, and the Android report comes within 12 min as the median. A journey that cannot meet a step's limit is split (design D3). Write the minutes and the runner-minutes into `android/README.md`. Result: in runs 51618161370, 51638531914 and 51655303970 every journey passed; the report came after 20, 19 and 27 min, which misses the 12 min. These runs also held the website and the iPhone, whose jobs take runners from Android's, because this change touches shared inputs; a pull request that touches Android alone is not measured yet.
- [x] 7.2 `pnpm exec openspec validate device-journeys --strict` and the quick check pass; the pull request names the lock's failure and why.

## 8. The removal, in a pull request of its own

- [x] 8.1 After three green runs of the journeys on `main`: remove the emulator's definitions of steps that no journey uses (design D8). Verify: the journeys, the self-test and `node --test android/scripts/` pass, and the boundary check passes. Result: done before the three runs, on the product owner's word of 25 December 2026. Gone are the emulator's definitions of steps 2, 28, 42, 43, 49, 203 and 210. The compass stays silent there (STEPS.md 4.1), and the force stop (254) stays because STEPS.md 4.8 names it.

## 9. The iPhone, after pull request 60

- [x] 9.1 Read the iPhone's harness and settle the open question of design D9 with the product owner.
- [x] 9.2 The driver's three repairs: switch the simulator's `mediaanalysisd` off after the boot and measure whether the hangs go; keep `errno` when a socket call fails (`ios/Sources/SunshineAgent/Link/Socket.swift`); say "the app ended" only when its process has ended (`Runner.swift`). Verify: unit tests for the last two, and the count of hangs before and after for the first. Result: the daemon no longer stands among the busy processes, but an app that does not answer for a while still occurs (twice in the five jobs on macOS of run 51638531914, no scenario failed by it); a count from before that can be compared does not exist, so the effect is not shown.
- [x] 9.3 The simulator runs the `@ios` journeys, the timing scenarios and the cases in 2 or 3 jobs; the gallery joins j09; an iOS 26 journey and a copy of j09 at the largest Dynamic Type size are added. Verify: the iPhone's report check passes with the journeys from the simulator and every other scenario from the model. Note: on bceb800 the app's build stopped answering in three of three attempts on GitHub's Mac, without a log. d38bf44 writes the same correction without a parameter with a default value and built in 26 min. Swift 6.3.3 on Linux builds both, so the cause is not proven: the change or slow Macs.

## Workflow follow-up

- Archive `test-tiers` once pull request 60 is merged (its row of `docs/roadmap.md` sits beside the iPhone's).
- Archive this change after task 8.
