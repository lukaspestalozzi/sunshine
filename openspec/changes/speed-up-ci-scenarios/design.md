# Design

## D1 Faster tile drawing and kept answers

A tile's answer is a function of its request alone: the terrain, the key, the version, the defect
and the padding. Measured locally (4 cores, Node 22.23.5), the wait after a launch was 6.7 s, and
sampled `busy()` labels showed `sim server: answering tiles.mapterhorn.com/...` most of that time;
`drawTile` took 60 ms for a 512 px tile of a plain and 95 ms of synthetic terrain.

- `drawTile`: a pixel's longitude depends on its column alone and its latitude on its row alone
  (`positionOfPixel`), so both are computed once per column and row through `positionOfPixel`
  itself, and equal heights in a row share their Terrarium encoding. 3.4 ms (plain) and 39 ms
  (synthetic). A unit test compares it with the drawing pixel by pixel, byte for byte.
- `tileBody` keeps each answer it made in the worker process, by its request as JSON, up to 64 MiB
  of bodies, oldest out first. An answer that recorded a violation (a pinned tile outside the sets)
  is not kept, so each request of it fails the scenario again.

Result: the launch wait 6.7 s to 1.1 s; the feature `place-search` (106 scenarios, 2 workers)
446 s to 97 s.

Alternatives considered:
- Keep only the drawn pixels: 1 MiB per tile in memory, and the hash and base64 of each answer
  still run every time.
- Cache the disk folder `node_modules/.cache/sunshine-bdd-tiles` in CI: it holds the encodings,
  which were not the cost; the drawing was.
- 4 workers per shard: slower locally (184 s against 150 s for `place-search`), the 4 cores were
  busy with 2.

## D2 Dealt shards

Playwright 1.65.1 lets a reporter take over sharding in `preprocess` (`testRun.skipSharding()` and
`testRun.exclude()`); its suite then holds the full list in the same order in every shard. The
reporter deals test k to shard k mod n + 1, only when every test is in a parallel suite (the project
`functional`); else Playwright shards as before. `--shard=i/4` stays on the command line, so the
report parts keep their names. Without the reporter (a `--reporter` option on the command line),
Playwright's own sharding runs every test once too. The complete report check of CI proves that
every scenario ran once (TEST-7).

With the per-scenario times of run 48754718833, the dealt shards hold 3144 to 3707 s instead of
2441 to 4441 s.

The first CI run with D1 and dealt shards (48801798348) took 17.3 minutes: the 4 shards held 676 to
1288 s of scenario time (3941 s in all, median scenario 1.5 s), uneven because a few scenarios take
30 to 100 s. CI now runs 6 shards (the product owner's choice): dealt with the times of that run, they hold
566 to 759 s each (the same model gives the measured 676 to 1288 s for 4 shards), about 6.5
minutes with 2 workers, for 2 more jobs of about 1.5 minutes of setup each.

Alternatives considered:
- A committed table of the slow scenarios' times, dealt longest first: better balance with 4
  shards, but the table goes stale as scenarios change.
- Shard weights (`PWTEST_SHARD_WEIGHTS`): moves the cuts, but needs times kept up to date by hand.

## D3 Fast jobs on pushes

PROJ-11 asks for CI on every pull request and on `main`; other triggers are the agent's. A push to a
branch other than `main` now runs `specs`, `checks`, `web` and `cases` (about 2.5 minutes); the jobs
`scenarios`, `timing` and `report` run only for `pull_request` events and on `main`. The pull
request of a branch still runs every job, so nothing merges untested. A push to a branch with a
pull request still runs the fast jobs twice (push and pull request); they are cheap, and dropping
the push trigger would leave branches without a pull request untested.

Alternative considered: drop `web-generation-*` from the push trigger. A generation pushes for
hours before its pull request (9.3), and would get no CI at all.

## D4 No new tools

No tool or dependency is added.
