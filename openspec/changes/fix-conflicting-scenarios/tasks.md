# Tasks

The commands run from the repository root unless they start with `cd web`. The browser runs use
the e2e build (`cd web && npm run build:e2e`), `PLAYWRIGHT_BROWSERS_PATH` set to the pinned
browsers, and `--workers=2`.

## 1. Step vocabulary: STEPS.md 1.2

- [ ] 1.1 Step 75 (6.8): the meaning becomes as many drags as needed, each within the visible
  strip and ending without a fling, the last one ending with that time of the selected day exactly
  under the needle; σ and `all` stay. Verify: `grep -n '^| 75 |' openspec/STEPS.md` shows the new
  meaning with `σ` and `all`.
- [ ] 1.2 Step 136 (6.11): the foreground becomes the colour that the text and icons are drawn in,
  described as `foregroundOf` (`web/test/bdd/support/colour.ts`) and `colours`
  (`web/test/bdd/steps/6.11-layout.steps.ts`) read it, with their numbers; the background and
  ±8 per channel stay. Verify: `grep -n '^| 136 |' openspec/STEPS.md` shows the new wording, and
  `git diff --stat ca9518a -- web/test/bdd/support/colour.ts web/test/bdd/steps/6.11-layout.steps.ts`
  prints nothing (the definition is unchanged).
- [ ] 1.3 Version 1.2: a row in the changelog (section 9) that names the new meanings of steps 75
  and 136, and `CLAUDE.md` names version 1.2. Verify: `grep -n '^| 1.2 |' openspec/STEPS.md`
  shows the row; `node --test tools/test/steps.test.mjs` passes (the tools read STEPS.md).

## 2. The web definition of step 75

- [ ] 2.1 `planTapeDrags` in `web/test/bdd/support/tape-drags.ts`: for a distance D on a strip
  w pt wide, ⌈|D| / (w − 4)⌉ equal drags that sum to D, none for 0. Verify: task 2.2 passes.
- [ ] 2.2 Unit and property test `web/test/bdd/unit/tape-drags.test.ts`: on a 368 pt strip, 700 pt
  is 2 drags of 350 pt and −1400 pt is 4 drags of −350 pt; a distance that fits is one drag; 0 is
  none; for any distance and width the drags sum to D, fit the strip, keep D's sign and are as
  few as possible. Verify: `cd web && npm run test:bdd-support` passes. It is the step
  `test:bdd-support` of CI job `web` and of `./scripts/verify-local.sh`, so CI runs the new test.
- [ ] 2.3 The definition of step 75 in `web/test/bdd/steps/6.08-time-tape.steps.ts`: drag by the
  plan's first part, wait for idle, read where the time is drawn again and plan the rest, until the
  last part is done; fail after more drags than the first plan plus 2; σ once at the end. Verify:
  `cd web && npm run format:check && npm run lint && npm run typecheck` pass.
- [ ] 2.4 Run every `@web` scenario that uses step 75 (`grep -rn 'drags the time tape until'
  openspec/specs`). Verify: all pass, among them SHADE-11 "After a drag of the time tape the
  overlay is that of its final position" and SHADE-12 "A night step is ready while daytime steps
  wait for terrain".
- [ ] 2.5 Run every `@web` scenario that uses step 136, and LOC-15 "The app takes at most one
  position per second". Verify: all pass. Step 136's definition did not change, and LOC-15's
  scenario did not change.

## 3. Scenarios: the spec deltas

- [ ] 3.1 MODIFIED requirements, each copied whole with only the decided edits: my-location
  "LOC-3 State changes – a fresh position arrives" and "LOC-11 Position dot" (`AND 1 s passes`
  after the second report); test-ids "UI-54 Drawn states readable by tests – badge, position dot
  and icons", map-screen-layout "UI-51 State badge" (two scenarios) and accessibility-and-language
  "UI-46 Descriptions for screen readers – status messages" (step 14 before step 13). Verify:
  `npx openspec validate fix-conflicting-scenarios --strict --no-interactive` reports the change
  valid.

## 4. Documents

- [ ] 4.1 `docs/roadmap.md`: row 9 `fix-conflicting-scenarios`, done and archived; the Android and
  iOS generations become rows 10 and 11. Verify: `grep -n '^| 9 \|^| 10 \|^| 11 ' docs/roadmap.md`
  shows the three rows.
- [ ] 4.2 `docs/web-architecture.md`: D32 says that step 136 reads the drawn colour since 798eb03
  (STEPS.md 1.2), and section 5 names STEPS.md 1.2. Verify: `grep -n 'STEPS.md 1.2'
  docs/web-architecture.md` shows both.
- [ ] 4.3 `docs/trust-critical-files.md` needs no change: `openspec/STEPS.md` and
  `web/test/bdd/**` are listed. Verify: `node tools/pr-summary.mjs origin/main` lists the changed
  trust-critical files, the new ones under `web/test/bdd/` among them.

## Workflow follow-up

- Archive with `npx openspec archive fix-conflicting-scenarios --yes`. Verify: `git diff --stat
  ca9518a -- openspec/specs` shows the 4 specs with 9 lines added and 3 removed, and `git diff`
  shows only the 6 edited scenarios.
- On a fresh clone of the branch: `./scripts/verify-local.sh --no-browser`. Verify: all 17 steps
  pass, the scenario check, the rule check, the manual-checks check and the generator among them.
- On the e2e build: the 8 scenarios of P-1 to P-3. Verify: all 8 pass.
