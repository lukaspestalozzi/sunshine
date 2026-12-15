# Package 06: steps of terrain, horizon, sun and cases

Wave 3. Read `00-common.md` first; design D5.3, D5.5, D6.1, D6.2 ("Terrain");
`openspec/STEPS.md` 3.7, 4.3, 6.3, 6.17, 7.6; `spec/testdata/SETS.md`; SPEC TERR-1, TERR-2, QA-4.

## Goal

Steps 20 to 24 and 202 (6.3) and 199 to 201 (6.17) are defined: synthetic and pinned terrain
reach the app as elevation tiles, horizon profiles and a stated sun reach it through the hook,
and a case scenario runs its case.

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

- `web/tests/steps/terrain.ts`, `web/tests/steps/cases.ts`
- `web/tests/harness/terrain.ts` (created by package 02 with the default plain; you complete
  it), `horizons.ts`, and their tests
- `web/tests/selftest/terrain.feature`, `cases.feature`, `stage/terrain-*.js`

## What to build

1. Synthetic terrain (steps 20, 21): the height function of step 21's table with its
   `no heights` parts; tiles as 4.3 says (pixel centres, 1/256 m, lossless WebP of
   512 × 512 px without alpha; a tile that touches a part without heights is answered 500, at
   every zoom). One encoding per uniform tile; a content-hash cache under `web/tests/.cache/`.
   A unit test decodes made tiles with the app's decoder (`web/src/core/webp.ts`,
   `terrarium.ts`) and gets the heights back exactly, for a plain, a slope and a tile edge.
2. Pinned terrain (step 22): exactly the rows of `spec/testdata/manifest.csv` of the
   scenario's sets, 404 rows as 404; any other elevation tile fails the scenario (4.7). Reuse
   `web/tests/cases/pinned-source.ts` for reading the manifest.
3. Horizon profiles (steps 23, 24) into `seed.horizons` before a launch and
   `hook.setHorizons` after it; the stated sun (step 202) likewise.
4. Steps 199 to 201: run the case through `web/tests/cases/run.ts` in Node and report its
   findings; a `@case` scenario is thereby runnable by `--name`, although the report takes the
   case scenarios from the case runner.

## Rules

QA-6, QA-4; TERR-1 and TERR-2 as the simulation's side.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature terrain` and `--feature cases` pass.
- Say how long making the tiles of a non-uniform terrain takes per tile, and the cache's effect.

## Out of scope

The app's terrain code (15). The servers' rules (05).
