# What every package follows

You are one implementer of the website of Sunshine, with a fresh context, in your own worktree.
Nobody answers questions: decide, record, go on (GEN-6, GEN-12). Other packages of your wave run
at the same time and do not see your work.

## Read first, in this order

1. `CLAUDE.md` and `docs/generation/helper-rules.md`. They bind you. In short: check that your
   branch is made from the commit your task names; never read an earlier implementation (the
   tags `v1-final`, `v2-final`, the history of `main` before `be69d7b`, `/mnt/project-files/`);
   never read `android/` or `ios/`; never change `spec/`, an existing line of
   `openspec/STEPS.md`, or anything under `openspec/specs/`; never weaken, skip or delete a
   test, a tolerance or an expected value; never call a live server from a test; never push,
   never merge, never touch `main` or another worktree; no attribution line, no
   `Co-Authored-By`, no session link anywhere; stage files by name; conventional commits.
2. Your brief, then the sections of `openspec/changes/web-app/design.md` that it names. D1 to
   D3 and D9 concern everyone.
3. In `spec/SPEC.md`: section 7, and every rule your brief names, in full. In
   `openspec/STEPS.md`: sections 3 to 5 and what your brief names.
4. `docs/generation/findings.md`: the checkers' readings of your rules bind you.
5. The scenarios of your rules: `node tools/spec/list.mjs --platform web --rule <ID>`.

## Files

- You change only the files your brief says you own. Where a file exists as a stub, keep its
  exported names and signatures (D4, D5) and replace the bodies.
- You need a change in a file you do not own: do not make it. If your work cannot be shown
  without it, make the smallest change, and name the file and the reason first in your
  delivery. Never touch `web/package.json`, `web/pnpm-lock.yaml`, `web/src/app/compose.ts`,
  `.github/workflows/ci.yml` or `scripts/verify-local.sh` unless your brief gives them to you.
  A dependency you miss: report it; do not add it.
- An interface of D4 or D5 that does not work: keep it, add what you need as an optional member
  or a new export, and report it. The spec decides what a signature leaves open.
- The seam (D5): time, timers, frames, network, workers, storage and the browser's state come
  from `Platform` only. `pnpm --dir web lint` fails otherwise. A promise that is the app's own
  work goes through `busy.during`.

## Tests

- Code comes with its unit tests, beside the module (`<name>.test.ts`, `node --test`).
- Run the scenarios of your rules, not the whole suite:
  `pnpm --dir web test:scenarios --rule <ID>` or `--name "<scenario>"`. Build first
  (`pnpm --dir web build`). A scenario that fails because of the spec, or because a package of
  a later wave is missing, stays red: say which and why. Never change a scenario, a step
  definition's meaning, a tolerance or an expected value to make one pass. A defect you find in
  a step definition or in the harness: fix it only if your brief owns the file; else report it
  with the scenario and the evidence.
- The browser is preinstalled (`/opt/pw-browsers`, Chromium only). **Never run
  `playwright install` or `pnpm --dir web run setup`.** Firefox and WebKit run in CI only.
- No command you wait on takes longer than 5 min: run longer ones in the background and poll.

## Checks before you deliver

Run these, then again on a fresh clone of your branch in a temporary directory
(`pnpm install --frozen-lockfile` at the root and in `web/` first):

1. `pnpm --dir web lint`
2. `pnpm --dir web typecheck`
3. `pnpm --dir web test:unit`
4. `pnpm --dir web build`
5. `./scripts/verify-local.sh --quick`
6. the checks of your brief.

## Delivery

As `docs/generation/helper-rules.md` says, in at most 400 words: the branch and commit; what
you did; the results of the checks, with the numbers of passed and failed tests; then, each
only if there is something to say:

- files you changed that you do not own, and why;
- additions to an interface of D4 or D5;
- decisions a user could notice (GEN-3), one line each: what, which rule, why;
- gaps or contradictions of the spec or of `openspec/STEPS.md`, with the reading you took;
- scenarios of your rules that still fail, each with its reason and the package it waits for.
