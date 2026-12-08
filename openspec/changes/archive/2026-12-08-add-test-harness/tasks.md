## 1. Checks

- [x] 1.1 Feature generator, rule check, manual checks list. Check: `node scripts/test-checks.mjs`.
- [x] 1.2 Lock and review scope. Check: the lock's self-tests (9 scenarios).
- [x] 1.3 Report check. Check: a scenario missing from a report fails it (self-test).

## 2. Website case runner

- [x] 2.1 Comparison and times with unit tests. Check: `npx vitest run tests/cases`.
- [x] 2.2 Runner and report writer. Check: a deliberately wrong calculation fails a case.
