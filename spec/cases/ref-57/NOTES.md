# ref-57

**Expected values.** Analytic: at map zoom 12 the world is 512 × 2¹² pt wide (EARTH-4); at 46.5935°
N, 1 pt is 2π × 6 371 000 m × cos 46.5935° / (512 × 4096) = 13.12 m, so 400 pt are 5.25 km
(unrounded 5.2466 km). The case expects 5.25 km and 13.1 m per pt, each within ±1 %.

**Catches.**

- The 256 pt tile convention of many map libraries (zoom off by one): 26.2 m per pt.
- Metres per pt at the equator (no cos φ): 19.1 m per pt.
- The WGS84 equatorial radius instead of 6371 km: 0.1 % (passes, as it should within ±1 %).
- Width taken along the map's diagonal or height: different values.
