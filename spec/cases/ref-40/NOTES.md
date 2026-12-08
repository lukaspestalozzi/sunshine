# ref-40

Sample point, slope 41°: 46.69889° N, 7.82902° E, zoom-12 tile 12/2137/1445.

**Expected values.** B.5: 957.0 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly (verified:
swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear (ELEV-5), on
the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±3 m (slope 41°). The pinned
zoom-12 value that B.5 records is 956.46 m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 948.75 m, fails.
- Nearest-neighbour instead of bilinear: 953.0 m, fails.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
