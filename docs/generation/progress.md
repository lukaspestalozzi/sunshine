# Progress record of the generation from spec 0.12

A new context resumes from this file (GEN-13). The orchestrator updates it with every merge.

- Base: `main` at `39c980c`. Generation branch: `claude/project-thread-peazud`.
- Order: shared inputs (points 1 and 2 of GEN-13), then the website, then Android (GEN-7).
- Helpers work in worktrees under `/home/user/wt/<name>` on local branches `helper/<name>`, by the
  rules of `docs/generation/helper-rules.md`; the orchestrator merges them.
- Phase 1 questions are open with Q; the run proceeds on the recommended answers (see the report).

## Done

- Phase 1: access and tools checked (2026-12-14).

- Wave A merged: OpenSpec 2.4.1 setup (CI job `specs`, `scripts/verify-local.sh`, `CLAUDE.md`,
  session hook) and the spec tooling in `tools/spec/` (lint, rule check, generator, scenario check,
  manual checks, listing; 302 tests).
- Q answered phase 1 on 2026-12-14: all recommended answers (two runs in order, two pull requests
  with Android on `claude/android-generation`, no cap, Fable helpers with Sonnet for mechanical
  work, no attribution, website 0.2.0 and Android 0.1.0, no further probe), and gave the go.

- Wave B merged (2026-12-15): 24 capability files in `openspec/specs/`, 339 requirements, 1355
  scenarios (50 manual checks, listed in `docs/manual-checks.md`); lint, strict validation and rule
  check pass. Five writers were cut off by the usage limit; their drafts were merged as they were.
  Gaps and missing steps so far: `docs/generation/findings.md`.

## In progress

- Wave C: checkers c1 to c10 (worktrees `/home/user/wt/c<n>`, branches `helper/c<n>`), each checks
  the files of another writer; `helper/checks` builds the report check, the lock and the
  trust-critical listing in `tools/checks/`.

## Next

- Harness proof on the website (GEN-13 point 2): case runner, report writer, step definitions
  against a stub; then the website's implementation as OpenSpec changes; then Android on
  `claude/android-generation`.
