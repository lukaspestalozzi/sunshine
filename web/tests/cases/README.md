# The case runner

`pnpm --dir web test:cases` runs every case of `spec/cases/` and `spec/extra-cases/` whose
`platforms` include `web`, with the app's own calculations (QA-4), and writes the report part
`web/reports/cases.json` (`docs/test-report.md`). `spec/cases/README.md` defines the case file, the
comparisons and the kinds; this file says how the runner does it and what a new kind is given.

Everything under this folder is trust-critical (QA-8).

## The command

| Option            | What it does                                                                 |
| ----------------- | ---------------------------------------------------------------------------- |
| `--case <name>`   | Runs the case of this folder name only. May be given more than once (DX-2).  |
| `--kind <kind>`   | Runs the cases of this kind only. May be given more than once.               |
| `--failed`        | Runs the cases that failed in the last part `web/reports/cases.json` (DX-2). |
| `--weights`       | Writes the measured milliseconds of the cases that ran to `weights.json`.    |
| `--workers <n>`   | The number of worker threads. Default: one per core.                         |
| `--report <file>` | Where the part is written. Default: `web/reports/cases.json`.                |

The exit code is 0 when every case that ran passed, 1 when one failed, 2 for a wrong call. A part
of a run that names cases or kinds holds those cases only, so the report check calls it incomplete.

Each case runs in a worker thread of its own, so nothing that one case loaded or cached reaches
the next. The longest cases start first, by `weights.json`; a case without a weight starts before
all others. After a change that makes a kind slower or faster, run `pnpm --dir web test:cases
--weights` and commit `weights.json`.

## What fails a case

A case fails, with its reason in the report (DX-5), when:

- a compared value is outside the case's tolerance: the report names the value, the expected value,
  the computed value and the tolerance;
- its kind is unknown: no kind of `spec/cases/README.md` section 3, or no file `kinds/<kind>.ts`;
- the file is malformed (section 2.2, 2.3, 2.8 of that README);
- `[input]` holds a field that the kind did not read;
- `[expected]` holds a field without a finding, or the kind returns a finding for a field that the
  case does not expect, or `[expected]` is empty;
- the kind throws: the value could not be computed;
- the app's terrain asks for a tile outside the case's `dem`, or a pinned file is not what
  `spec/testdata/manifest.csv` says;
- the case reaches for the network (QA-6), or does not end within 20 min.

## A kind

A kind is one file `kinds/<kind>.ts`, named as section 3 of `spec/cases/README.md` names the kind.
The runner finds it by that name; nothing is registered. It exports one function:

```ts
import type { CaseFile } from '../case-file.ts';
import { compareNumber, type Finding } from '../compare.ts';
import type { CaseContext } from '../context.ts';

type Core = typeof import('../../../src/core/sun.ts') & typeof import('../../../src/core/time.ts');

export async function check(c: CaseFile, ctx: CaseContext<Core>): Promise<Finding[]> {
  const position = ctx.calc.sunPosition(/* ... */);
  return [
    ...compareNumber(c, 'azimuth_deg', position.azimuth),
    ...compareNumber(c, 'elevation_deg', position.elevation),
  ];
}
```

`kinds/terrarium-decode.ts` is the smallest whole example.

### Rules

1. **Calculations come from `ctx.calc` only.** `ctx.calc` holds every export of every module
   `web/src/core/*.ts` by its name. A kind imports types from `src/core/` (`import type`), never a
   value: the harness proof (`tests/proof/`) runs a case with one function of `ctx.calc` replaced,
   and a kind that imported the function itself would not notice. `Core` above names the modules
   that the kind uses, for the type check. Reading a name that the app does not export throws.
2. **Read every field of `[input]` that the kind defines**, also one that the calculation does
   not need: a field that nobody read fails the case as an unknown field (README 2.8).
3. **Compare with `compare.ts` only.** A kind never reads `[tolerance]` itself and never decides
   with a tolerance of its own (QA-4).
4. **Return a finding for every field of `[expected]` that the case holds.** The helpers return
   `[]` for a field the case does not expect, so a kind may call them for every field it knows.
   Compute a costly value only when `expects(c, field)` says the case wants it.
5. A kind changes no global state, reads no file outside `spec/` and calls no server.

### A new module of `web/src/core/`

