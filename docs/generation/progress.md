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

## In progress

- Wave B: writers w1 to w10 (worktrees `/home/user/wt/w<n>`, branches `helper/w<n>`) write the
  requirements and scenarios: w1 PRIN, STATE, LOOK; w2 EARTH, TERR, SKY, LIGHT, CLOCK; w3 VIEW;
  w4 INFO; w5 OVL; w6 POS, FIND; w7 REG, KEEP, PRIVACY; w8 CFG, BUDGET; w9 SRC, NETW;
  w10 ANDROID, APPLE, SITE.

## Next

- Fresh checkers for wave B; report check and lock (`tools/checks/`).
- Harness proof (GEN-13 point 2), then the website, then Android.
