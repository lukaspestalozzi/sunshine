## Decisions

- **Readers in one module** (`scripts/lib/specs.mjs`): every check reads the specs, STEPS.md and
  the cases the same way.
- **Report check lists failed entries without failing** on them: a failed test is already red in
  the test run, and a conflict with the spec (PROJ-2) must leave only the tests red.
- **Case runner in the browser**: a harness page binds each case kind to the app's own modules,
  with the test tiles served from `spec/testdata/`, a fresh context per case and the case's time
  zone.
- **Self-tests** of each check use small fixtures, among them a wrong calculation that fails a
  case, a missing scenario that fails the report check and a changed case value that fails the
  lock (the "done when" of 9.3).
