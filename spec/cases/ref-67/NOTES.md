# ref-67

Viganella church, 46.0519° N, 8.1939° E, 2025-12-21; the device's zone is Europe/Rome; pinned tiles
of T-VIG.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 8 Nov – 2 Feb (87 d); documented: 11 Nov – 2
Feb (83 d); Candlemas marks the sun's return (Wikipedia; Life in Italy); B.8 marks every documented
season verified. The coordinates are B.8's, exactly (B.8: the season shifts by weeks over 100 m).
REF-67's test date is the same as REF-63's.

**Provenance.** The computed season comes from a reference computation independent of the app, on
Mapterhorn tiles fetched in September 2026 at the reference resolution of PSUN-8, with NOAA's sun
position, continuous refraction 1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°,
and the upper limb at +0.266°. The coordinates are from OpenStreetMap. Moving 100 m north, south,
east or west shifts the computed season by −18 to +26 days here.

**Tolerance.** B.8: "no sun period (exact, as REF-63)". A computed period of any length (PSUN-6
already omits periods under 1 min) fails; no sliver allowance applies. The periods must be known
(PSUN-7).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
