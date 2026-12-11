# Proposal

## Why

Every web scenario runs through step definitions, so the 250 steps of `openspec/STEPS.md` must be
implemented once for the website, against the test ids and the test seam, and by an agent that does
not write the features. Their defects must be found and fixed before they are blamed on the app.

## What Changes

- `web/test/bdd/steps/` and `web/test/bdd/support/`: 217 definitions of the steps of STEPS.md 1.1
  for the website (playwright-bdd), with self-tests (`test:bdd-support`), `web/test/world/` (the
  simulated world of the seam) and `web/test/unit/world/`.
- Four rounds of fixes of the definitions (`web-bdd-fixes`), after features exposed defects.
- Findings: steps whose reading needed a decision (steps 27, 51, 239 and others).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 4 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
- Platform folder: `web/`; it reads no code of another platform (PROJ-7).
- Trust-critical files added: `web/test/bdd/**`, `web/test/world/**`, `web/test/support/**` and the
  seam contract `web/src/e2e/test-api.ts` (PROJ-3).
- Recorded after the work, at the end of the run. Merge commits: 1dd9c58 (definitions), a671f92,
  efb4884, d376e0f, 34f4b27 (the four rounds of fixes).
