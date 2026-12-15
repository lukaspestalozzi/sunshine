# Package 09: steps of the map's and the tape's gestures

Wave 3. Read `00-common.md` first; design D5.5, D8 decisions 6 and 7; `openspec/STEPS.md` 3.5,
5.3, 6.7, 6.8; SPEC VIEW-6, VIEW-8, INFO-5, SITE-4, EARTH-4.

## Goal

Steps 62 to 73 and 220 (6.7) and 74 to 78 (6.8) are defined.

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

- `web/tests/steps/gestures.ts`, `web/tests/steps/tape.ts`
- `web/tests/harness/gestures.ts` (created empty by package 02) and its tests
- `web/tests/selftest/gestures.feature`, `tape.feature`, `stage/gestures-*.js`

## What to build

1. Touch gestures by CDP `Input.dispatchTouchEvent`: a drag in moves of at most 20 pt, a fling
   (a fast drag whose last moves carry the speed), a pinch about a point by a number of levels
   (two points whose distance changes by the factor 2 per level), two-finger rotation and tilt
   attempts, a double tap inside the app's window of 250 ms of S, a tap, and the open gesture
   of steps 70 to 72. Between the touch events of one gesture S does not move; where the app
   tells gestures apart by time, the definition advances S by what the step's row says.
   After step 47 the same steps use the mouse; steps 73 and 220 are the mouse's own.
2. The points of 3.5 from the element boxes and the harness's own Mercator (`geo.ts`) with
   `hook.camera()`.
3. The tape: drags by pt, a drag until the needle's readable time (`needle-time`, 10.3) is the
   time asked, in steps that end exactly; the open drag of step 76; flings; a tap at a time.

## Rules

QA-6; `openspec/STEPS.md` 5.3.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature gestures` and `--feature tape` pass; stage scripts
  record the pointer events that reach `#map` and `#time-tape`, and the scenarios check their
  count, kind and path.

## Out of scope

The app's gesture code (21, 23).
