# ref-69

Vicosoprano village, 46.3507° N, 9.6216° E, 2025-12-21; the device's zone is Europe/Zurich; pinned
tiles of T-VIC.

**Expected values.** The test date 2025-12-21 lies inside the sunless season, so there is no sun
period. Oracle: external, the documented sunless season: mid-November – end of January (SRF). The
reference computation gives 18 Nov – 23 Jan (67 d). LIGHT-3 requires documented sunless seasons to
be reproduced. The coordinates are used exactly as given: 100 m away, a season shifts by weeks.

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
