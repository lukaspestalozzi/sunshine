# Documents

These are the documents of Sunshine for the product owner (PROJ-12). They say how to build, open,
run and test each implementation, how to read its test report and how to run its manual checks.
They also keep the records of each generation. Today there is one implementation, the website.
The Android and iOS apps come with their own generations (spec 9.1).

## For the product owner

| Document | What it holds |
| --- | --- |
| [`implementation-overview.md`](implementation-overview.md) | The parts of each implementation, how data flows through them, where each part is in the repository, and the details that the spec leaves to the agent and that a user could notice (PROJ-14). |
| [`web-guide.md`](web-guide.md) | How to build and open the website and run every test locally, how CI runs the tests, and how to read the test report. |
| [`manual-checks.md`](manual-checks.md) | Every manual check (TEST-8), and how to run the website's checks on the reference devices. |
| [`trust-critical-files.md`](trust-critical-files.md) | The paths of the trust-critical files that the product owner reviews (PROJ-3). |

## Design and plan

| Document | What it holds |
| --- | --- |
| [`web-architecture.md`](web-architecture.md) | The design of the website: its modules, each decision with the alternatives that were rejected, and the findings on the spec (section 11). |
| [`roadmap.md`](roadmap.md) | The changes of the current generation, in order, with their status. |

## Generation records

| Document | What it holds |
| --- | --- |
| [`generation/web-report.md`](generation/web-report.md) | The report of web generation 2 (spec 9.5): the state against each point of 9.6, the findings on the spec, the stability runs, the review, mutation testing, and what the product owner must still do. Start here. |
| [`generation/web-progress.md`](generation/web-progress.md) | The state of web generation 2, kept so that a fresh context can resume the run. |
| [`generation/web-findings.md`](generation/web-findings.md) | The findings of web generation 2 on the spec (PROJ-6): contradictions, everyday gaps, decisions of the agents, and the scenarios that disagree with the spec (PROJ-2). |
| [`generation/web-b9-smoke.md`](generation/web-b9-smoke.md) | The results of the B.9 smoke test of the website's horizons. `npm run test:b9` writes it. |
| [`generation/web-mutation.md`](generation/web-mutation.md) | Mutation testing of the website's calculations: how it ran and the mutants the tests did not catch. |

## Elsewhere in the repository

| File | What it is |
| --- | --- |
| [`../spec/SPEC.md`](../spec/SPEC.md) | The product spec, the single source of truth (PROJ-1). |
| [`../spec/cases/README.md`](../spec/cases/README.md) | The format of the cases (TEST-4). |
| [`../openspec/STEPS.md`](../openspec/STEPS.md) | The step vocabulary of the scenarios (TEST-1). |
| [`../tools/report-format.md`](../tools/report-format.md) | The format of the test report that the report check reads (TEST-7). |
| [`../README.md`](../README.md) | The overview of the repository. |
| [`../CLAUDE.md`](../CLAUDE.md) | The instructions for the agents. |
