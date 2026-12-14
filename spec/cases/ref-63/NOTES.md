# ref-63

Viganella church, 46.0519° N, 8.1939° E, 2025-12-21; the device's zone is Europe/Rome.

**Expected values.** No sun period that day, exact. Oracle: external, the documented sunless season
11 Nov – 2 Feb (Wikipedia; Life in Italy); the reference computation gives 8 Nov – 2 Feb. LIGHT-3
requires documented sunless seasons to be reproduced. The periods must be known (not unknown,
LIGHT-2) and empty.

**Provenance.** The computed season comes from the reference computation (README 1), on Mapterhorn
tiles fetched in September 2026, with NOAA's sun position, continuous refraction 1.02 / tan(h + 10.3
/ (h + 5.11)) arcmin with h clamped at −1.9°, and the upper limb at +0.266°. The coordinates are
from OpenStreetMap.

The tolerance is exact, so no sliver allowance applies: a computed period of any length fails.
ref-67 tests the same place and date, also exactly.

**Catches.**

- Terrain beyond 25 km ignored or sampled too coarsely: the sun appears over a low notch.
- Unavailable tiles treated as 0 m (not caught here: all tiles are present).
- Unknown periods instead of none (a spurious incomplete horizon).
