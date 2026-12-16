# Package 11: element checks and accessibility checks

Wave 3. Read `00-common.md` first; design D5.5, D8; `openspec/STEPS.md` 3.4, 3.8, 6.10, 6.15, 10;
SPEC LOOK-5, LOOK-6, SITE-1, SITE-4, CFG-1, CFG-4.

## Goal

Steps 101, 103 to 112, 114 to 118, 120 to 123, 222, 224, 225 (6.10) and 185 to 188, 190, 193
(6.15) are defined (100 and 102 are package 02's).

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

- `web/tests/steps/elements.ts`, `web/tests/steps/a11y.ts`
- `web/tests/harness/text.ts`, `a11y.ts`, `links.ts` (created empty by package 02), and their
  tests
- `web/tests/selftest/elements.feature`, `a11y.feature`, `stage/elements-*.js`

## What to build

The visible text of 3.4 with its tolerances (`{text-tolerance}`), lines and wrapped lines,
enabled, selected, on (from what the platform's accessibility carries: `disabled`,
`aria-checked`, `aria-selected`, `aria-pressed`), focus, the search results' table, addresses
opened outside (D5.5), the dialogs' states by D8's contract (114 to 117), no dialog, the
screen's controls (120), the address bar (121), the robots directive and the site's files (122,
123), the HTML element (224), the debug box's counts (225); accessible names, values, roles of
`{role}` mapped to HTML and ARIA, the actions of D8 decision 10, polite announcements
(`aria-live`), reachability by Tab.

## Rules

QA-6; LOOK-5 and SITE-4 as the contract of the elements.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature elements` and `--feature a11y` pass.

## Out of scope

Layout and pixels (12). The map's states (13).
