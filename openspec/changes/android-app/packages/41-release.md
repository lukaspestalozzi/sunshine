# Package 41: release

Wave 8, alone. Read `00-common.md` first; design D7, D8, D9, D10, the risks; GEN-9, GEN-10,
GEN-15, GEN-16, QA-7, QA-8, DX-1 to DX-6; `docs/generation/web-report.md` as the model of a
report; `docs/README.md`.

## Goal

The Android app is done as GEN-15 says: every check passes locally and in CI, the suite is
stable, the documents are current, and the installable build is CI's artifact.

## Files you own

- `android/harness/weights.json`, `android/README.md`
- `docs/implementation-overview.md` (Android's parts and its column of the decisions),
  `docs/README.md`, `docs/roadmap.md`, `docs/trust-critical-files.md`, `docs/manual-checks.md`
  as far as Android's manual checks need instructions, `docs/generation/android-report.md`
  (new), `CLAUDE.md` (status and table)
- shared: `.github/workflows/ci.yml` and `scripts/verify-local.sh` for corrections only

## What to build

1. Weights from the measured durations of the last JVM and emulator runs; shards within 10 % of
   each other.
2. The whole local check on a fresh clone, with `BASE_REF` (the lock, the trust-critical
   listing); the JVM suite 3 times with the same results; from the lead, CI's emulator report 3
   times on one commit.
3. DX-3: the measured times of every loop of D10 against their budgets, in the report; an effort
   where one is over.
4. `docs/implementation-overview.md`: Android's modules and seam, and for each of the website's
   decisions how Android follows it, with D8's own. Every decision a package reported goes
   there.
5. `docs/generation/android-report.md` as GEN-16 asks: what was built, the results, every gap
   and reading (D9 and the packages'), the models of the JVM run, what no test shows (a real
   restart), risks left, suggestions.
6. The APK of CI's `android-build` installs and starts on the default profile (a step of
   `android-emulator` shard 1 shows it); its name and size in the report. The 30 manual checks
   of Android are listed for the product owner (QA-7) with what to do for each.
7. `node tools/checks/trust.mjs --check` passes with Android's rows complete.

## Rules

GEN-9, GEN-10, GEN-15, GEN-16, QA-3, QA-7, QA-8, DX-1 to DX-6.

## Checks (beside the common ones)

- `BASE_REF=<base> ./scripts/verify-local.sh` passes on a fresh clone, in the background, with
  the note of D7 for the emulator.
- The three JVM runs' results are equal; give the numbers and minutes.
- `pnpm exec openspec validate --all --strict --no-interactive` passes.

## Out of scope

Fixes of the app beyond what the checks need: report them.
