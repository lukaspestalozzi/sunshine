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

- Wave C merged (2026-12-15): ten checkers checked every capability (findings in
  `docs/generation/checks/`); the specs hold 340 requirements and 1399 scenarios. The shared checks
  are in `tools/checks/` (report check, report merge, lock, trust list; 231 tests, with the harness
  proofs in `tools/checks/test/harness-proof.test.mjs`); CI has the jobs `specs`, `lock` and
  `review-list`. GEN-13 point 1 is done; of point 2 the shared part is done.

## In progress

- The website, step 1: the architect writes the OpenSpec change `web-app` (design, modules,
  interfaces, work packages) in worktree `/home/user/wt/web-arch`, branch `helper/web-arch`.

## Next

- Website harness (case runner, report parts, runnable scenarios, step definitions against a stub)
  and its proof (GEN-13 point 2); then the website's features in parallel work packages; the fix
  loop until every web scenario and case passes; fresh review; documents; report; pull request.
- Then Android on `claude/android-generation`, stacked on the website's branch.
