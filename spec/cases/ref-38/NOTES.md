# ref-38

Sample point, slope 12°: 46.71508° N, 8.00823° E, zoom-12 tile 12/2139/1445.

**Expected values.** B.5: 1553.5 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: ±2 m (slope 12°).
The pinned zoom-12 value that B.5 records is 1553.07 m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 1554.20 m, passes.
- Nearest-neighbour instead of bilinear: 1553.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