`load.mjs` names every module of `web/src/core/` in `CORE`, because the boundary check wants
every import written out. The modules of design D3 are listed already. A module that is not in the
list needs one line there; until it has it, `loadCalc` stops every case with a message that names
the file. Two modules must not export the same name.

## The case: `CaseFile`

| Member                                                                | What                                                                           |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `c.name`, `c.dir`                                                     | The folder's name and path.                                                    |
| `c.ref`, `c.description`, `c.rules`, `c.kind`, `c.dem`, `c.platforms` | As the file gives them.                                                        |
| `c.input`                                                             | `[input]` as a `Fields` reader (below).                                        |
| `c.expected`, `c.tolerance`                                           | The tables. A kind passes field names to `compare.ts` and does not read these. |

`Fields` reads a field with its type and remembers that it was read. A wrong type or a missing
field throws `MalformedCase`, which fails the case as malformed.

| Method                                   | Reads                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| `has(name)`                              | Whether the field is there. Does not count as reading.                    |
| `number`, `integer`, `string`, `boolean` | One value.                                                                |
| `numbers`, `integers`, `strings`         | A list.                                                                   |
| `numberOrNumbers(name)`                  | A number or a list of numbers.                                            |
| `tuple(name, n)`, `tuples(name, n)`      | A list of `n` numbers such as `[lat, lon]`, or a list of them (`points`). |
| `table(name)`, `tables(name)`            | A table or an array of tables, as `Fields` again (`terrain`, `sectors`).  |
| `value(name)`                            | The value as TOML gives it, for a shape of the kind's own.                |

`case-file.ts` also has `parseColour('#RRGGBB')` and `parseTileKey('z/x/y')`.

## Comparing: `compare.ts`

Every helper takes the case, the name of the field in `[expected]` and the computed value. It
reads the expected value and the tolerance from the case.

| Helper                                                             | For                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `compareNumber(c, field, actual, { tolerance?, circular? })`       | A number, a list of numbers, a list of lists. Tolerance: the entry named like the field, or `<field>_below` and `<field>_above`, or `<field>_percent`, else exact. `tolerance` names another entry where the kind's definition does (`{ tolerance: 'height_m' }`). `circular` is on by itself for `azimuth_deg`.                     |
| `compareExact(c, field, actual)`                                   | Strings, booleans, integers and lists of them.                                                                                                                                                                                                                                                                                       |
| `compareSet(c, field, actual)`                                     | A set such as `tiles`: the same members in any order.                                                                                                                                                                                                                                                                                |
| `compareSets(c, field, actual)`                                    | One set per point, for a case with `points`.                                                                                                                                                                                                                                                                                         |
| `compareTime(c, field, instants, { tolerance })`                   | A time or a list of times, also pairs. `instants` are milliseconds since the Unix epoch in the shape of the expected value. `tolerance` names the entry or the entries that the kind allows (`'event_minutes'`, `['boundary_minutes', 'boundary_seconds']`); the name's ending gives the unit. Reads `date` and `zone` of `[input]`. |
| `compareAtLeast(c, field, actual)`                                 | `min_period_count`, `min_point_agreement_percent`: passes when the computed value is at least the expected one.                                                                                                                                                                                                                      |
| `ownFinding(c, field, ok, actual, { at?, expected?, tolerance? })` | A comparison that the kind defines itself (README 2.7, last sentence). The kind decides `ok`; `tolerance` lists the entries it used, which the finding shows as the case gives them. Ask `expects(c, field)` first.                                                                                                                  |
| `expects(c, field)`                                                | Whether the case expects the field.                                                                                                                                                                                                                                                                                                  |

Every numeric comparison allows a further 10⁻⁹ for binary floating point, as README 2.7 says. A
computed value that is `NaN`, missing or of another type fails; it never throws.

### How a finding names its value

`Finding = { value, expected, actual, tolerance, ok }`. `value` is the name that the report shows
(`field` in `docs/test-report.md`):

- the field's name for a single value: `elevation_deg`;
- the field with an index for an element of a list, from 0: `heights_m[2]`, `positions[3][1]`;
- the field alone where the lengths differ: the finding then shows both lists;
- for `ownFinding`, the field, or an element of it given as `at`: `regions[1]`.

The name up to the first `[` must be a field of `[expected]`; the runner fails a case with any
other finding. `tolerance` is shown as the case gives it: a number, `{ "event_minutes": 2 }`,
`{ "x_below": 1, "x_above": 3 }`, `{ "x_percent": 5 }`, or `"exact"`.

