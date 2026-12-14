# ref-31

Jungfrau summit: 46.53679° N, 7.96258° E, zoom-12 tile 12/2138/1448.

**Expected values.** 4157.8 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: 4147.8 to 4158.8 m (TERR-3: on
summits between 10 m below and 1 m above the reference). The pinned tiles give 4151.53 m at zoom 12,
inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 4151.19 m, passes.
- Nearest-neighbour instead of bilinear: 4150.5 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
- A surface model or an older DEM that cuts summits by tens of metres.
