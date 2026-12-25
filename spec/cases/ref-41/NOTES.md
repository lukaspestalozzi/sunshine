# ref-41

Sample point, slope 72°: 46.63510° N, 7.80360° E, zoom-12 tile 12/2136/1446.

**Expected values.** 1699.5 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±10 m (TERR-3: slope above
45°). The pinned tiles give 1691.70 m at zoom 12, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 1712.60 m, fails.
- Nearest-neighbour instead of bilinear: 1696.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
