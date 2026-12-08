# ref-30

Lauterbrunnen valley, where four tiles meet: 46.55886° N, 7.91016° E, zoom-12 tile
12/2137–2138/1447–1448.

**Expected values.** B.5: 1132.1 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (B.5). The
pinned zoom-12 value that B.5 records is 1132.35 m, inside the tolerance.

B.5 writes the expected value as "1132.1 m (1132.08)". The case uses 1132.1, the value at the
precision of the other rows; with ±1 m the choice moves the accepted range by 0.02 m (reported).

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 1140.26 m, fails.
- Nearest-neighbour instead of bilinear: 1140.0 m, fails.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
- Samples taken only from the point's own tile (clamped at the edge) instead of the four tiles.
