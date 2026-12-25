# ref-67

Viganella church, 46.0519° N, 8.1939° E, 2025-12-21; the device's zone is Europe/Rome; pinned tiles
of T-VIG.

**Expected values.** The test date 2025-12-21 lies inside the sunless season, so there is no sun
period. Oracle: external, the documented sunless season: 11 Nov – 2 Feb (83 d); Candlemas marks the
sun's return (Wikipedia; Life in Italy). The reference computation gives 8 Nov – 2 Feb (87 d).
LIGHT-3 requires documented sunless seasons to be reproduced. The coordinates are used exactly as
given: 100 m away, a season shifts by weeks. The place and the date are those of ref-63.

**Provenance.** The computed season comes from the reference computation (README 1), on Mapterhorn
tiles fetched in September 2026, with NOAA's sun position, continuous refraction 1.02 / tan(h + 10.3
/ (h + 5.11)) arcmin with h clamped at −1.9°, and the upper limb at +0.266°. The coordinates are
from OpenStreetMap. Moving 100 m north, south, east or west shifts the computed season by −18 to +26
days here.

**Tolerance.** Exact, as ref-63: a computed period of any length fails; no sliver allowance applies.
The periods must be known (LIGHT-2).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
