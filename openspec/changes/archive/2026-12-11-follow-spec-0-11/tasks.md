# Tasks

The commands run from the repository root unless they start with `cd web`. The browser runs use
the e2e build (`cd web && npm run build:e2e`), `PLAYWRIGHT_BROWSERS_PATH` set to the pinned
browsers, and `--workers=2` (the timing scenarios `--workers=1`, as their project says).

## 1. Step vocabulary: STEPS.md 1.2

- [x] 1.1 Step 75 (6.8): the meaning becomes as many drags as needed, each within the visible
  strip and ending without a fling, the last one ending with that time of the selected day exactly
  under the needle; σ and `all` stay. Verify: `grep -n '^| 75 |' openspec/STEPS.md` shows the new
  meaning with `σ` and `all`.
- [x] 1.2 Step 136 (6.11): the foreground becomes the colour that the text and icons are drawn in,
  described as `foregroundOf` (`web/test/bdd/support/colour.ts`) and `colours`
  (`web/test/bdd/steps/6.11-layout.steps.ts`) read it, with their numbers; the background and
  ±8 per channel stay. Verify: `grep -n '^| 136 |' openspec/STEPS.md` shows the new wording, and
  `git diff --stat ca9518a -- web/test/bdd/support/colour.ts web/test/bdd/steps/6.11-layout.steps.ts`
  prints nothing (the definition is unchanged).
- [x] 1.3 Version 1.2: a row in the changelog (section 9) that names the new meanings of steps 75
  and 136 and this change, and `CLAUDE.md` names version 1.2. Verify: `grep -n '^| 1\.2 |'
  openspec/STEPS.md` shows the row with `follow-spec-0-11`; `node --test tools/test/steps.test.mjs`
  passes (the tools read STEPS.md).

## 2. The web definition of step 75

- [x] 2.1 `planTapeDrags` in `web/test/bdd/support/tape-drags.ts`: for a distance D on a strip
  w pt wide, ⌈|D| / (w − 4)⌉ equal drags that sum to D, none for 0. Verify: task 2.2 passes.
- [x] 2.2 Unit and property test `web/test/bdd/unit/tape-drags.test.ts`: on a 368 pt strip, 700 pt
  is 2 drags of 350 pt and −1400 pt is 4 drags of −350 pt; a distance that fits is one drag; 0 is
  none; for any distance and width the drags sum to D, fit the strip, keep D's sign and are as
  few as possible. Verify: `cd web && npm run test:bdd-support` passes. It is the step
  `test:bdd-support` of CI job `web` and of `./scripts/verify-local.sh`, so CI runs the new test.
- [x] 2.3 The definition of step 75 in `web/test/bdd/steps/6.08-time-tape.steps.ts`: drag by the
  plan's first part, wait for idle, read where the time is drawn again and plan the rest, until the
  last part is done; fail after more drags than the first plan plus 2; σ once at the end. Verify:
  `cd web && npm run format:check && npm run lint && npm run typecheck` pass.
- [x] 2.4 Run every `@web` scenario that uses step 75 (`grep -rn 'drags the time tape until'
  openspec/specs`). Verify: all pass, among them SHADE-11 "After a drag of the time tape the
  overlay is that of its final position" and SHADE-12 "A night step is ready while daytime steps
  wait for terrain".
- [x] 2.5 Run every `@web` scenario that uses step 136, and LOC-15 "The app takes at most one
  position per second". Verify: all pass. Step 136's definition did not change, and LOC-15's
  scenario did not change.

## 3. Scenarios of the conflicts: the spec deltas

- [x] 3.1 MODIFIED requirements, each copied whole with only the decided edits: my-location
  "LOC-3 State changes – a fresh position arrives" and "LOC-11 Position dot" (`AND 1 s passes`
  after the second report); test-ids "UI-54 Drawn states readable by tests – badge, position dot
  and icons", map-screen-layout "UI-51 State badge" (two scenarios) and accessibility-and-language
  "UI-46 Descriptions for screen readers – status messages" (step 14 before step 13). Verify:
  `npx openspec validate follow-spec-0-11 --strict --no-interactive` reports the change valid.

## 4. Requirements of draft 0.11 (0fb9b3f)

- [x] 4.1 NET-2: RENAMED "NET-2 Website identification" to "NET-2 Website identification (website
  only)"; text and scenarios unchanged. Verify: the change validates strictly, and after the
  archive `node tools/rule-check.mjs` no longer names NET-2.
- [x] 4.2 The changed sentence in the requirement of each changed rule, in the spec's words, each
  block copied whole: TIME-8, "DOM-31 Units – other quantities", "UI-50 Map attribution –
  button", AND-13, "IOS-12 Screen and text – text size", WEB-19, OFF-8, SHADE-6, LOC-15, SRCH-20.
  Verify: the change validates strictly (every text at most 500 characters), and
  `git diff 0fb9b3f~1 0fb9b3f -- spec/SPEC.md` holds no changed rule left out.
