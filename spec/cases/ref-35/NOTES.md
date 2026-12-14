# ref-35

Lauterbrunnen: 46.5935° N, 7.9091° E, zoom-12 tile 12/2137/1447.

**Expected values.** 785.7 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (TERR-3: slope below 10°;
the slope here was not measured, and gentle terrain is assumed). The pinned tiles give 785.45 m at
zoom 12, inside the tolerance.

As the pinned value lies within 0.4 m, a steeper slope class would only widen the tolerance and
change no result.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 785.43 m, passes.
- Nearest-neighbour instead of bilinear: 785.5 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
- Mainly a check that the village points used elsewhere (ref-61, ref-65, ref-57) have their expected
  ground height.
