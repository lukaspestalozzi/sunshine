# Rules for helper agents of a generation

Every helper of a generation reads this file first. It restates what `spec/SPEC.md` (GEN-5, GEN-7,
GEN-13, QA-1 to QA-8) asks of a helper; where the two differ, the spec applies.

## Where you work

- You work only in the worktree and on the branch your task names. First check that the branch's
  parent is the commit your task names (`git log --oneline -1 <commit>`, `git merge-base --is-ancestor
  <commit> HEAD`); stop and report if not.
- Never push, never touch `main`, never switch another worktree's branch.
- Commit only your own work, once its checks pass. Stage files by name (never `git add .` or `-A`).
  Conventional commits (`type(scope): description`). No attribution line, no `Co-Authored-By`, no
  link to a session, in commits or anywhere else.
- Before you deliver, clone your branch into a fresh temporary directory and run your checks there.

## What you never do

- Never read an earlier implementation of Sunshine: the tags `v1-final` and `v2-final`, the history
  of `main` before commit `be69d7b`, or anything under `/mnt/project-files/`. Do not look for them.
  `spec/notes.md` is the one allowed record of earlier runs; it binds nothing.
- Never read another platform's code (`web/`, `android/`, `ios/` other than your own). `docs/`,
  `openspec/`, `spec/`, `tools/` and `scripts/` are shared.
- Never change `spec/SPEC.md`, `spec/testdata/`, `spec/cases/`, or an existing line of
  `openspec/STEPS.md`.
- Never weaken, skip or delete a test, a tolerance or an expected value. If a test looks wrong, keep
  it red and report the conflict with the rule, the expected and the computed value (QA-2).
- Never call a live server from a test (QA-6).
- Do not start helper agents of your own unless your task says so.

## Gaps

Where the spec is silent, unclear or contradicts itself, take the reading that best fits the rest of
the spec, go on, and list the gap with your reading in your delivery (GEN-6). A decision a user
could notice goes into `docs/implementation-overview.md` (GEN-3) once that file exists; until then,
into your delivery.

## Tools on this machine

- Node 22, pnpm 10, JDK 21, Gradle 8.14.3, Playwright with Chromium at `/opt/pw-browsers` (never run
  `playwright install`). The Android SDK is at `/opt/android-sdk` (platform 36, build-tools 36.0.0).
- The network reaches package registries and GitHub only as far as a build needs; tests need none.
- Keep every command you wait on under 5 minutes; run longer ones in the background and poll.

## Your delivery

Your last message is read by the orchestrator, not by a person. Keep it under 400 words: the branch
and its last commit; what you made (paths); the checks you ran with their results, as observed; what
you could not verify; gaps and conflicts with their readings; missing steps (STEPS.md 7.5) if any.
