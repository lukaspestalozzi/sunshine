# ref-36

Grindelwald: 46.6242° N, 8.0414° E, zoom-12 tile 12/2139/1446.

**Expected values.** 1048.6 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (TERR-3: slope below 10°;
the slope here was not measured, and gentle terrain is assumed). The pinned tiles give 1048.71 m at
zoom 12, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 1048.78 m, passes.
- Nearest-neighbour instead of bilinear: 1048.5 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
