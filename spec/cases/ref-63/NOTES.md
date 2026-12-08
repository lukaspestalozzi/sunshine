# ref-63

Viganella church, 46.0519° N, 8.1939° E, 2025-12-21; the device's zone is Europe/Rome.

**Expected values.** B.7: no sun period that day, exact. Oracle: (verified: documented sunless
season 11 Nov – 2 Feb, Wikipedia and Life in Italy; reference computation 8 Nov – 2 Feb). The
periods must be known (not unknown, PSUN-7) and empty.

B.7's tolerance is "exact", so no sliver allowance applies: a period of any length (PSUN-6 already
omits periods under 1 min) fails. REF-67 (ref-67) tests the same place and date with PSUN-8's sliver
rule, as B.8 gives no tolerance; the difference is reported as a gap.

**Catches.**

- Terrain beyond 25 km ignored or sampled too coarsely: the sun appears over a low notch.
- Missing data or 404 tiles treated as 0 m (here all tiles are present).
- Unknown periods instead of none (a spurious incomplete horizon).
