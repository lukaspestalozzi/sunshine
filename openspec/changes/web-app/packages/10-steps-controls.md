# Package 10: steps of taps, typing, keys and controls

Wave 3. Read `00-common.md` first; design D5.5, D8 (the contract under its table);
`openspec/STEPS.md` 3.2, 3.4, 6.9; SPEC SITE-4, INFO-4, CFG-1, VIEW-2.

## Goal

Steps 80 to 82, 84 to 99 and 221 are defined (79 is package 02's).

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

- `web/tests/steps/controls.ts`
- `web/tests/harness/controls.ts`, `notes.ts` (created empty by package 02), and their tests
- `web/tests/selftest/controls.feature`, `stage/controls-*.js`

## What to build

Drags of an element (80), back as the browser's back (81), a tap outside the dialog (82),
typing and replacing text (84, 85), keys (86), accessibility actions as the key commands that
the element's description names (87, D8 decision 10), switches (88), sliders moved to a value
text, with and without letting go (89 to 91), the date and clock dialogs by the contract of D8
(92, 93), the composed steps 94 to 97 as their rows define them from simpler steps, scrolling
(98, 99), noting a text or bounds (221).

## Rules

QA-6; SITE-4 as the contract of the elements.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature controls` passes; stage scripts build the dialogs and
  controls of D8's contract in the stub.

## Out of scope

The app's controls (18, 22, 23, 24).
