# Package 03: case runner and harness proof

Wave 2, beside 02 and 04. Read `00-common.md` first; design D4.2 (`terrarium.ts`, `webp.ts`),
D6.1, D6.4, D6.5; `spec/cases/README.md` in full; `spec/testdata/SETS.md`;
`docs/test-report.md`; SPEC QA-4, QA-5, TERR-1.

## Goal

`pnpm --dir web test:cases` runs every case of `spec/cases/` and `spec/extra-cases/` with the
app's own calculations and writes the report part `cases`. The harness proof shows that a wrong
calculation fails a case (GEN-13 point 2).

## Files you own

- `web/tests/cases/**`: `run.ts`, `pool.ts`, `case-file.ts` (reading and validating
  `case.toml`), `compare.ts`, `context.ts` (`CaseContext`, `ctx.calc`, `ctx.terrain`),
  `pinned-source.ts`, `synthetic-terrain.ts`, `report.ts`, `kinds/terrarium-decode.ts`,
  `weights.json`, and their tests
- `web/scripts/cases.mjs`
- `web/src/core/terrarium.ts`, `web/src/core/webp.ts` and their tests
- `web/tests/proof/wrong-calculation.test.ts`

## What to build

1. `core/terrarium.ts` and `core/webp.ts` (D4.2). The decoder imports
   `@jsquash/webp/decode.js` only and is initialised with the wasm module given to it; a unit
   test decodes the pinned tile `spec/testdata/mapterhorn/12/2137/1445.webp` and finds
   `#823800` at column 237, row 454, with every alpha 255.
2. The runner of D6.1: kinds found by file name; an unknown kind fails; `ctx.calc` as the only
   way to a calculation; a new terrain with empty caches per case; `PinnedSource` by
   `manifest.csv` and the case's sets, failing the case on a read outside them;
   `SyntheticTerrain` for the synthetic terrain that `spec/cases/README.md` defines; the
   comparisons of its section 2, once, with unit tests for each form of tolerance; a pool of
   worker threads, longest first; `--case`, `--kind`, `--failed`, `--weights`.
3. The contract for the kinds that packages 14, 15, 16 and 19 add, written in
   `web/tests/cases/README.md`: the signature of `check`, the helpers of `compare.ts`, how to
   get terrain, a zone, a synthetic sun or horizon, and how a finding names its value.
4. The report part (D6.4): one entry per case and one per case scenario
   (`node tools/spec/list.mjs --platform web --kind case` names them with their case); a failed
   case lists each failed value with expected, actual and tolerance.
5. The proof (D6.5), as written there.

## Rules

QA-4, QA-3 (the part), DX-2, DX-5, TERR-1.

## Checks (beside the common ones)

- `pnpm --dir web test:cases --case ref-25` passes.
- `pnpm --dir web test:cases` runs every case: `ref-25` passes; every case of a kind without a
  file fails with "unknown kind"; the part holds every case and every case scenario
  (`node tools/checks/report-check.mjs --platform web --report web/reports/cases.json --only cases`
  exits 3, not 1).
- The proof passes within `pnpm --dir web test:unit`.

## Out of scope

Every kind but `terrarium-decode`. `core/terrain.ts` (15). Steps 199 to 201 (06).
