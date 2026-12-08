# ref-27-tiles

The tiles of DEM zoom 12 that the elevation of ELEV-5 needs at three points (1, 2 and 4 tiles).

**Expected values.** B.4 (analytic, exact). With DOM-8's pixel coordinates at zoom 12 (N = 512 ·
2^12):

- 46.6863° N, 7.8632° E: pixel x 2137 · 512 + 237.96, y 1445 · 512 + 454.56; the four centres (237,
  238 × 454, 455) lie in 12/2137/1445.
- 46.6863° N, 7.91016° E: 0.02 px east of the border between columns 2137 and 2138 (x = 2137 · 512 +
  511.52): columns 511 of 2137 and 0 of 2138.
- 46.55886° N, 7.91016° E: also on a row border (y = 1447 · 512 + 511.50): four tiles.

`tiles` is compared as a set per point. The case reads no pinned tile: the runner records what the
elevation code asks for (README, kind `elevation`). B.4 splits into three cases: this one,
ref-27-antimeridian and ref-27-beyond-limit.

**Catches.**

- Pixel corners instead of centres: the second point then needs only 12/2138/1445, the third only
  12/2138/1448.
- The tile of the point only, without its neighbours (ELEV-5: 1, 2 or 4 tiles).
- y counted from the south, or lat/lon swapped: wrong rows or columns.
