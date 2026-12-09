# ref-63

Viganella church, 46.0519° N, 8.1939° E, 2025-12-21; the device's zone is Europe/Rome.

**Expected values.** B.7: no sun period that day, exact. Oracle: (verified: documented sunless
season 11 Nov – 2 Feb, Wikipedia and Life in Italy; reference computation 8 Nov – 2 Feb). The
periods must be known (not unknown, PSUN-7) and empty.

**Provenance.** The computed season comes from a reference computation independent of the app, on
Mapterhorn tiles fetched in September 2026 at the reference resolution of PSUN-8, with NOAA's sun
position, continuous refraction 1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°,
and the upper limb at +0.266°. The coordinates are from OpenStreetMap.

B.7's tolerance is "exact", so no sliver allowance applies: a period of any length (PSUN-6 already
omits periods under 1 min) fails. REF-67 (ref-67) tests the same place and date, also exactly (B.8:
"exact, as REF-63").

**Catches.**

- Terrain beyond 25 km ignored or sampled too coarsely: the sun appears over a low notch.
- Missing data or 404 tiles treated as 0 m (here all tiles are present).
- Unknown periods instead of none (a spurious incomplete horizon).
