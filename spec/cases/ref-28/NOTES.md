# ref-28

Interlaken (Höhematte), flat: 46.6863° N, 7.8632° E, zoom-12 tile 12/2137/1445.

**Expected values.** B.5: 568.0 m. Oracle (B.5): swissALTI3D 2 m, interpolated bilinearly (verified:
swisstopo swissALTI3D). The value under test is the Mapterhorn zoom-12 value, bilinear (ELEV-5), on
the pinned tiles of T-ELE. Inside Switzerland Mapterhorn is derived from swissALTI3D, so the case
measures tiling and resampling, not independent accuracy. Tolerance: ±1 m (slope below 10°). The
pinned zoom-12 value that B.5 records is 568.00 m, inside the tolerance.

**Catches.**

- Decoding errors (ref-25) and wrong tiles: on this flat point every correct pixel holds 568.0 m, so
  only a wrong tile, a wrong decode or a default height fails here.
- A default of 570 m or 0 m in place of the data (ELEV-6).
