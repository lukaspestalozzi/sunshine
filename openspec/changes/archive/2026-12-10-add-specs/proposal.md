# Proposal

## Why

The spec (spec/SPEC.md) states rules; the three platforms need testable requirements and scenarios
for every rule and one step vocabulary, written before any app code (spec 9.3, TEST-1 to TEST-3) so
that tests exist that no implementer wrote. Without them the website could only be judged by its
own author.

## What Changes

- Add `openspec/STEPS.md`, the one step vocabulary (version 1.0, then 1.1 with 250 steps), and the
  scenario format with its platform tags.
- Add requirements and scenarios for every rule of sections 1–8 and Appendix A in 31 capabilities
  under `openspec/specs/`: 701 requirements, 1936 scenarios (1889 automated, 47 manual checks,
  239 case scenarios) at the end (b01fd42).
- 13 writers (one per section) wrote them from the spec alone; 7 checkers who had not written them
  fixed about 200 defects; a completion agent added the steps the writers missed (STEPS.md 1.1).
- Findings of the writers and checkers are logged in `docs/generation/web-findings.md` (PROJ-6).

## Capabilities

### New Capabilities
None are left to merge. The 31 capabilities (about, map, time-selection, terrain-horizon,
sun-and-shade-overlay, and so on) were written straight into `openspec/specs/` by the writers and
checked there before any code, so this change has no spec deltas: `skip_specs: true`.

### Modified Capabilities
None.

## Impact

- Implements row 1 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
- Platform folder: none (`openspec/` only); no code of any platform was read (PROJ-7).
- Trust-critical files added: `openspec/STEPS.md` (PROJ-3).
- Recorded after the work, at the end of the run, as the OpenSpec change that spec 9.3 point 4
  asks for. The work is in the merge commits 7330545 (steps), 5b9d253, 90d5dcd, 96e85dd, f7e0f99,
  6015359, 111ba35, dcd4ae1, 7773c29, a4b1461, 6ec21bb, 7538344, e1494f7, 54d8a15 (writers),
  7296dc7, 1e0d78b, ec170da, b0ddd8c, f9bd9a2, 214dd47, 440c986, a3d4ffb (checkers), 693a746
  (steps completion), f3d0051 and b01fd42 (final check).
