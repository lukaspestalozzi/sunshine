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
| [`manual-checks.md`](manual-checks.md) | The manual checks that the product owner runs on a device (QA-7). Generated from the specs. |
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
| [`../web/README.md`](../web/README.md) | The website: how to install, build, run and test it (DX-1), its seam, its boundary check and its fake platform for unit tests. |

## The generation

| Document | What |
|----------|------|
| [`generation/progress.md`](generation/progress.md) | The progress record: done, in progress, next (GEN-13). |
| [`generation/helper-rules.md`](generation/helper-rules.md) | The rules for helper agents. |
| [`generation/openspec-2.4.1-validation.md`](generation/openspec-2.4.1-validation.md) | What strict validation checks in OpenSpec 2.4.1, against `openspec/STEPS.md` 2.8. |

## Still to be written

Each generation writes these as its work needs them (GEN-10): `implementation-overview.md`, how
to build, install, run and test the Android and the iOS app (the website's is `web/README.md`),
and the generation's report under `generation/`. Each platform's generation adds its paths to
`trust-critical-files.md` and, where its report differs in more than its paths, its part to
`test-report.md`.
