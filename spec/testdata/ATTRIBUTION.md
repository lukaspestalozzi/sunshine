# Pinned elevation tiles

Elevation: © Mapterhorn and its sources. See https://mapterhorn.com/attribution/ for the sources and their licences.

These are the elevation tiles of Appendix B.11 of `spec/SPEC.md`: the union of its tile sets, 1057 tiles. They were fetched from `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` on 2026-12-08 and are stored unchanged.

- `mapterhorn/<z>/<x>/<y>.webp`: one file per tile that answered 200.
- `manifest.csv`: one row per tile of the union, with the columns `z`, `x`, `y`, `status` (the HTTP status of the answer: 200, or 404 for a tile that is not published, which has no file), `bytes` and `sha256` (of the file, empty for a 404), and `sets` (the sets of B.11 that hold the tile, separated by spaces).

All 1057 tiles answered 200.
