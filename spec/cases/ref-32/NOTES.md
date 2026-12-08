# ref-32

Eiger summit: 46.57755° N, 8.00522° E, zoom-12 tile 12/2139/1447.

**Expected values.** B.5: 3966.9 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: summit, from 10 m
below to 1 m above (3956.9 to 3967.9 m, B.5). The pinned zoom-12 value that B.5 records is 3962.13
(−4.8 m) m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 3956.28 m, fails.
- Nearest-neighbour instead of bilinear: 3963.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
