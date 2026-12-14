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

## Working on Sunshine

| Document | What |
|----------|------|
| [`CLAUDE.md`](../CLAUDE.md) | What an agent without context must know: the rules, the workflow, the checks. |
| [`roadmap.md`](roadmap.md) | The planned work, in order. |
| [`../openspec/config.yaml`](../openspec/config.yaml) | The project context and rules for every OpenSpec artifact. |

## The generation

| Document | What |
|----------|------|
| [`generation/progress.md`](generation/progress.md) | The progress record: done, in progress, next (GEN-13). |
| [`generation/helper-rules.md`](generation/helper-rules.md) | The rules for helper agents. |
| [`generation/openspec-2.4.1-validation.md`](generation/openspec-2.4.1-validation.md) | What strict validation checks in OpenSpec 2.4.1, against `openspec/STEPS.md` 2.8. |

## Still to be written

Each generation writes these as its work needs them (GEN-10): `implementation-overview.md`,
`trust-critical-files.md`, `manual-checks.md`, how to build, install, run and test each
implementation and read its test report, and the generation's report under `generation/`.
