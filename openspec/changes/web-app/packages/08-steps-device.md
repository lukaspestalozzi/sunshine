# Package 08: steps of the device, the window and the lifecycle

Wave 3. Read `00-common.md` first; design D5.5, D9 gaps 8 and 11; `openspec/STEPS.md` 4.1,
6.1 (step 2), 6.6, 7.6; SPEC CLOCK-1, SITE-3, SITE-6, LOOK-4, LOOK-5, CFG-2, VIEW-11.

## Goal

Step 2 and steps 44 to 50, 55 to 57, 210 and 216 are defined.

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

- `web/tests/steps/device.ts`
- `web/tests/harness/device.ts`, `cdp.ts`, `page/visibility.ts`, `page/wake-lock.ts` (created
  empty by package 02), and their tests
- `web/tests/selftest/device.feature`, `stage/device-*.js`

## What to build

Each row of D5.5 that names one of your steps, with the mechanism it names: the time zone by
one CDP session (before and after the launch; the context sets no `timezoneId` in Chromium),
the window and its insets, rotation, the text size by `Page.setFontSizes`, mouse and keyboard
(a new context without touch, before the launch), reduced motion, dark mode, the language and
the 12-hour clock by the context's locale, no wake lock, background and foreground and the
screen by the visibility stand-in (a held wake lock is released when the page is hidden),
pixels per pt, the engine check of step 216. Say for each step whether it may stand after the
launch, as its row says, and what the definition does then.

## Rules

QA-6; the simulation's side of CLOCK-1, SITE-3, SITE-6.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature device` passes; the stub shows through stage scripts
  that each setting reaches the page (the zone of `Intl`, `env(safe-area-inset-top)`, the size
  of 1 rem, `matchMedia`, `document.visibilityState`, `devicePixelRatio`).

## Out of scope

Steps 51 to 54 (02). The app's reaction to any of these.
