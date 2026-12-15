# Package 07: steps of location and of storage

Wave 3. Read `00-common.md` first; design D4.6, D5.3, D5.5; `openspec/STEPS.md` 4.4, 4.5, 6.4,
6.5, 6.14; SPEC POS-1 to POS-5, SITE-5, STATE-4, FIND-5, KEEP-1.

## Goal

Steps 25 to 29, 31, 32, 203, 205, 206 (6.4), 33 to 36, 40 to 42, 207, 258 (6.5) and 179, 180
(6.14) are defined.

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

- `web/tests/steps/location.ts`, `web/tests/steps/storage.ts`
- `web/tests/harness/location.ts`, `storage.ts`, `page/geolocation.ts`, `page/permissions.ts`,
  `page/storage-faults.ts` (created empty by package 02), and their tests
- `web/tests/selftest/location.feature`, `storage.feature`, `stage/location-*.js`,
  `stage/storage-*.js`

## What to build

1. The stand-ins for `navigator.geolocation` and `navigator.permissions` as 4.4 says for the
   web: the prompt open from the first request while access is not decided until step 29; the
   answers of the enumeration `{answer}` that exist on the web; positions with accuracy and
   heading at an instant of S, only while a watch runs, else as the last known position;
   `PERMISSION_DENIED`, `POSITION_UNAVAILABLE` (step 25, D9 gap 9); a remembered refusal over
   reloads; the permission state that the page can query and its change event. Self-contained
   functions for the init script (no imports).
2. Steps 32, 205, 206 from the stand-in and from `hook.positions()`.
3. Stored data before a launch (D5.5): settings by `entriesFromLabels` and `toEntries`
   (steps 33, 35), an unreadable whole (34), a saved answer and generated places and answers by
   `PLACE_DB`, `answerKey`, `fold` (steps 36, 258; 20 000 records in batches, in under 5 s),
   the harness's cache (step 207, `world.cache.put` of package 05: build against its
   interface in `http-cache.ts`), storage refused (40), removal failing (41), cleared data (42).
4. Steps 179 and 180 read the database on `/__harness/blank` or in the app's page.

## Rules

QA-6; the simulation's side of POS-2, POS-5, SITE-5, STATE-4, FIND-5.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature location` and `--feature storage` pass.

## Out of scope

The app's location and storage code (22, 24, 28).
