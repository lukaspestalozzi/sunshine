# ref-29

Kleine Scheidegg, pass: 46.5853° N, 7.9610° E, zoom-12 tile 12/2138/1447.

**Expected values.** B.5: 2061.3 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (B.5). The
pinned zoom-12 value that B.5 records is 2061.31 m, inside the tolerance.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 2061.47 m, passes (flat pass).
- Nearest-neighbour instead of bilinear: 2061.0 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
- Only gross errors fail here; ref-42-kleine-scheidegg checks the same point to ±0.01 m.
