# Package 04: app skeleton

Wave 2, beside 02 and 03. Read `00-common.md` first; design D3, D4 (all of it), D5.1, D5.3, D8;
`openspec/STEPS.md` section 10; SPEC VIEW-1, VIEW-10, CFG-1, STATE-3, STATE-4, LOOK-6.

## Goal

Every module of D3 exists with the exact signatures of D4, the app is composed and mounts, and
every element of the web has its test id. Nothing behaves yet. From here on, the packages of a
wave own disjoint files and the type check holds them together.

## Files you own

- `web/src/app/context.ts`, `web/src/app/compose.ts`, `web/src/main.ts`, `web/src/worker.ts`
- every file of D3's table under `web/src/core/` (but `types.ts`, `terrarium.ts`, `webp.ts`),
  `web/src/data/`, `web/src/engine/`, `web/src/state/`, `web/src/ui/`, as a typed stub
- real, with tests: `web/src/data/settings-format.ts`, `web/src/data/places-format.ts`
- `web/src/ui/testids.test.ts`

## What to build

1. The stubs: types and signatures copied from D4 character for character; a function's body
   throws `new Error('not implemented: <name>')`; a service's factory `create<Name>(ctx)`
   returns an inert object whose signals hold the defaults (the selected time is the clock's
   now, the overlay is off, the location button idle, no fix, no entries, and so on) and whose
   methods do nothing.
2. `composeApp` (D4.5): builds the services in the order of `AppContext`, provides the hook's
   sources (`installHook(...).provide`, package 01) from them, and starts nothing by itself.
   `main.ts`: `createPlatform()`, `composeApp`, then for `seed.mode === 'works'` nothing more,
   else render `App`.
3. `settings-format.ts` and `places-format.ts` (D4.6), complete: keys, defaults, parsing in
   which each value falls back on its own (STATE-4), the labels of CFG-1 in both directions
   (`entriesFromLabels` takes the rows of steps 33 and 35 as `openspec/STEPS.md` describes
   them), `PLACE_DB`, `answerKey`, `fold`. Unit tests for every setting and for invalid values.
4. The components of D4.11: each file renders its elements with their test ids of 10.2 and the
   fixed texts that the spec gives them, with the HTML elements of D8's contract, without
   layout beyond a readable stack. The only behaviour: a control that opens a page or a dialog,
   or goes back, calls `ctx.router` (`open`, `openDialog`, `back`); the stub router does
   nothing until package 18 writes it. `App` renders the page that `ctx.router.page` names.
   The stub of `engine/point.ts` takes its `altitude` from `createAltitudeSignal(ctx)`, and
   the stub of `engine/works.ts` passes each work on to `works-periods.ts` and
   `works-overlay.ts` (D4.8, D4.9), so that the packages of waves 4 and 5 fill their own files.
5. `testids.test.ts`: every web test id of the vocabulary
   (`node tools/spec/vocabulary.mjs --json`, `on` all or web) appears in the sources of
   `web/src/ui/`, and no id that only the apps have.

## Rules

LOOK-6 (test ids); STATE-4 and CFG-1 as far as the format goes. No scenario passes yet.

## Checks (beside the common ones)

- `pnpm --dir web typecheck` passes with every signature of D4 in place; list in your delivery
  every place where D4 could not be copied as written, and what you wrote instead.
- `pnpm --dir web build` passes; the page opens in `pnpm --dir web preview` without an error in
  the console (say how you checked).

## Out of scope

Any behaviour; the look (18); `core/types.ts`, `platform/`, `testhook/` (01); tests in
`web/tests/` (02, 03).