## Times and the zone

- The device zone of a case for the app's code: `ctx.calc.zoneRules(c.input.string('zone'))`.
  Nothing global is set.
- Expected times need no code in a kind: `compareTime` reads them as README 2.3 says.
- A time of `[input]` (such as `time`): `caseInstant(date, time, zone)` of `case-time.ts` gives the
  instant in milliseconds and throws `MalformedCase` for a time that does not exist, is ambiguous
  without an offset or names a wrong offset. `dayStart(date, zone)` and `dayEnd(date, zone)` give
  the day's bounds. These functions are the runner's own reading of the case, written without the
  app's code, so that a wrong `time.ts` cannot agree with itself.

## Terrain

| Wanted                         | Call                                                                                                                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The pinned tiles of the case   | `ctx.terrain(c.dem)`: a new `TileTerrain` of the app with empty caches, over the tiles of the case's sets. A 404 row answers `not-published`. A read outside the sets is recorded and fails the case. |
| Synthetic terrain (README 2.5) | `ctx.synthetic({ lat, lon }, c.input.table('terrain'))`: a `SyntheticTerrain`, a `Terrain` like the app's. `groundM` is the anchor's height.                                                          |
| Tiles of the kind's own        | `ctx.terrainOver(source)` with a `RawTileSource` of the kind: the app's terrain and decoder over it.                                                                                                  |
| Which tiles were read          | `terrain.tilesRead` (the app's record, as D4.2 defines it) and `ctx.tileRequests()` (every tile that the app's terrains asked of the runner, in order).                                               |
| The decoder alone              | `ctx.decoder()`: the app's `createWebpDecoder` with the module file of `@jsquash/webp`, started at the first tile.                                                                                    |
| A pinned file's bytes          | `readManifest()` and `readPinnedTile(row)` of `pinned-source.ts`; the bytes are checked against the manifest's size and SHA-256.                                                                      |

`ctx.terrain` needs `TileTerrain` of `web/src/core/terrain.ts`, with the constructor
`(source: RawTileSource, decoder: WebpDecoder)` of design D4.2. `terrain-types.ts` holds the
runner's copy of those interfaces until that module exists.

## A synthetic sun and a synthetic horizon

They are passed as arguments of the app's functions and replace nothing else (design D6.1):

- a sun that the case gives (`sun_azimuth_deg` and `upper_edge_deg`, README 2.6): the `sun`
  argument of `ctx.calc.pointState` and `ctx.calc.stepStates`, a `StatedSun` of azimuth, upper
  edge and the centre's elevation (the upper edge less `SUN_SEMI_DIAMETER`);
- a horizon that the case gives as a table: `ctx.calc.horizonFromTable(rows)`;
- a horizon of one angle all around: `ctx.calc.completeHorizon(angle)`.

## The harness proof

`tests/proof/wrong-calculation.test.ts` shows that a wrong calculation fails a case (GEN-13). A
proof for another kind follows the same pattern:

```ts
const calc = await loadCalc();
const wrong = { ...calc, sunPosition: (t, p) => raised(calc.sunPosition(t, p)) };
const result = await runCase(ref, { calc: wrong });
assert.equal(result.result, 'failed');
```

`runCase(ref, { calc })` of `run.ts` runs one case in this thread and never throws; `listCases()`
gives the refs. The proof asserts the failed value by its name, with expected, actual and
tolerance.

## The files

| File                                                           | What                                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `run.ts`                                                       | Lists the cases, runs one (`runCase`), runs all in the pool, the options. |
| `worker.ts`, `pool.ts`                                         | One case in a worker thread; the pool, longest first.                     |
| `load.mjs`, `load.d.mts`                                       | Loads a kind by its name and the app's calculations.                      |
| `case-file.ts`, `case-time.ts`                                 | Reads `case.toml` and the times of a case.                                |
| `compare.ts`                                                   | The comparisons of README 2.7.                                            |
| `context.ts`                                                   | What a kind is given: `ctx`.                                              |
| `pinned-source.ts`, `synthetic-terrain.ts`, `terrain-types.ts` | The terrain of a case.                                                    |
| `no-network.ts`                                                | Refuses the network in a worker and records the attempt.                  |
| `report.ts`                                                    | Writes the report part.                                                   |
| `weights.json`                                                 | Measured milliseconds per case, for the order.                            |
| `kinds/`                                                       | One file per kind.                                                        |
