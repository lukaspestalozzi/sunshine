# Package 03: case-runner

Wave 2. Read `00-common.md` first; then design D1 (elevation tiles), D4.1, D6.8, D10 (cases
twice); `spec/cases/README.md`, SPEC section 7 on cases (QA-4), `docs/test-report.md`; the rules
below, in full, with their scenarios.

## Goal

The 96 cases run through one runner on Linux and, later, in the simulator: reading `case.toml`,
pinned and synthetic terrain, the comparisons with each case's tolerance, the part `cases`. The
elevation tile decoder is finished and proven on every pinned tile.

## Files you own

- `ios/Sources/SunshineHarness/Cases/**`, `Commands/CasesCommand.swift`,
  `ios/Tests/SunshineHarnessTests/Cases/**`
- `ios/Sources/SunshineCore/Terrarium.swift`, `ios/Tests/SunshineCoreTests/TerrariumTests.swift`
- `ios/harness/selftest/cases.feature`, `ios/harness/steps/cases.json` (steps 199 to 201)

## What to build

1. A TOML reader for what `spec/cases/` uses (fail on anything else), the kinds' inputs and
   expected values as typed structs, one `CaseKind` protocol with a function per kind that calls
   `SunshineCore` (D4.1) and nothing else. While a function of Core is a stub the case fails with
   `no calculation: <function>`.
2. `decodeElevationTile` and `terrariumHeight` (TERR-1): header check before decoding, 512 × 512
   only, `WebPDecodeRGBInto`, heights as `Float32`, the range check. A test decodes every tile
   under `spec/testdata/` and compares a checksum of the heights with a value computed from the
   RGB bytes by an independent path.
3. Terrain for cases: a `TerrainReader` over the pinned tile sets and one over the synthetic
   terrains that cases state; comparisons with the case's tolerance and no other (QA-4); the
   report part `cases` and `report-check.mjs --only cases` through `run.mjs cases`.
4. The harness proof for cases: for each kind a test with a deliberately wrong calculation that
   must fail, and one at the edge of the tolerance on each side.

## Rules and cases

Case kinds: `terrarium-decode` (1). The cases are the folders of `spec/cases/` whose `case.toml`
has that `kind`.

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs cases`: 96 cases run; the one `terrarium-decode` case passes; the
  others fail only with `no calculation`. Print the duration.
- `node ios/scripts/run.mjs unit --module SunshineHarness --filter Cases` and `--module
  SunshineCore --filter Terrarium`.

## What only macOS CI shows

The same runner inside the simulator (`sim cases`, part `cases-simulator`): the gate of wave 3.

## Out of scope

Any calculation but the decoder (14, 15, 16, 20). Steps 20 to 24 (07).
