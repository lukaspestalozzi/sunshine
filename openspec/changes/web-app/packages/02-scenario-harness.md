# Package 02: scenario harness

Wave 2, beside 03 and 04. Read `00-common.md` first; design D5 (all), D6.2, D6.4, D7, D9 gap 2;
`openspec/STEPS.md` sections 2.7 and 3 to 5 in full, and steps 1, 3, 4, 51 to 54, 79, 100, 102;
`docs/test-report.md`; `tools/spec/README.md`.

## Goal

A scenario of the generated feature files runs in Chromium against the built files, in a
simulated world, on simulated time, and its result is written to a report part. The self-test
project runs hand-written scenarios against the stub page of package 01.

## Files you own

- `web/tests/harness/**`: `playwright.config.ts`, `runner.spec.ts`, `gherkin.ts`,
  `registry.ts`, `params.ts`, `world.ts`, `idle.ts` (idle and advance, D5.4), `servers.ts`
  (routes, pairing with the net log, the defaults of 4.1, held and delayed answers as a
  mechanism), `http-cache.ts` (interface and a pass-through; package 05 writes RFC 9111),
  `requests.ts` (the log), `terrain.ts` (the default plain only: one uniform tile, encoded
  once), `seed.ts`, `geo.ts` (the harness's own Web Mercator at 512 pt per tile, distances and named
  positions: checks never use the app's `core/` for their arithmetic), `page/*.ts` (the init script: the seed's reading, and one empty stand-in
  file per row of D5.5 for the later packages), `selftest.ts` (`@fails-at`, `@stage`,
  `--complete`), `reporter.ts`, and their tests
- `web/tests/steps/base.ts` (steps 1, 3, 4, 51, 52, 53, 54, 79, 100, 102)
- `web/tests/selftest/base.feature`, `web/tests/selftest/stage/base-*.js`
- `web/scripts/scenarios.mjs`, `shards.mjs`, `timing.mjs`, `verify-report.mjs`, their tests;
  `web/tests/weights.json` (empty)
- shared: `.github/workflows/ci.yml` (jobs `web-cases`, `web-scenarios`, `web-timing`,
  `report-web`, exactly as D7 and `docs/test-report.md` section 6), `scripts/verify-local.sh`
  (the remaining steps of D7's table, the cases' steps included; package 03 writes their
  program in this wave)

## What to build

1. The runner of D6.2: generation of the features into `web/tests/.features`, the parser, the
   matching with `matchStep`, the registry, the parameter parsers of every type of 3.2 to 3.8
   (with unit tests from the examples of `openspec/STEPS.md` section 3), `test.step` per step,
   idle after every step, the settle second, the real-time limits, the checks of 4.7, the
   projects, the options of DX-2, `--feature <name>` for one feature file of the self-test,
   no retries.
2. The world of D5.4 and D5.5 as far as a launch needs it: the origin's routes, the seed, the
   three servers with their defaults, the request pairing and log, offline as a mechanism,
   `world.launch()`, new context per scenario. Write `World`'s whole interface, with a typed,
   documented member for each part that a later package fills (`servers`, `cache`, `terrain`,
   `horizons`, `location`, `storage`, `device`, `gestures`, `pixels`, `a11y`, `map`, `timing`,
   `notes`), each in its own file so that the step packages of wave 3 own disjoint files.
   Create these files, each with its part's interface and an empty implementation:
   `horizons.ts`, `location.ts`, `storage.ts`, `device.ts`, `cdp.ts`, `gestures.ts`,
   `controls.ts`, `notes.ts`, `text.ts`, `a11y.ts`, `links.ts`, `boxes.ts`, `pixels.ts`,
   `fonts.ts`, `contrast.ts`, `map.ts`, `timing.ts`, and the stand-ins `page/online.ts`,
   `page/geolocation.ts`, `page/permissions.ts`, `page/storage-faults.ts`,
   `page/visibility.ts`, `page/wake-lock.ts`. `runner.spec.ts` loads every file of
   `web/tests/steps/` by its name, so a step package adds its file without touching yours.
3. The base steps. Step 52 stores the last view with `toEntries` of
   `web/src/data/settings-format.ts` (D4.6; package 04 writes it in this wave: build against
   the signature). Step 79 taps by test id, or a text inside a target (3.4), with a touch or,
   after step 47, the mouse. Steps 100 and 102 read the DOM at idle, never wait.
4. The self-test (D6.2): `@fails-at-<n>`, `@stage-<name>`, and `--complete`, which fails unless
   every web step of the vocabulary has a definition and ran at least once. Scenarios in
   `base.feature` for each base step, passing and failing, and for the harness itself: an
   answer held and released, two answers due at one instant arriving in request order, a timer
   and an answer at one instant in order, a runaway timer failing, a foreign host failing the
   scenario, an uncaught error failing it, the failing step's name in the report part.
5. The reporter and the shard script (D6.2, D6.4), with unit tests: the shards hold every
   scenario once; a part validates against `docs/test-report.md`; the report check accepts the
   merged parts of a run whose tests all ran.
6. `verify-report.mjs` (D9 gap 2) with unit tests for: exit 0; failures tolerated only when
   they are exactly the browser-tagged scenarios of a missing engine outside CI; anything else
   passed on.

## Rules

QA-1, QA-3, QA-6, DX-2, DX-4, DX-5; `openspec/STEPS.md` 4.1, 4.2, 4.7, 5.1 to 5.6.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest` passes, three times in a row with the same results.
- `pnpm --dir web test:scenarios --name "The website works in Chromium"` runs and fails at a
  check, not at the launch (the app has no behaviour yet), and the part names the failed step.
- `node tools/checks/report-check.mjs --platform web --report <merged>` exits 3 (complete, with
  failures), not 1, after a run of one whole shard in the background; say how long the shard
  took.

## Out of scope

Every step not named above (wave 3). The cases (03). The timing steps (13); `timing.mjs` only
starts the project.
