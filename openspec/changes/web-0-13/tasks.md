# Tasks: the website for spec draft 0.13

Spec commit `6ed9514`. Each task ends with its verification.

## 1. The attribution card and the legend

- [x] 1.1 The card's state (`attribution-card.ts`): expanded at launch, 5 s or a map gesture collapses it until the button is first tapped; the button toggles what is on the screen (VIEW-13). Verify: `node --test web/src/ui/chrome/attribution.test.ts`.
- [x] 1.2 The button always shown, named `Map information`; the card that it opened stands in the first-run hint's place and is kept by the layout (VIEW-11, VIEW-12, VIEW-13, LOOK-5). Verify: `pnpm --dir web test:scenarios --rule VIEW-13`, `--rule VIEW-12`, `--rule VIEW-11`, `--rule LOOK-5`.
- [x] 1.3 The legend in the attribution card; the status card only with a notice (OVL-5, VIEW-10). Verify: `--rule OVL-5`, `--rule OVL-1`, `--rule VIEW-10`, `--rule LOOK-1`, `--rule LOOK-3`, `--rule STATE-1`.

## 2. The sun line

- [x] 2.1 Two ninths of the shorter side (INFO-10). Verify: `node --test web/src/ui/map/sun-line.test.ts`; `--rule INFO-10`.

## 3. Recent entries

- [x] 3.1 The recent entries' format and store, kept in `sunshine.recent`, cleared by `Clear saved places` (FIND-8, CFG-2). Verify: `node --test web/src/data/recent-format.test.ts web/src/state/search.test.ts`.
- [x] 3.2 Recording at the page's close, the list under `Recent` while the field is empty, choosing a recent place or text (FIND-1, FIND-2, FIND-7, FIND-8). Verify: `--rule FIND-8`, `--rule FIND-1`, `--rule FIND-2`, `--rule FIND-7`, `--rule CFG-2`.
- [x] 3.3 Step 264 and the stub's kinds; the self-test of step 264. Verify: `pnpm --dir web test:selftest --feature elements`; `node tools/spec/scenario-check.mjs --platform web --dir web/tests/.features`.

## 4. Checks and documents

- [x] 4.1 `docs/implementation-overview.md`: the decisions of this change (GEN-3). Verify: read.
- [x] 4.2 `pnpm --dir web lint`, `typecheck`, `test:unit`, `build`; `pnpm exec openspec validate --all --strict --no-interactive`. Verify: each passes.
