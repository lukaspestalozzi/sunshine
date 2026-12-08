# ref-33

Finsteraarhorn summit: 46.53729° N, 8.12618° E, zoom-12 tile 12/2140/1448.

**Expected values.** B.5: 4273.3 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: summit, from 10 m
below to 1 m above (4263.3 to 4274.3 m, B.5). The pinned zoom-12 value that B.5 records is 4267.21
(−6.1 m) m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 4263.37 m, passes narrowly.
- Nearest-neighbour instead of bilinear: 4268.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
