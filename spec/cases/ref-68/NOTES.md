# ref-68

Bristen hamlet, 46.7694° N, 8.6918° E, 2025-12-21; the device's zone is Europe/Zurich; pinned tiles
of T-BRI.

**Expected values.** The test date 2025-12-21 lies inside the sunless season, so there is no sun
period. Oracle: external, the documented sunless season: village centre: 30 Oct – 13 Feb (SRF,
computed by solartopo.com). The reference computation gives 30 Oct – 11 Feb (105 d). LIGHT-3
requires documented sunless seasons to be reproduced. The coordinates are used exactly as given: 100
m away, a season shifts by weeks.

**Provenance.** The computed season comes from the reference computation (README 1), on Mapterhorn
tiles fetched in September 2026, with NOAA's sun position, continuous refraction 1.02 / tan(h + 10.3
/ (h + 5.11)) arcmin with h clamped at −1.9°, and the upper limb at +0.266°. The coordinates are
from OpenStreetMap. Moving 100 m north, south, east or west shifts the computed season by −26 to +41
days here. A point 100 m south of the hamlet computes 9 Oct – 3 Mar (146 d), against "village
square: 10 Oct – early March" (SRF); that point's exact coordinates are not recorded, so it is
informative only.

**Tolerance.** Exact, as ref-63: a computed period of any length fails; no sliver allowance applies.
The periods must be known (LIGHT-2).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
