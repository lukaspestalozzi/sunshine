# ref-29

Kleine Scheidegg, pass: 46.5853° N, 7.9610° E, zoom-12 tile 12/2138/1447.

**Expected values.** 2061.3 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (TERR-3: slope below 10°).
The pinned tiles give 2061.31 m at zoom 12, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 2061.47 m, passes (flat
  pass).
- Nearest-neighbour instead of bilinear: 2061.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
- Only gross errors fail here; ref-42-kleine-scheidegg checks the same point to ±0.01 m.
