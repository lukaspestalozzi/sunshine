# ref-32

Eiger summit: 46.57755° N, 8.00522° E, zoom-12 tile 12/2139/1447.

**Expected values.** 3966.9 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: 3956.9 to 3967.9 m (TERR-3: on
summits between 10 m below and 1 m above the reference). The pinned tiles give 3962.13 m (4.8 m
below the reference) at zoom 12, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 3956.28 m, fails.
- Nearest-neighbour instead of bilinear: 3963.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
