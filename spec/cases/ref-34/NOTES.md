# ref-34

Sample point, slope 0°: 46.69407° N, 7.93112° E, zoom-12 tile 12/2138/1445.

**Expected values.** 563.7 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (TERR-3: slope below 10°).
The pinned tiles give 564.00 m at zoom 12, inside the tolerance.

**Catches.**

- A wrong tile or column (the lake shore nearby is lower): metres off.
- A default height in place of data.
