# Proposal

## Why

Eight approved scenarios disagree with the spec, so no correct app passes them (PROJ-2). They are
the three conflicts P-1 to P-3 of `docs/generation/web-report.md` section 5, the 8 functional
failures of CI on pull request #39. Also, the wording of step 136 in `openspec/STEPS.md` no longer
says what its definition does (report section 7.2). The product owner (Q) decided all four on
2026-12-11 and approved the exact edits below.

- **P-1, LOC-15** ("at most one per second"): two scenarios report two positions at the same
  instant of S and expect the second one to be drawn at once. LOC-15's own scenario allows at most
  one position taken per second.
- **P-2, step 13 with NET-5, HOR-4 and HOR-5**: four scenarios hold every elevation tile, release
  the held requests once and expect `Sun`. The hold still applies to later requests (STEPS 6.2),
  and the horizon needs many more tiles than the 5 that are in progress (NET-5) when step 13 runs.
- **P-3, step 75 with UI-19 and TIME-10**: step 75 is "one drag". Two overlay scenarios need
  700 pt (12:00 to 02:00) and 1400 pt (02:00 to 22:00) on a strip that is 368 pt wide.
- **Step 136**: its foreground is "the colour of most of its other pixels". Since 798eb03 the web
  definition reads the colour that the text is drawn in, because antialiasing makes a pale fringe
  the most common colour of a text's pixels.

## What Changes

- **LOC-15 scenarios**: in my-location, "A fresh position turns a waiting button ready and keeps a
  ready button ready" (LOC-3) and "The dot and its accuracy circle show the latest position"
  (LOC-11) get `AND 1 s passes` right after the second position report. The checks then run after
  LOC-15's cap has passed. LOC-15 and its scenario "The app takes at most one position per second"
  stay as they are.
- **Step-13 scenarios**: `every elevation tile is answered normally again` (step 14) goes before
  `the held requests to `tiles.mapterhorn.com` are answered`, as the SHADE-11 scenario "After a
  drag of the time tape the overlay is that of its final position" already has it. The scenarios
  are test-ids (UI-54) "The badge exposes the state that its text shows", map-screen-layout
  (UI-51) "The headline stays beside the badge while the state changes from computing to sun" and
  "The badge keeps its bounds while the state changes from computing to sun", and
  accessibility-and-language (UI-46) "The strip's progress and the state badge are not announced
  when they change".
- **Step 75** in `openspec/STEPS.md` now means as many drags as needed. Each drag stays within the
  visible strip and ends without a fling, and the last one ends with the time exactly under the
  needle. σ and the platforms stay the same. The web definition follows. The two overlay
  scenarios of P-3 stay as written.
- **Step 136** in `openspec/STEPS.md` describes what its definition does: the foreground is the
  colour that the text and icons are drawn in. The definition does not change.
- `openspec/STEPS.md` becomes version 1.2, with an entry in its changelog (section 9).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `my-location`: the scenarios of "LOC-3 State changes – a fresh position arrives" and "LOC-11
  Position dot". The requirement texts stay the same.
- `test-ids`: the scenarios of "UI-54 Drawn states readable by tests – badge, position dot and
  icons". The requirement text stays the same.
- `map-screen-layout`: the scenarios of "UI-51 State badge". The requirement text stays the same.
- `accessibility-and-language`: the scenarios of "UI-46 Descriptions for screen readers – status
  messages". The requirement text stays the same.

## Impact

- **Spec and roadmap**: implements `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9), as row 9
  of `docs/roadmap.md`. The row is new and the later generations move to rows 10 and 11. It lands
  on `web-generation-2`, in pull request #39.
- **Changed approved scenarios**: the rule "once app code exists, a change adds scenarios at most"
  (`openspec/config.yaml`, 9.3 point 2, TEST-3) does not cover this change. Q decided it under
  PROJ-2 and approves it again by merging (PROJ-2, TEST-3). It changes 6 scenarios in 5
  requirements and no requirement text. The SHADE-11 and SHADE-12 scenarios that use step 75 stay
  as written.
- **Platform folder**: `web/`, only the step definitions and their unit test. The change reads no
  code of another platform (PROJ-7). No app code changes.
- **Trust-critical files (PROJ-3)**: `openspec/STEPS.md`;
  `web/test/bdd/steps/6.08-time-tape.steps.ts`; the new `web/test/bdd/support/tape-drags.ts` and
  `web/test/bdd/unit/tape-drags.test.ts`. All are under paths that
  `docs/trust-critical-files.md` already lists. The scenarios in `openspec/specs/` that change
  are in the product owner's review too (PROJ-3).
- **Dependencies**: none added.
