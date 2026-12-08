# ref-36

Grindelwald: 46.6242° N, 8.0414° E, zoom-12 tile 12/2139/1446.

**Expected values.** B.5: 1048.6 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly
(verified: swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear
(ELEV-5), on the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D,
so the case measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (B.5: gentle
terrain assumed, slope not measured). The pinned zoom-12 value that B.5 records is 1048.71 m, inside
the tolerance.

B.5: slope not measured; ±1 m assumes gentle terrain (see ref-35).

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 1048.78 m, passes.
- Nearest-neighbour instead of bilinear: 1048.5 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
