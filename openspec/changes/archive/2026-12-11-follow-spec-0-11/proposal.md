# Proposal

This change was proposed as `fix-conflicting-scenarios` and renamed `follow-spec-0-11` when the
updates of `spec/SPEC.md` draft 0.11 joined it. Both parts are the product owner's (Q's) decisions
after web generation 2, taken on 2026-12-11.

## Why

**Draft 0.11.** Q revised the spec in 0fb9b3f (draft 0.11) from the report of web generation 2.
TIME-8 and DOM-31 are clarified. UI-50 shows the attribution button at once when the card or the
first-run hint has no room. UI-47 is bounded per platform (AND-13, IOS-12, and WEB-19 at 200 %).
OFF-8 and SHADE-6 get their tolerances. NET-2 is marked "(website only)". LOC-15 caps the positions
taken. SRCH-20 saves only the results that SRCH-11 keeps. PERF-10 rises from 70 % to 80 %. PROJ-9
says that the first step of a revision updates the requirements and scenarios of the changed rules.
Until then the rule check fails on NET-2's requirement name, and the requirement texts and the
PERF-10 scenarios state the old rules.

**Conflicting scenarios.** Eight approved scenarios disagree with the spec, so no correct app
passes them (PROJ-2). They are the three conflicts P-1 to P-3 of `docs/generation/web-report.md`
section 5, the 8 functional failures of CI on pull request #39. Also, the wording of step 136 in
`openspec/STEPS.md` no longer says what its definition does (report section 7.2). Q approved the
exact edits below.

- **P-1, LOC-15** ("at most one per second"): two scenarios report two positions at the same
  instant of S and expect the second one to be drawn at once. LOC-15's own scenario allows at most
  one position taken per second, and draft 0.11 now says so in LOC-15's text.
- **P-2, step 13 with NET-5, HOR-4 and HOR-5**: four scenarios hold every elevation tile, release
  the held requests once and expect `Sun`. The hold still applies to later requests (STEPS 6.2),
  and the horizon needs many more tiles than the 5 that are in progress (NET-5) when step 13 runs.
- **P-3, step 75 with UI-19 and TIME-10**: step 75 is "one drag". Two overlay scenarios need
  700 pt (12:00 to 02:00) and 1400 pt (02:00 to 22:00) on a strip that is 368 pt wide.
- **Step 136**: its foreground is "the colour of most of its other pixels". Since 798eb03 the web
  definition reads the colour that the text is drawn in, because antialiasing makes a pale fringe
  the most common colour of a text's pixels.

## What Changes

Draft 0.11:
- **NET-2**: the requirement "NET-2 Website identification" becomes "NET-2 Website identification
  (website only)" (RENAMED). Its text and scenarios stay the same.
- **Requirement texts** of the changed rules follow the new spec text: TIME-8, DOM-31 ("– other
  quantities"), UI-50 ("– button"), UI-47, AND-13, IOS-12 ("– text size"), WEB-19, OFF-8, SHADE-6,
  LOC-15, SRCH-20 and PERF-10. UI-47's bound does not fit its main requirement (500 characters), so
  the main requirement says "up to the level in scope". Its sibling, renamed "UI-47 Text size –
  level in scope and sizes that do not change", says which level that is.
- **PERF-10's scenarios**: the timing scenario "The day after a pan takes at most 80 % of a fresh
  day on flat terrain" (`0.8 times`) and its manual check, at 80 % in title and check.
  `docs/manual-checks.md` is generated again.
- **UI-50**: one new `@web` scenario, "In a window too low for the attribution card the button is
  shown at once", in a 640 × 300 pt window. No existing scenario contradicts the new text.

Conflicting scenarios:
- **LOC-15 scenarios**: in my-location, "A fresh position turns a waiting button ready and keeps a
  ready button ready" (LOC-3) and "The dot and its accuracy circle show the latest position"
  (LOC-11) get `AND 1 s passes` right after the second position report. LOC-15's scenario "The app
  takes at most one position per second" stays as it is.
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
  Position dot"; the text of "LOC-15 Updates only while visible".
- `test-ids`: the scenarios of "UI-54 Drawn states readable by tests – badge, position dot and
  icons".
- `map-screen-layout`: the text and a new scenario of "UI-50 Map attribution – button"; the
  scenarios of "UI-51 State badge".
- `accessibility-and-language`: the scenarios of "UI-46 Descriptions for screen readers – status
  messages"; the texts of "UI-47 Text size" and of its renamed sibling.
- `time-selection`, `domain-sun-and-formats`, `android`, `ios`, `web`, `offline-regions`,
  `sun-and-shade-overlay`, `place-search`: the requirement texts of TIME-8, DOM-31, AND-13,
  IOS-12, WEB-19, OFF-8, SHADE-6 and SRCH-20.
- `performance`: PERF-10's text and its two scenarios at 80 %.
- `network-etiquette`: the name of NET-2's requirement.

## Impact

- **Spec and roadmap**: implements `spec/SPEC.md` draft 0.11 at commit 0fb9b3f (PROJ-9), as row 9
  of `docs/roadmap.md`. The row is new and the later generations move to rows 10 and 11. It lands
  on `web-generation-2`, in pull request #39. The lock check (TEST-5) fails on 0fb9b3f's change of
  `spec/SPEC.md`, as Q expects and accepts. This change does not touch `spec/`.
- **Changed approved requirements and scenarios**: the draft 0.11 part is the first step of a spec
  revision (PROJ-9, TEST-3), which `openspec/config.yaml` allows. The fixes of P-1 to P-3 change
  approved scenarios by Q's decision under PROJ-2, and Q approves them again by merging. The
  SHADE-11 and SHADE-12 scenarios that use step 75 stay as written.
- **Not in this change**: the app's change for UI-50 (the button at once) and the rule check's
  "(website only)" marker in `tools/`, which another agent makes. Until the app change is merged,
  the new UI-50 scenario fails.
- **Platform folder**: `web/`, only the step definitions and their unit test. The change reads no
  code of another platform (PROJ-7). No app code changes.
- **Trust-critical files (PROJ-3)**: `openspec/STEPS.md`;
  `web/test/bdd/steps/6.08-time-tape.steps.ts`; the new `web/test/bdd/support/tape-drags.ts` and
  `web/test/bdd/unit/tape-drags.test.ts`. All are under paths that
  `docs/trust-critical-files.md` already lists. The requirements and scenarios in
  `openspec/specs/` that change are in the product owner's review too (PROJ-3).
- **Dependencies**: none added.
