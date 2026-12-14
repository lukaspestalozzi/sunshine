# Progress record of the generation from spec 0.12

A new context resumes from this file (GEN-13). The orchestrator updates it with every merge.

- Base: `main` at `39c980c`. Generation branch: `claude/project-thread-peazud`.
- Order: shared inputs (points 1 and 2 of GEN-13), then the website, then Android (GEN-7).
- Helpers work in worktrees under `/home/user/wt/<name>` on local branches `helper/<name>`, by the
  rules of `docs/generation/helper-rules.md`; the orchestrator merges them.
- Phase 1 questions are open with Q; the run proceeds on the recommended answers (see the report).

## Done

- Phase 1: access and tools checked (2026-12-14).

## In progress

- Wave A: OpenSpec setup; spec tooling (scenario lint, generator, rule and scenario check); report
  check and lock.

## Next

- Wave B: requirements and scenarios of every rule, by 10 writers, then fresh checkers.
- Harness proof (GEN-13 point 2), then the website, then Android.
