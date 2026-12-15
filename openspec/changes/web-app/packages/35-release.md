# Package 35: release

Wave 7, alone, after the closing packages are merged. Read `00-common.md` first; design D2, D6,
D7, D8, D9, D10 and the risks; SPEC DX-1 to DX-6, GEN-3, GEN-9, GEN-10, GEN-15, GEN-16, QA-3,
QA-8; `docs/test-report.md`; `docs/README.md`.

## Goal

The whole local check passes on a fresh clone, the suite is shown stable, CI publishes `main`,
and the documents match the implementation.

## Files you own

- `web/tests/weights.json`, `web/tests/cases/weights.json` (measured)
- shared: `.github/workflows/ci.yml` (the job `web-pages`; the number of shards if the
  measurement asks for more), `scripts/verify-local.sh` if a step is missing,
  `web/README.md`, `docs/implementation-overview.md` (new), `docs/README.md`,
  `docs/trust-critical-files.md`, `docs/roadmap.md`, `CLAUDE.md`

## What to do

1. Run the whole suite three times in the background (`pnpm --dir web test:selftest`,
   `test:scenarios`, `test:timing`, `test:cases`), keeping each run's parts. The results must
   be the same in all three. A scenario whose result changes gets at most two attempts at a
   fix, then it is reported (GEN-15). Write `weights.json` from the measured durations and
   show that 6 shards differ by less than 20 % in their summed weights.
2. `BASE_REF=<the base the task names> ./scripts/verify-local.sh` on a fresh clone: every step
   passes; the only note allowed is that of D9 gap 2.
3. The job `web-pages` (D7), and what the product owner must set once in the repository
   (Pages source "GitHub Actions"), written into `web/README.md`.
4. DX-1: run each documented command on a fresh clone. DX-3: the medians of 3 runs of
   `--quick`, of the fast steps, of one scenario and of a build after a change to one file.
5. `docs/implementation-overview.md`: the stack in ten lines, the module map, the seam in one
   page, and the table of every decision a user could notice (D8 and those the packages
   reported; the orchestrator gives you their deliveries). The other documents: the rows of
   `web/` in `CLAUDE.md` and `docs/README.md`, the trust-critical list complete
   (`node tools/checks/trust.mjs --check`), the roadmap's row.
6. The state against each point of GEN-15, with the evidence (commands and their output), for
   the generation report.

## Rules

DX-1 to DX-6, GEN-3, GEN-9, GEN-10, GEN-15, QA-3, QA-8.

## Checks (beside the common ones)

- Points 1, 2 and 4 above, with their numbers.

## Out of scope

Fixes of failing scenarios beyond the two attempts of point 1: report them.
