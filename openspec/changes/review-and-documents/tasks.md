## 1. Review

- [x] 1.1 Fresh-context review of spec and code. Check: the findings are listed in the report.
- [x] 1.2 Fix or record every finding. Check: lint, typecheck, unit tests, the full run.

## 2. Documents

- [ ] 2.1 The documents of PROJ-12 match the code. Check: `generate-manual-checks --check` and a
  read against the source tree.
- [ ] 2.2 The generation report. Check: every heading of 9.5 is there.

## 3. Verification

- [ ] 3.1 Five consecutive full runs. Check: every failure explained.
- [ ] 3.2 `scripts/verify-local.sh` against the base branch. Check: it passes.
