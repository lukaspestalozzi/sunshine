# ref-31

Jungfrau summit: 46.53679° N, 7.96258° E, zoom-12 tile 12/2138/1448.

**Expected values.** B.5: 4157.8 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: summit, from 10 m
below to 1 m above the reference (4147.8 to 4158.8 m, B.5). The pinned zoom-12 value that B.5
records is 4151.53 m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 4151.19 m, passes.
- Nearest-neighbour instead of bilinear: 4150.5 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
- A surface model or an older DEM that cuts summits by tens of metres (Appendix C.2).
