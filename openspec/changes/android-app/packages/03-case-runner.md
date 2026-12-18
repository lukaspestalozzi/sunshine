# Package 03: case runner

Wave 2, beside 02 and 04. Read `00-common.md` first; design D4.1 to D4.4, D6.1;
`spec/cases/README.md` in full; `spec/testdata/SETS.md`; QA-4; `docs/test-report.md`.

## Goal

Every case of `spec/cases/` runs against the calculations through one table, compares within the
case's tolerance and no other, and writes the part `cases`. The harness proof shows that a wrong
calculation fails a case.

## Files you own

- `android/harness/src/main/kotlin/sunshine/harness/cases/**` (but the `kinds/<kind>.kt` files'
  bodies, which 14 to 16 and 19 fill: create each with its adapter's signature and a body that
  fails with "no calculation for kind …")
- `android/harness/src/test/kotlin/sunshine/harness/cases/**`, `harness/src/test/…/proof/**`
- `android/app/src/test/kotlin/sunshine/jvm/suites/Cases.kt`, `jvm/DecoderTest.kt`

## What to build

1. `CaseFile`: read `case.toml` with tomlj into the forms of the README, strictly: an unknown
   key or kind fails the case.
2. `Compare`: every tolerance form of the README, with unit tests at the edges (exactly on the
   tolerance passes, just beyond fails); the failure text names path, expected, actual,
   tolerance (DX-5).
3. `Calc`: the table from kind to function references of `sunshine.core`, taken as a constructor
   argument so that the proof can pass a wrong one. `CaseTerrain`: the pinned sets from
   `sunshine.root` and the synthetic terrains of the README, as a `TileLoader`.
4. The suite `cases`: one JUnit test per case and per case scenario (the 185 names from the
   compiled scenarios of `features.mjs`; if 02 is not merged, read the names with `node
   tools/spec/list.mjs --platform android --json`), the part `android/reports/cases.json`,
   `--case`, `--failed`.
5. `DecoderTest`: all 1057 tiles of `spec/testdata/mapterhorn/` decode to 512 × 512 through
   `PlatformDecoder`, and a sample of heights from the cases of kind `terrarium-decode` reads
   exactly (spike S3 found the decoder bit-exact against libwebp; this test keeps it).
6. The harness proofs of D6.1 (both).

## Rules

QA-4, QA-3, GEN-13 point 2, DX-5.

## Checks (beside the common ones)

- `node android/scripts/run.mjs cases --case ref-25` runs and fails with "no calculation for
  kind …" (the calculations come in wave 3), and the part holds the case and its scenarios.
- `node android/scripts/run.mjs unit` runs the harness proofs; name them.
- `node tools/checks/report-check.mjs --platform android --report android/reports/cases.json
  --only cases` exits 3 (complete, with failures), not 1.

## Out of scope

The calculations (14 to 16, 19). The cases on the device (33).
