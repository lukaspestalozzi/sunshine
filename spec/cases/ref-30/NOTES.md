# ref-30

Lauterbrunnen valley, where four tiles meet: 46.55886° N, 7.91016° E, zoom-12 tiles
12/2137–2138/1447–1448.

**Expected values.** 1132.1 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (TERR-3: slope below 10°).
The pinned tiles give 1132.35 m at zoom 12, inside the tolerance.

The oracle's unrounded value is 1132.08 m; the expected value is 1132.1 m.

**Catches.**

- Pixel corners instead of centres (no −0.5 in the formulas of TERR-1): 1140.26 m, fails.
- Nearest-neighbour instead of bilinear: 1140.0 m, fails.
- Latitude and longitude swapped, or degrees inside tan and cos in the y formula of TERR-1:
  kilometres off; DEM zoom 13 or 14 instead of 12 (TERR-3): decimetres to metres off on slopes.
- Samples taken only from the point's own tile (clamped at the edge) instead of the four tiles.
