# Proposal

## Why

Spec 9.3 and 9.6 end a generation with stability runs, a review by an agent that wrote none of the
code, the documents of PROJ-12 and a report for the product owner, who reviews the spec, the
cases, the scenarios and the trust-critical files and not the rest of the code (PROJ-3).

## What Changes

- The documents of PROJ-12 for the website: the index `docs/README.md`, `docs/web-guide.md`,
  `docs/implementation-overview.md`, `docs/trust-critical-files.md`, `docs/manual-checks.md`.
- A review of the website against the spec by a fresh agent, and a findings check of the C, G and D
  classification.
- Mutation testing (Stryker) of `web/src/core`, run in the background, and its survivors.
- The generation report, `docs/generation/web-report.md` (9.5), and the pull request.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 8 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
  **In progress when the changes were recorded**: the documents are merged, the review is not done.
- Platform folder: `web/` (mutation configuration only); it reads no code of another platform
  (PROJ-7).
- Trust-critical files: `docs/trust-critical-files.md` updated.
- Recorded after the work, at the end of the run, not archived. Merge commits so far: 2d4122b (the
  documents for the product owner); the CI artifact of the B.9 results is in a54f94c.
