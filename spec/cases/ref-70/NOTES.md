# ref-70

Rattenberg centre, 47.4399° N, 11.8941° E, 2025-12-21; the device's zone is Europe/Vienna; pinned
tiles of T-RAT.

**Expected values.** The test date 2025-12-21 lies inside the sunless season, so there is no sun
period. Oracle: external, the documented sunless season: "November to February", in parts of the
town (ORF). The reference computation gives 28 Nov – 13 Jan (47 d), and 31 Oct – 10 Feb for a point
100 m south. LIGHT-3 requires documented sunless seasons to be reproduced. The coordinates are used
exactly as given: 100 m away, a season shifts by weeks.

**Provenance.** The computed season comes from the reference computation (README 1), on Mapterhorn
tiles fetched in September 2026, with NOAA's sun position, continuous refraction 1.02 / tan(h + 10.3
/ (h + 5.11)) arcmin with h clamped at −1.9°, and the upper limb at +0.266°. The coordinates are
from OpenStreetMap.

**Tolerance.** Exact, as ref-63: a computed period of any length fails; no sliver allowance applies.
The periods must be known (LIGHT-2).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
