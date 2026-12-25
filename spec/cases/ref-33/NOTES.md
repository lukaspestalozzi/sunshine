# ref-33

Finsteraarhorn summit: 46.53729° N, 8.12618° E, zoom-12 tile 12/2140/1448.

**Expected values.** 4273.3 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: 4263.3 to 4274.3 m (TERR-3: on
summits between 10 m below and 1 m above the reference). The pinned tiles give 4267.21 m (6.1 m
below the reference) at zoom 12, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 4263.37 m, passes narrowly.
- Nearest-neighbour instead of bilinear: 4268.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