- [x] 4.3 UI-47: "UI-47 Text size" follows the setting "up to the level in scope"; its sibling is
  RENAMED "UI-47 Text size – level in scope and sizes that do not change" and names the level and
  the best effort beyond it; no scenario moves. Verify: the change validates strictly.
- [x] 4.4 PERF-10 at 80 %: its text, the timing scenario (title, `0.8 times`) and the manual check
  (title, THEN), by RENAMED, REMOVED and ADDED (design 9). The web definition of step 197 takes
  the factor from the step text. Verify: the change validates strictly; `grep -n 'then(197'
  -A3 web/test/bdd/steps/6.16-timing.steps.ts` shows `(n as number) * mb`.
- [x] 4.5 UI-50: no existing scenario contradicts the new text (design 10); the new `@web`
  scenario "In a window too low for the attribution card the button is shown at once" in "UI-50
  Map attribution – button". Verify: the change validates strictly, and every step of the new
  scenario is a step of `openspec/STEPS.md` (the scenario check after the archive).
- [x] 4.6 The scenarios of OFF-8, UI-47 with WEB-19, SRCH-20, SHADE-6, TIME-8, DOM-31 and LOC-15
  still hold under the new text (design 11). Verify: `grep -rhn 'the text size is [0-9]* %'
  openspec/specs` shows no `@web` scenario above 200 %, and the OFF-8 scenarios' widths and heights
  are above 5 km.

## 5. Documents

- [x] 5.1 `docs/roadmap.md`: row 9, done and archived; the Android and iOS generations become rows
  10 and 11. Verify: `grep -n '^| 9 \|^| 10 \|^| 11 ' docs/roadmap.md` shows the three rows, row 9
  as `follow-spec-0-11`.
- [x] 5.2 `docs/web-architecture.md`: D32 says that step 136 reads the drawn colour since 798eb03
  (STEPS.md 1.2), and section 5 names STEPS.md 1.2. Verify: `grep -n 'STEPS.md 1.2'
  docs/web-architecture.md` shows both.
- [x] 5.3 `docs/trust-critical-files.md` needs no change: `openspec/STEPS.md` and
  `web/test/bdd/**` are listed. Verify: `node tools/pr-summary.mjs origin/main` lists the changed
  trust-critical files, the new ones under `web/test/bdd/` among them.
- [x] 5.4 `docs/web-architecture.md`: PERF-10's limit is 80 % (draft 0.11) where the document
  states it, and C3 records the decision. Verify: `grep -n 'PERF-10' docs/web-architecture.md`
  shows no limit of 70 % left as the current one.

## Workflow follow-up

- Archive with `npx openspec archive follow-spec-0-11 --yes`. Verify: `git diff --stat 0fb9b3f --
  openspec/specs` names only the specs of this change, and `git diff` shows only the edits above.
  Done (371df23): 14 specs, 50 lines added and 36 removed; PERF-10's block moved to the end of
  `performance/spec.md` (design 9).
- `node tools/write-manual-checks.mjs --write`. Verify: `docs/manual-checks.md` names PERF-10's
  manual check at 80 %, and `node tools/manual-checks-check.mjs` passes. Done: one line changed;
  the check passes.
- On a fresh clone of the branch: `./scripts/verify-local.sh --no-browser`. Verify: every step
  passes, the scenario check, the rule check, the manual-checks check and the generator among
  them, except the lock (TEST-5), which fails on 0fb9b3f's change of `spec/SPEC.md` as the product
  owner expects. Done on 371df23: 16 of 17 steps pass; the lock fails only on `spec/SPEC.md`. The
  rule check passes with 701 requirements and 1937 scenarios (web 1545).
- On the e2e build: the 8 scenarios of P-1 to P-3, the scenarios of step 75 and of step 136, LOC-15's
  cap scenario, and the scenarios tagged `@UI-50`, `@ABOUT-1` and `@MAP-14`; the `@PERF-10` timing
  scenario in the timing project. Verify: all pass, except the new UI-50 scenario until the app
  change for UI-50 is merged. Done on 371df23 (98 functional scenarios, 2 workers): the 8 of P-1 to
  P-3 pass; step 75 9 of 9; step 136 42 of 42 and step 137 6 of 6; LOC-15's cap 1 of 1; `@UI-50`
  11 of 12 (the new scenario fails: `#attribution-button is not shown`, as expected before the app
  change); `@ABOUT-1` 15 of 15; `@MAP-14` 7 of 7. `@PERF-10` (timing, 1 worker) 1 of 1.
- After web-generation-2 took in the app's UI-50 change (1b16916) and the rule check's "(website
  only)" mark (c056d95), merged at 3ae455f: the same checks again. Fresh clone: 16 of 17 steps
  pass. The lock fails there only because that clone's `origin/main` is the local `main` at
  4b3df51; against GitHub's `main` at f46d443 (draft 0.11) it passes. The 98 functional scenarios
  all pass, the new UI-50 scenario among them (`@UI-50` 12 of 12). `@PERF-10` 1 of 1.
