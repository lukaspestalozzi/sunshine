# Tasks: the website of Sunshine

Each task below is one work package: one helper agent, one worktree, one branch from the current
commit of the generation branch. Its brief is `packages/<nn>-<name>.md`; every brief starts from
`packages/00-common.md`. The packages of one wave own disjoint files and run in parallel. A wave
starts only when every package of the wave before it is merged and that wave's gate has passed.
A task is checked off when its package is merged; its verification is the "Checks" section of
its brief, run on a fresh clone of its branch.

Waves 1 and 2 together are the scaffold and the harness: they end with a case and a scenario
running against a stub that has every test id and no behaviour, and with the harness proof
(GEN-13 point 2). No feature code is written before their gate.

## 1. Wave 1: toolchain and seam (alone)

- [ ] 1.1 Package 01 `toolchain-seam`: the `web/` project with its pinned toolchain, `Platform` with both clocks, the hook, the boundary check, the stub page, the jobs `web-checks`. Verify: the checks of `packages/01-toolchain-seam.md` pass on a fresh clone.
- [ ] 1.2 Gate: merge 01; `./scripts/verify-local.sh` passes (shared steps and the web steps install, lint, typecheck, unit tests, build). Verify: its last line reads `[PASS] All … steps passed`.

## 2. Wave 2: harness and skeleton (3 in parallel)

- [ ] 2.1 Package 02 `scenario-harness`: world, servers with their defaults, idle and advance, the runner over the generated features, reporter, shards, the base steps 1, 3, 4, 51 to 54, 79, 100, 102, the self-test project, the CI jobs and local steps of D7. Verify: the checks of its brief.
- [ ] 2.2 Package 03 `case-runner`: the case runner, comparisons, pinned and synthetic terrain for cases, the report part `cases`, Terrarium and WebP decoding, the harness proof. Verify: the checks of its brief.
- [ ] 2.3 Package 04 `app-skeleton`: every interface of D4 as a typed stub, `composeApp`, the shell and one inert component per element with its test id. Verify: the checks of its brief.
- [ ] 2.4 Gate: merge 02, 03, 04. A scenario runs against the stub page and against the skeleton (`pnpm --dir web test:scenarios --name "The website works in Chromium"` fails at a check step, not at the launch); a case runs (`pnpm --dir web test:cases --case ref-25` passes); the harness proof passes in `pnpm --dir web test:unit`; `pnpm --dir web test:selftest` passes 3 times in a row with the same results (risk R1). Verify: the four commands' output. Expected red from here to wave 4: `test:cases` as a whole (kinds without a file fail). Expected red to wave 6: `test:scenarios`, `test:timing`, the merged report.
- [ ] 2.5 Push the generation branch once, so that CI runs the self-test in Firefox and WebKit (risk R6). Verify: the job `web-scenarios` shard 1 shows the self-test's result for the three engines.

## 3. Wave 3: step definitions, calculations, network, look (14 in parallel)

Packages 14 to 18 need only waves 1 and 2's package 04 and may start as soon as 04 is merged.
If fewer than 14 helpers run at once, start 05 to 13 first: wave 4 needs them to verify.

- [ ] 3.1 Package 05 `steps-network`: steps of 6.2 and 6.13, the servers' rules, the HTTP cache, the request log. Verify: its brief's checks.
- [ ] 3.2 Package 06 `steps-terrain-cases`: steps of 6.3 and 6.17, synthetic and pinned terrain as tiles, horizon profiles, the stated sun. Verify: its brief's checks.
- [ ] 3.3 Package 07 `steps-location-storage`: steps of 6.4, 6.5 and 6.14, the geolocation and permission stand-ins, stored data. Verify: its brief's checks.
- [ ] 3.4 Package 08 `steps-device`: step 2 and the steps of 6.6 apart from 51 to 54. Verify: its brief's checks.
- [ ] 3.5 Package 09 `steps-gestures`: steps of 6.7 and 6.8. Verify: its brief's checks.
- [ ] 3.6 Package 10 `steps-controls`: steps of 6.9 apart from 79. Verify: its brief's checks.
- [ ] 3.7 Package 11 `steps-elements`: steps of 6.10 apart from 100 and 102, and of 6.15. Verify: its brief's checks.
- [ ] 3.8 Package 12 `steps-layout`: steps of 6.11. Verify: its brief's checks.
- [ ] 3.9 Package 13 `steps-map`: steps of 6.12 and 6.16, the timing project. Verify: its brief's checks.
- [ ] 3.10 Package 14 `core-earth-time-sun`: EARTH, CLOCK, SKY and their case kinds. Verify: its cases pass; its brief's checks.
- [ ] 3.11 Package 15 `core-terrain-horizon`: TERR and its case kinds. Verify: its cases pass; its brief's checks.
- [ ] 3.12 Package 16 `core-search`: the pure parts of FIND and NETW-7 and their case kinds. Verify: its cases pass; its brief's checks.
- [ ] 3.13 Package 17 `data-net`: scheduler, connectivity, elevation store, map tile loader, Photon client. Verify: its brief's checks.
- [ ] 3.14 Package 18 `shell-look`: tokens, fonts, icons, primitives, router, shell. Verify: its brief's checks.
- [ ] 3.15 Gate: merge 05 to 18. `pnpm --dir web test:selftest --complete` passes: every one of the 212 web steps has a definition and was run at least once; lint, type check, unit tests and build pass. Verify: the commands' output.

