# ref-41

Sample point, slope 72°: 46.63510° N, 7.80360° E, zoom-12 tile 12/2136/1446.

**Expected values.** B.5: 1699.5 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: ±10 m (slope 72°).
The pinned zoom-12 value that B.5 records is 1691.70 m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 1712.60 m, fails.
- Nearest-neighbour instead of bilinear: 1696.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
