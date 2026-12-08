# ref-35

Lauterbrunnen: 46.5935° N, 7.9091° E, zoom-12 tile 12/2137/1447.

**Expected values.** B.5: 785.7 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly (verified:
swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear (ELEV-5), on
the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (B.5: gentle terrain
assumed, slope not measured). The pinned zoom-12 value that B.5 records is 785.45 m, inside the
tolerance.

B.5 notes that the slope here was not measured and ±1 m assumes gentle terrain; as the pinned value
lies within 0.4 m, a steeper class would only widen the tolerance and change no result.

**Catches.**

- Pixel corners instead of centres (no −0.5 in DOM-8): 785.43 m, passes.
- Nearest-neighbour instead of bilinear: 785.5 m, passes.
- Latitude and longitude swapped, or degrees inside tan and cos in DOM-8's y formula: kilometres
  off; DEM zoom 13 or 14 instead of 12 (ELEV-5): decimetres to metres off on slopes.
- Mainly a check that the village points used elsewhere (ref-61, ref-65, ref-57) have their expected
  ground height.
