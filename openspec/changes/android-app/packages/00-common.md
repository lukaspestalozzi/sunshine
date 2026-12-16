# What every package follows

You are one implementer of the Android app of Sunshine, with a fresh context, in your own
worktree. Nobody answers questions: decide, record, go on (GEN-6, GEN-12). Other packages of
your wave run at the same time and do not see your work.

## Read first, in this order

1. `CLAUDE.md` and `docs/generation/helper-rules.md`. They bind you. In short: check that your
   branch is made from the commit your task names; never read an earlier implementation (the
   tags `v1-final`, `v2-final`, the history of `main` before `be69d7b`, `/mnt/project-files/`);
   **never read `web/` or `ios/`** (GEN-7: not the website's code, tests or scripts; its
   documents under `docs/` and `openspec/changes/web-app/` may be read); never change `spec/`,
   an existing line of `openspec/STEPS.md`, or anything under `openspec/specs/`; never weaken,
   skip or delete a test, a tolerance or an expected value; never call a live server from a
   test; never push, never merge, never touch `main` or another worktree; no attribution
   line, no `Co-Authored-By`, no session link anywhere; stage files by name; conventional
   commits.
2. Your brief, then the sections of `openspec/changes/android-app/design.md` that it names.
   D1 to D3, D5.1, D5.6 and D9 concern everyone.
3. In `spec/SPEC.md`: section 7, and every rule your brief names, in full. In
   `openspec/STEPS.md`: sections 3 to 5 (4.6 and 4.8 are Android's) and what your brief names.
4. `docs/implementation-overview.md`: the decisions a user could notice. Those of the website
   bind the app where Android does not differ (GEN-3); design D8 holds Android's own.
   `docs/generation/findings.md`: the checkers' readings of your rules bind you.
5. The scenarios of your rules: `node tools/spec/list.mjs --platform android --rule <ID>`.

## Files

- You change only the files your brief says you own. Where a file exists as a stub, keep its
  names and signatures (D4, D5) and replace the bodies.
- You need a change in a file you do not own: do not make it. If your work cannot be shown
  without it, make the smallest change, and name the file and the reason first in your
  delivery. Never touch `android/gradle/libs.versions.toml`, a `gradle.lockfile`, a
  `build.gradle.kts`, `android/settings.gradle.kts`, `AppGraph.kt`, `Platform.kt`,
  `harness/device/Device.kt`, `.github/workflows/ci.yml` or `scripts/verify-local.sh` unless
  your brief gives them to you. A dependency you miss: report it; do not add it.
- An interface of D4, D5 or D6.2 that does not work: keep it, add what you need as a new
  member with a default, and report it. The spec decides what a signature leaves open.
- The seam (D5): time, timers, threads, network, storage, location, background work and the
  device's state come from `Platform` only, and nothing of the app lives outside `AppGraph`
  (D3). `node android/scripts/run.mjs style` fails otherwise. Work of the app that is not on
  the main thread goes through `Tasks`, so that "idle" can be decided.
- Every element with a test id of STEPS 10.2 keeps its id through `TestIds`; every readable
  state of 10.3 is a semantics property of `SunshineSemantics`.

## Tests

- Code comes with its unit tests: in `core` as plain JUnit tests, in the app under
  `applib/src/test/` (Robolectric where Android is needed), in the harness under
  `harness/src/test/`.
- Run the scenarios of your rules, not the whole suite:
  `node android/scripts/run.mjs scenarios --rule <ID>` or `--name "<scenario>"`. A scenario
  that fails because of the spec, or because a package of a later wave is missing, stays red:
  say which and why. Never change a scenario, a step definition's meaning, a tolerance or an
  expected value to make one pass. A defect you find in a step definition or in the harness:
  fix it only if your brief owns the file; else report it with the scenario and the evidence.
- This machine has no emulator (no KVM). **Never try to install or start one**, and never
  run `sdkmanager` beyond what `run.mjs setup` does. What only the emulator shows
  (`@emulator` scenarios, the profiles, the real dialogs and notifications) runs in CI, which
  the lead starts at the gates; say in your delivery what of your work is unverified for that
  reason. Code for the emulator must still compile: `run.mjs build` builds the test APK.
- Gradle: only through `node android/scripts/run.mjs …`; one Gradle build at a time in a
  worktree; `--offline` is added by the script when the cache is complete. The first build in
  a new worktree takes about 1 min. No command you wait on takes longer than 5 min: run
  longer ones in the background, write their output to a file, and poll.
- A Maven Central answer `429`: do not retry in a loop; the mirror in
  `settings.gradle.kts` serves the file (D1). Report it if a build still fails.

## Checks before you deliver

Run these, then again on a fresh clone of your branch in a temporary directory
(`pnpm install --frozen-lockfile` at the root first):

1. `node android/scripts/run.mjs style`
2. `node android/scripts/run.mjs unit`
3. `node android/scripts/run.mjs build`
4. `./scripts/verify-local.sh --quick`
5. the checks of your brief.

## Delivery

As `docs/generation/helper-rules.md` says, in at most 400 words: the branch and commit; what
you did; the results of the checks, with the numbers of passed and failed tests; then, each
only if there is something to say:

- files you changed that you do not own, and why;
- additions to an interface of D4, D5 or D6.2;
- decisions a user could notice (GEN-3), one line each: what, which rule, why;
- gaps or contradictions of the spec or of `openspec/STEPS.md`, with the reading you took; a
  step you had to add (STEPS 7.5);
- models you wrote for the JVM run (STEPS 4.8), one line each;
- what is unverified because it needs the emulator;
- scenarios of your rules that still fail, each with its reason and the package it waits for.
