# Package 13: checks of the map, overlay, sun line, strip and position; timing

Wave 3. Read `00-common.md` first; design D4.11, D5.3, D6.3; `openspec/STEPS.md` 3.3, 3.5, 3.8,
6.12, 6.16, 10.3; SPEC VIEW-6 to VIEW-8, INFO-5 to INFO-10, OVL-3, OVL-5, POS-1, POS-4,
BUDGET-2, BUDGET-4, BUDGET-5.

## Goal

Steps 141 to 162, 235 to 242, 247 and 261 (6.12) and 194 to 198 (6.16) are defined.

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

- `web/tests/steps/map.ts`, `web/tests/steps/timing.ts`
- `web/tests/harness/map.ts`, `timing.ts` (created empty by package 02), and their tests
- `web/tests/selftest/map.feature`, `timing.feature`, `stage/map-*.js`

## What to build

1. The camera (141 to 143, 247) from `hook.camera()`; frames (238 to 240) from
   `hook.frames()`; the overlay around a point and in the whole visible area (144, 145) from
   the pixels of the `#overlay-layer` canvas (D4.11), pixels of the map (146), the sun line and
   symbol, the strip, the needle, the hour labels, the position dot and its circle, the
   location button and the state badge from the readable states of 10.3; keeping the screen on
   and the foreground (161, 162) from the stand-ins; computations (241, 242) from
   `hook.computations()`.
2. The timing steps (D6.3): the timed view, `hook.works.run` in the works mode, the median of
   5 after 2 uncounted runs, bounds, ratios of the same page load, tiles read by zoom.

## Rules

QA-6; BUDGET-2 (the same verdict in every run).

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature map` and `--feature timing` pass; stage scripts give
  the stub a camera, frame records, an overlay canvas with known cells, strip states and works
  with known durations.

## Out of scope

The app's map, overlay and works (20, 21, 26, 27).
