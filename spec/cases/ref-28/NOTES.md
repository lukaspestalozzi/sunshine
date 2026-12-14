# ref-28

Interlaken (Höhematte), flat: 46.6863° N, 7.8632° E, zoom-12 tile 12/2137/1445.

**Expected values.** 568.0 m. Oracle: external, swissALTI3D 2 m (swisstopo), interpolated
bilinearly. The value under test is the Mapterhorn zoom-12 value, bilinear (TERR-1, TERR-3), on the
pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (TERR-3: slope below 10°).
The pinned tiles give 568.00 m at zoom 12, inside the tolerance.

**Catches.**

- Decoding errors (ref-25) and wrong tiles: on this flat point every correct pixel holds 568.0 m, so
  only a wrong tile, a wrong decode or a default height fails here.
- A default of 570 m or 0 m in place of the data.
