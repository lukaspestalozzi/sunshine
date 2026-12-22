# Documents

The one index of the documents of Sunshine (GEN-10). A document that is added is linked here in
the same commit.

## The product and its tests

| Document | What |
|----------|------|
| [`spec/SPEC.md`](../spec/SPEC.md) | The specification, the single source of truth (GEN-1). |
| [`spec/cases/README.md`](../spec/cases/README.md) | The format of the approved cases (QA-4). |
| [`spec/testdata/SETS.md`](../spec/testdata/SETS.md) | The tile sets of the test data. |
| [`spec/notes.md`](../spec/notes.md) | Notes from earlier runs; they bind nothing. |
| [`openspec/STEPS.md`](../openspec/STEPS.md) | The step vocabulary and the scenario format (QA-1). |
| [`implementation-overview.md`](implementation-overview.md) | The parts of each implementation and where they are, the stack, module map and seam of the website, the Android app and the iOS app, and the decisions a user could notice: the website's with a column for each app, then each app's own (GEN-3). |
| [`manual-checks.md`](manual-checks.md) | The manual checks that the product owner runs on a device (QA-7). Generated from the specs. How to run the website's: [`../web/README.md`](../web/README.md), "The manual checks"; Android's: [`../android/README.md`](../android/README.md), "The manual checks (QA-7)"; iOS's: [`../ios/README.md`](../ios/README.md), "The manual checks (QA-7)". |
| [`test-report.md`](test-report.md) | The test report: how to read it, its format, the merge of partial reports, the report check, and what each platform does to produce and check its report (QA-3). |
| [`trust-critical-files.md`](trust-critical-files.md) | The files that the product owner reviews, and how the list is kept (QA-8). |

## Working on Sunshine

| Document | What |
|----------|------|
| [`CLAUDE.md`](../CLAUDE.md) | What an agent without context must know: the rules, the workflow, the checks. |
| [`roadmap.md`](roadmap.md) | The planned work, in order. |
| [`../openspec/config.yaml`](../openspec/config.yaml) | The project context and rules for every OpenSpec artifact. |
| [`../tools/spec/README.md`](../tools/spec/README.md) | The spec tooling: lint, rule check, generator of the runnable scenarios, scenario check, list of manual checks, listing. |
| [`../tools/checks/README.md`](../tools/checks/README.md) | The shared checks: report check and merge, the lock (QA-5), the check and the listing of the trust-critical files. |
| [`../web/README.md`](../web/README.md) | The website: how to install, build, run and test it (DX-1), its targeted runs locally and on CI (DX-2), its published site on GitHub Pages (DX-6), how to run its manual checks (QA-7: build, devices, debug timings, timing records), its scenario harness, its seam, its boundary check and its fake platform for unit tests. |
| [`../web/tests/cases/README.md`](../web/tests/cases/README.md) | The website's case runner (QA-4): its command, what fails a case, how a case kind is written. |
| [`../android/README.md`](../android/README.md) | The Android app: how to install, build, run and test it (DX-1), its commands (`android/scripts/run.mjs`), the emulator's run, the APK of CI (DX-6), what CI runs and its targeted runs (DX-2), how to run its manual checks and the checks CI cannot make (QA-7), and what is where. |
| [`../ios/README.md`](../ios/README.md) | The iPhone app: how to install, build, run and test it on Linux and on a Mac (DX-1), its commands (`ios/scripts/run.mjs`), how to open the simulator build of CI (DX-6), what CI runs and its targeted runs (DX-2), what the simulator cannot show (GEN-19), how to run its manual checks (QA-7), its pins, what is where, and how to write code and unit tests against its seam. |

## The generation

| Document | What |
|----------|------|
| [`generation/progress.md`](generation/progress.md) | The progress record: done, in progress, next (GEN-13). |
| [`generation/ios-preparation.md`](generation/ios-preparation.md) | The preparation of the iPhone app's generation: where it runs, what was checked by trying, the plan and the product owner's answers. |
| [`generation/helper-rules.md`](generation/helper-rules.md) | The rules for helper agents. |
| [`generation/findings.md`](generation/findings.md) | The gaps, readings and missing steps that the helpers delivered; the checkers' findings are in [`generation/checks/`](generation/checks/). |
| [`generation/openspec-2.4.1-validation.md`](generation/openspec-2.4.1-validation.md) | What strict validation checks in OpenSpec 2.4.1, against `openspec/STEPS.md` 2.8. |
| [`generation/android-failures-wave-5.md`](generation/android-failures-wave-5.md) | Android's failed scenarios after wave 5, on the JVM and on the emulator, by closing package, and the emulator self-test's problems. |
| [`generation/android-emulator-rounds.md`](generation/android-emulator-rounds.md) | The harness's self-test on the emulator, round by round: its problems grouped by cause, the fix and the result expected in the next round. |
| [`generation/web-report.md`](generation/web-report.md) | The website's generation report (GEN-16): the state against GEN-15, time and usage, the phase 1 answers, the gaps and contradictions for the product owner, stability, and what the product owner must still do. |
| [`generation/android-report.md`](generation/android-report.md) | The Android app's generation report (GEN-16): the state against GEN-15 as CI showed it, time and usage, the phase 1 answers, the conflict W and the gaps, the models of the JVM run, the checks CI cannot make, stability and the timing tests, DX-3, and what the product owner must still do. |
| [`generation/ios-report.md`](generation/ios-report.md) | The iPhone app's generation report (GEN-16): the state against GEN-15, time, the phase 1 answers, the spikes, the gaps G1 to G16 and the readings, what was not run and what the simulator models, the early review, and what the product owner must still do. What waits for the simulator's last run is marked `TODO(final run)`. |
| [`generation/ios-spikes.md`](generation/ios-spikes.md) | The six measurements on GitHub's macOS runners that decide the iPhone app's simulator harness: rules, decisions with the run's id, how to repeat them. |
| [`generation/ios-simulator-rounds.md`](generation/ios-simulator-rounds.md) | The iPhone app's build and the harness's self-test on GitHub's macOS runners, round by round: run, commit, counts, causes and fixes, and what the next round should look at first. |

## Still to be written

The results of the iPhone app's last run on the simulator: every place that waits for them reads
`TODO(final run)`, in `generation/ios-report.md` and `ios/README.md`.

Each platform's generation adds its paths to `trust-critical-files.md` and, where its report differs
in more than its paths, its part to `test-report.md`.
