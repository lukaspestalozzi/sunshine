# Package 41: release

Wave 7. Read `00-common.md` first; then design D2, D7.5, D8, D9; SPEC section 7 (GEN-3, GEN-10,
GEN-11, DX-1, QA-6, QA-8); `docs/generation/android-report.md` as the model of the report; the
rules below, in full, with their scenarios.

## Goal

The change is ready for the product owner: documents, the report, the audit of isolation, nothing
throwaway left.

## Files you own

- `ios/README.md`, `CLAUDE.md`, `docs/README.md`, `docs/roadmap.md`,
  `docs/implementation-overview.md` (the iOS parts and decisions I1 …),
  `docs/trust-critical-files.md`, `docs/test-report.md` (iOS's final section)
- `docs/generation/ios-report.md` (new), `docs/generation/progress.md`,
  `docs/generation/findings.md`
- removes `ios/spikes/**` and `.github/workflows/ios-spike.yml`
- `openspec/changes/ios-app/tasks.md` (ticks only)

## What to build

1. `ios/README.md` (DX-1): install, build, run and test on Linux and on a Mac, every command with
   its real duration, how to open CI's build in a simulator, where everything is, the pins.
2. The overview: iOS's parts, the seam, the decisions I1 … with every addition the packages
   reported. The report (GEN-11): what was built, the numbers of the last run per part, every open
   scenario with its reason, the modelled steps (GEN-19), the manual checks (QA-6: all open, no
   iPhone), the spikes' decisions, G1 to G16 with their outcomes, the CI's times against DX-3.
3. The isolation audit of D6.5 point 5: ask the orchestrator for the `--fresh-process` run;
   compare the two reports scenario by scenario with a script of yours under `ios/scripts/`; every
   difference is fixed by its owner or reported.
4. `node tools/checks/trust.mjs --check`, the docs' index, the roadmap.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `./scripts/verify-local.sh` and `BASE_REF=<the base as the remote has it>
  ./scripts/verify-local.sh`.
- `pnpm exec openspec validate --all --strict --no-interactive`.
- A fresh clone: the README's Linux commands, each run as written.

## What only macOS CI shows

The README's Mac commands: checked only as far as CI runs the same commands; say so.

## Out of scope

Archiving the change and merging: the orchestrator and the product owner.
