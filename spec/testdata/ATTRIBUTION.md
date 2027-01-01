# Pinned elevation tiles

Elevation: © Mapterhorn and its sources. See https://mapterhorn.com/attribution/ for the sources and their licences.

These are the elevation tiles of the tile sets that `SETS.md` defines: the union of the sets, 1058 tiles. They were fetched from `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` on 2026-12-08, and `12/2160/1444` on 2027-01-01, and are stored unchanged.

- `mapterhorn/<z>/<x>/<y>.webp`: one file per tile that answered 200.
- `manifest.csv`: one row per tile of the union, with the columns `z`, `x`, `y`, `status` (the HTTP status of the answer: 200, or 404 for a tile that is not published, which has no file), `bytes` and `sha256` (of the file, empty for a 404), and `sets` (the sets of `SETS.md` that hold the tile, separated by spaces).

All 1058 tiles answered 200.

The cases `ref-84` and `ref-85` hold points of the map "Slope classes over 30°" (`ch.swisstopo.hangneigung-ueber_30`): © swisstopo.

`reference-tiles.csv` lists, in the same columns, the 597 tiles of the reference computation of the cases `ref-60` to `ref-62` (LIGHT-3), fetched from the same source on 2026-12-08; `points` instead of `sets` names the observers (`INT` Interlaken, `LAU` Lauterbrunnen). Only 326 of them are pinned here; the list records the data that the reference result was computed on. Tests never read these tiles.
