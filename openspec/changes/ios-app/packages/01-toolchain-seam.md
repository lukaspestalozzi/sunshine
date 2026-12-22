# Package 01: toolchain-seam

Wave 1. Read `00-common.md` first; then design D1, D2, D3, D5.1, D5.2, D7.1, D7.6, D9; the rules
below, in full, with their scenarios.

## Goal

The portable Swift package exists with every module as a target, the pinned toolchain, vendored
libwebp, the seam with its threads and SQLite wrapper, the simulated clock, the boundary check,
and `run.mjs` with every command of D2. Linux CI runs its first iOS jobs.

## Files you own

- `ios/Package.swift` (final: every target and test target of D2; nobody changes it later),
  `ios/.swift-version`, `ios/.xcode-version`, `ios/.swift-format`, `ios/tools.json`,
  `ios/README.md` (first version: install, build, test on Linux)
- `ios/Vendor/libwebp/**` with `VENDOR.json`, `ios/Sources/CWebPDecoder/**`,
  `ios/Sources/CWebPEncoder/**`, `ios/Sources/CSQLite/**`, `ios/Tests/CWebPTests/**`
- `ios/Sources/SunshinePlatform/**`, `ios/Tests/SunshinePlatformTests/**`;
  `ios/Sources/SunshineCore/Types.swift` in full (the value types of D4.1's first block and
  `CancelFlag`, which the seam uses)
- `ios/Sources/SunshineAgent/Simulated/SimulatedClock.swift`,
  `ios/Tests/SunshineAgentTests/SimulatedClockTests.swift`
- one placeholder file `Module.swift` in every other target of `Package.swift`, and
  `ios/Sources/sunshine-test/main.swift` (final) with
  `ios/Sources/SunshineHarness/Commands/{Scenarios,Selftest,Cases,Timing}Command.swift` as stubs
  that print `not built yet` and return 2
- `ios/scripts/run.mjs`, `check-boundaries.mjs`, `vendor-libwebp.mjs`, `notices.mjs` and their
  tests (`*.test.mjs`); `ios/licences/manifest.json` and libwebp's texts
- `.github/workflows/ci.yml`: the jobs `ios-checks` and `ios-unit-core` only;
  `scripts/verify-local.sh`: the iOS steps `setup`, `style`, `build`, `unit`; `.gitignore`
  (`ios/.build/`, `ios/build/`, `ios/reports/`, `ios/Sunshine.xcodeproj/`)
- `CLAUDE.md` (status line, the table's `ios/` rows, the Checks paragraph for iOS),
  `docs/README.md`, `docs/trust-critical-files.md` (the pins of D7.6),
  `docs/generation/findings.md` (the rows G1 to G16 of D9)

## What to build

1. `Package.swift` as D2 and D3 say: language mode 6, the C targets with `linkedLibrary("m")` on
   Linux, `CSQLite` as a system library (`sqlite3`), `unsafeFlags` nowhere. `vendor-libwebp.mjs
   --check` compares the vendored tree with `VENDOR.json` (tag `v1.6.0`, commit, SHA-256 per
   file); `--fetch` writes it. Only the files the decoder and the lossless encoder need.
2. `SunshinePlatform`: every protocol and value type of D5.1 exactly as written, `Cancel`,
   `ThreadTasks` with its lanes, busy count, labels and `waiting`, `SQLiteDatabase` (open, WAL,
   `synchronous=FULL`, prepared statements, transactions, BLOBs; the only user of `CSQLite`), and
   `Testing.swift`: `FakePlatform` for unit tests (manual clock, inline tasks, scripted HTTP,
   memory storage on a temporary folder).
3. `SimulatedClock` as D5.2 says: one ordered queue, `after`, `animate` in frames of 1/60 s of S,
   `onFrame`, `nextDue`, `advance(to:)` firing in order of scheduling.
4. `check-boundaries.mjs`: the import table and the forbidden names of D3, line by line, with a
   test per rule that shows it failing. `run.mjs`: every command of D2; on Linux `swift
   build`/`swift test` with `--jobs 2` unless `SUNSHINE_JOBS` says otherwise; the macOS commands
   call `simulator.mjs` and `app.mjs` (package 05) and say `needs macOS with Xcode <version>` on
   Linux with exit code 3; `verify` runs what the machine can.
5. `notices.mjs` (`--check`), the CI jobs and the verify script's steps. The website's and
   Android's jobs and steps stay as they are.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs setup`, `style`, `build`, `unit`: pass; state the build and test
  times.
- `node --test ios/scripts/`: pass.
- `./scripts/verify-local.sh`: passes with the new steps; `node tools/checks/trust.mjs --check`.
- A test decodes the pinned tile `12/2137/1445` and finds pixel (237, 454) = `#823800`, and a
  lossless encode decodes to the same pixels.

## What only macOS CI shows

Nothing of yours needs macOS yet; that the package also builds with Xcode's Swift is shown by
`ios-build` at the gate of wave 2.

## Out of scope

The Apple package, the project and the macOS jobs (05). Any app logic. The spikes (01b).