## 4. Wave 4: features on the base (7 in parallel)

- [ ] 4.1 Package 19 `core-sunshine-overlay`: LIGHT, OVL-3, OVL-4 and their case kinds, `ref-65` within the time of D6.1. Verify: `pnpm --dir web test:cases` passes as a whole and prints its duration.
- [ ] 4.2 Package 20 `engine-workers`: the workers' protocol, client and worker, statistics, altitude, the works that need no sunshine. Verify: its brief's checks.
- [ ] 4.3 Package 21 `map-view`: camera, renderer, gestures, keys, crosshair, start view. Verify: its brief's checks.
- [ ] 4.4 Package 22 `settings`: settings store and format, `Settings`, `Custom resolution`, About, licences, keep screen on. Verify: its brief's checks.
- [ ] 4.5 Package 23 `time-panel`: selected time and day, chips, dialogs, tape, details. Verify: its brief's checks.
- [ ] 4.6 Package 24 `search`: saved places, search controller, `Search` page. Verify: its brief's checks.
- [ ] 4.7 Package 25 `map-chrome`: layout of the floating elements, search pill, first-run hint, attribution, offline and slowed notices. Verify: its brief's checks.
- [ ] 4.8 Gate: merge 19 to 25. `./scripts/verify-local.sh` passes (every case passes; the report check with `--only cases` exits 0). Verify: its last line.

## 5. Wave 5: sunshine on the map (4 in parallel)

- [x] 5.1 Package 26 `point-sunshine`: horizon, periods, state, strip of the crosshair; badge, headline, strip, sun line. Verify: its brief's checks.
- [x] 5.2 Package 27 `overlay`: overlay engine, drawing, toggle, status card. Verify: its brief's checks.
- [x] 5.3 Package 28 `location`: location button, permission, positions, dot, notices. Verify: its brief's checks.
- [x] 5.4 Package 29 `debug-box`: the debug box and its four groups. Verify: its brief's checks.
- [x] 5.5 Gate: merge 26 to 29. Run the whole suite once in the background (`pnpm --dir web test:scenarios`, about 40 min) and `pnpm --dir web test:timing`; keep the parts of `web/reports/` and give each closing package, in its task message, the names of its capabilities' failed scenarios with their failed steps (the parts are not committed). Verify: the parts exist and name every scenario.

## 6. Wave 6: closing by capability (5 in parallel)

- [x] 6.1 Package 30 `close-map-net`: `map-screen`, `earth-and-coordinates`, `selected-location`, `network-etiquette`, `data-sources`, `common-states`. Verify: every scenario of these capabilities passes.
- [x] 6.2 Package 31 `close-time-info`: `time`, `time-and-sun-information`, `sun-and-sunshine`, `terrain`. Verify: every scenario of these capabilities passes.
- [x] 6.3 Package 32 `close-overlay-performance`: `sun-and-shade-overlay`, `performance` (the timing job). Verify: every scenario of these capabilities passes; `test:timing` gives the same verdict 3 times.
- [x] 6.4 Package 33 `close-search-location-settings`: `place-search`, `my-location`, `settings`, `storage`, `privacy`. Verify: every scenario of these capabilities passes.
- [ ] 6.5 Package 34 `close-look-platform`: `look-and-accessibility`, `platform-web`, `screens-and-navigation`, `principles`. Verify: every scenario of these capabilities passes (the two of Firefox and WebKit in CI).
- [x] 6.6 Gate: merge 30 to 34 one after another, each rebased on the one before. Verify: lint, type check, unit tests and build pass after each merge.

## 7. Wave 7: release (alone)

- [x] 7.1 Package 35 `release`: measured shard weights, the whole local check, stability, GEN-15's evidence, `docs/implementation-overview.md`, the documents, the Pages job. Verify: `BASE_REF=<base> ./scripts/verify-local.sh` passes on a fresh clone (with D9 gap 2's note where the engines are missing); the suite gave the same results in 3 runs.
- [ ] 7.2 A reviewer with a fresh context checks the result against the spec (GEN-15); each finding is fixed or reported. Verify: the review's findings are listed with their state in `docs/generation/web-report.md`.

## Workflow follow-up

- `/openspec-verify-change web-app` after wave 7; then `/openspec-archive-change web-app`. With `skip_specs: true` the archive merges nothing into `openspec/specs/`.
- `docs/roadmap.md` row 3: name the change `web-app` and set its status when wave 1 is merged and again when the change is archived.
- `docs/generation/progress.md`: one line per merged package.
