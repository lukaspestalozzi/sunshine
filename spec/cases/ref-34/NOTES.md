# ref-34

Sample point, slope 0°: 46.69407° N, 7.93112° E, zoom-12 tile 12/2138/1445.

**Expected values.** B.5: 563.7 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly (verified:
swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear (ELEV-5), on
the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (slope 0°). The pinned
zoom-12 value that B.5 records is 564.00 m, inside the tolerance.

**Catches.**

- A wrong tile or column (the lake shore nearby is lower): metres off.
- A default height in place of data.
