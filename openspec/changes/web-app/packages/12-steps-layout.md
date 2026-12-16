# Package 12: layout and drawing checks

Wave 3. Read `00-common.md` first; design D5.5, D8 decision 2, D9 gap 1; `openspec/STEPS.md`
3.5, 3.8, 6.11; SPEC VIEW-10, VIEW-11, LOOK-1 to LOOK-5.

## Goal

Steps 124 to 140, 226 to 230, 232, 233 and 250 are defined.

## What every step package does

- A definition is `defineStep(<number>, impl)` (D6.2) in the file named below, written from the
  step's row in section 6 of `openspec/STEPS.md` and the sections it names; the row is the
  contract. A definition does its action or reads its state once; the runner waits for idle and
  adds the settle second. A definition never sleeps, never retries and never waits for a state.
- A check computes its expected value with the harness's own arithmetic (`tests/harness/geo.ts`,
  `params.ts`), never with the app's code, and compares as 3.8 says.
- You write against the stub page and the self-test (D6.2): for each step at least one scenario
  in which it passes; for each check also one tagged `@fails-at-<n>` in which it fails; stage
  scripts put the stub into the state you need. The real app has no behaviour yet: the web
  scenarios that use your steps are not expected to pass now.
- Where a step is not available in Firefox or WebKit (D5.5), register it with `engines` and say
  so in a comment beside it; such a step fails there, it is never skipped.
- Document beside each definition what the row leaves to the definitions (limits, the form in
  which a state is read).

## Files you own

- `web/tests/steps/layout.ts`
- `web/tests/harness/boxes.ts`, `pixels.ts`, `fonts.ts`, `contrast.ts` (created empty by
  package 02), and their tests
- `web/tests/selftest/layout.feature`, `stage/layout-*.js`

## What to build

Boxes in pt and their relations (124 to 127, 226 to 229), the layout shown (128, by D8
decision 2's observable result, not by a flag of the app), the floating elements and the safe
area (129 to 131), truncation (132), scrolling (133, 134, 250), pixels from a screenshot
decoded on `/__harness/blank` (135, 230), colours and contrast of an element (136, 137), the
typeface and size of a text (138: computed style and `document.fonts`), symbols and icons
(139, 233: the readable states of 10.3), the focus indicator (140), and step 232: the `cmap`
tables of the bundled font files whose `@font-face` rules name the family (a WOFF2 reader with
`node:zlib`'s Brotli), as D9 gap 1 says.

## Rules

QA-6; LOOK-1 to LOOK-5 and VIEW-11 as what the checks measure.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature layout` passes. A unit test reads the `cmap` of the
  bundled Atkinson Hyperlegible Next files and finds `°` and no `′`.

## Out of scope

The app's layout (25) and fonts (18).
