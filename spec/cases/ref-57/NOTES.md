# ref-57

**Expected values.** B.6 (analytic): at map zoom 12 the world is 512 × 2¹² pt wide (DOM-5); at
46.5935° N, 1 pt is 2π × 6 371 000 m × cos 46.5935° / (512 × 4096) = 13.12 m, so 400 pt are 5.25 km.
B.6 states 5.24 km and 13.1 m per pt with ±1 %, which the case uses (5.2466 km rounds to 5.25; the
difference is 0.1 %, reported).

**Catches.**

- The 256 pt tile convention of many map libraries (zoom off by one): 26.2 m per pt.
- Metres per pt at the equator (no cos φ): 19.1 m per pt.
- The WGS84 equatorial radius instead of 6371 km: 0.1 % (passes, as it should within ±1 %).
- Width taken along the map's diagonal or height: different values.
