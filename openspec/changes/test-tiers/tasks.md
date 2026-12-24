# Tasks

## 1. The rules

- [x] 1.1 `spec/SPEC.md`: draft 0.15 in the first line, DX-3's rows and DX-4 as design D4 words them. Verify: `node tools/spec/lint.mjs` and `node tools/spec/rule-check.mjs` exit 0, and `git diff origin/main -- spec/SPEC.md` shows only the first line, the DX-3 table and DX-4.
- [x] 1.2 `openspec/STEPS.md` version 1.7: the bullets "Device steps" and "Which run counts" of 4.8 as design D3 words them, the header's version, and a changelog row. Verify: `node tools/spec/vocabulary.mjs` exits 0 and prints version 1.7.
- [x] 1.3 `openspec/config.yaml` (the quality bar's sentence on DX-4), `CLAUDE.md` (Checks) and `docs/roadmap.md` (row 4b) say the same. Verify: `pnpm exec openspec validate --all --strict --no-interactive` exits 0.

## 2. Device steps and device scenarios in the spec tools

- [x] 2.1 `tools/spec/lib/steps-doc.mjs` reads the device steps of 4.8 (numbers, ranges, "every step of 6.11" and "of 6.15", and "the steps that need the emulator") and gives each step `deviceOn`; a number that is no step, or a bullet that cannot be read, fails the load. `vocabulary.mjs --json` prints it. Tests first, one at a time, in `tools/spec/test/`. Verify: `node --test tools/spec/test/` passes, and the vocabulary's device steps for Android are the 8 groups of design D1.
- [x] 2.2 `listing()` gives each scenario `device` (design D2: a device step, or the first scenario of a rule without one; timing scenarios never), and `list.mjs` prints it. Tests with fixtures for both parts of the definition. Verify: `node --test tools/spec/test/` passes, and `node tools/spec/list.mjs --platform android` holds 433 scenarios with `device` naming `android`.
- [x] 2.3 `tools/spec/README.md` describes `deviceOn` and `device`. Verify: the README's command table names both fields.

## 3. The report check with two runs

- [x] 3.1 `report-check.mjs --in-process <report>` as design D7 says, with the finding `runs-differ` and the summary's counts per report. Tests first, one per rule of D7: a device scenario only in the in-process report is missing; a timing or case scenario only there is missing; another scenario only there is complete; two results differ; an extra entry in either report. Verify: `node --test tools/checks/test/` passes.
- [x] 3.2 Without `--in-process`, the summary lists the failed scenarios that are no device scenarios under their own heading; the exit code does not change. Verify: its test passes, and the existing tests of the report check pass unchanged.
- [x] 3.3 `docs/test-report.md` sections 5 and 6 and `tools/checks/README.md` describe the option, the finding and Android's two runs. Verify: `node tools/checks/trust.mjs --check` exits 0 after `docs/trust-critical-files.md` names any new file.

## 4. The plan of a run

- [x] 4.1 `tools/checks/ci-plan.mjs` with the table of design D5 and the outputs `web`, `android`, `ios`, `tier` and `android-device-selftest`. Tests first: one path per row of the table, an unknown path, a pull request with documents only, a push to `main`, a push to another branch, and for the self-test a change in `android/applib/src/main/` (no) and in `android/harness/` (yes). Verify: `node --test tools/checks/test/` passes.
- [x] 4.2 The job `plan` in `ci.yml`; every full job needs it and adds its platform's output to its condition; the jobs `report-web`, `report-android`, `android-jvm-report` and `web-pages` keep running when the jobs they need were skipped only as the plan says. The same step in `scripts/verify-local.sh`. The file's header comment says how a new full job joins. Verify: `./scripts/verify-local.sh --quick` passes, and the pull request's run shows `plan` with `web=true android=true ios=true tier=pull-request`.
- [x] 4.3 `docs/trust-critical-files.md` and `tools/checks/README.md` name `ci-plan.mjs`. Verify: `node tools/checks/trust.mjs --check` exits 0.

## 5. Android in a pull request

- [x] 5.1 `features.mjs` copies `device` into `android/build/scenarios.json`; `emulator-run.mjs --tier` selects as design D6 says, and `--plan` sizes the shards from `shardS`. Tests first in `android/scripts/`: the selection of both tiers, the count for the weights of today, a device scenario that no job holds. Verify: `node --test android/scripts/` passes, and `node android/scripts/emulator-run.mjs --plan --tier pull-request` prints 10 shards and 433 scenarios less those of the other jobs (417).
- [x] 5.2 `ci.yml`: `android-emulator-plan` and the shards pass the tier; the self-test's parts, the restarts job's self-test part and `android-emulator-selftest-complete` run when `android-device-selftest` is `true`; `report-android` checks a pull request with `--in-process` over the JVM's parts and `main` as today. Verify in the pull request's run: the emulator's shards hold only device scenarios, "Android test report (QA-3)" passes and its summary names both runs, and the wall clock from the run's start to that job's end is read and written into `android/README.md`.
- [x] 5.3 The tier of a pull request that changes only the app cannot be shown in this pull request: `plan` compares the whole pull request with `main`, and this one changes shared inputs, so each of its runs holds every platform and the emulator's self-test. `tools/checks/test/ci-plan.test.mjs` holds the plan of such a change (`android/applib/src/main/…`: Android alone, no self-test); its wall clock is read in the first pull request after the merge that changes only `android/` (workflow follow-up below). Verify here: the tests pass, and this pull request's run shows `plan` with every platform and the tier `pull-request`.
- [x] 5.4 `android/README.md` (the emulator's options and what CI runs when), `docs/test-report.md` point 5 and `docs/implementation-overview.md`, where it says which run counts. Verify: `grep -rn "emulator run in CI is the run that counts" docs android` finds no sentence that is no longer true.

## 6. The whole change

- [x] 6.1 The local checks of the touched parts, and CI for the rest (GEN-9: CI on the draft pull request is the gate; this machine has no emulator, and the whole local check takes about an hour). Verify: `./scripts/verify-local.sh --quick` passes; `node --test tools/spec/test/ tools/checks/test/ android/scripts/` pass; `node tools/checks/ci-plan.mjs --event pull_request --ref HEAD --base origin/main`, the new step of `BASE_REF` runs, prints the plan; every job of the pull request's run 51497329010 passes apart from the lock, which fails on `spec/SPEC.md` and `openspec/STEPS.md` by design (QA-5).
- [x] 6.2 CI passes on the pull request's last commit, apart from the lock; the pull request's description lists what the product owner approves by merging: design D1, D3 and D4. Verify: the run's jobs, read with `gh api`.

## Workflow follow-up

- After the merge: read `main`'s run (every platform, every scenario on the emulator, the self-test) and archive this change.
- The first pull request after the merge that changes only `android/`: read in its run that no web scenario job and no emulator self-test ran, and the minutes to the Android report (DX-3: 20 or less); write them into `android/README.md`.
- `test-speed-repairs`: the JVM suite's forks, the website's launch, the website's shard weights.
- `ios-test-tiers`: after pull request 60 is merged; STEPS.md gets iOS's device steps.
