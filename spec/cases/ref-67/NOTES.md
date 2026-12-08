# ref-67

Viganella church, 46.0519° N, 8.1939° E, 2025-12-21; the device's zone is Europe/Rome; pinned tiles
of T-VIG.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 8 Nov – 2 Feb (87 d); documented: 11 Nov – 2
Feb (83 d); Candlemas marks the sun's return (Wikipedia; Life in Italy); B.8 marks every documented
season verified. The coordinates are B.8's, exactly (B.8: the season shifts by weeks over 100 m).
REF-67's test date is the same as REF-63's.

**Tolerance.** B.8 gives none, so the case takes the rule's own: PSUN-8, which B.8's values cite,
lets a period shorter than 5 min in either result be absent from the other. A computed period
shorter than 5 min therefore passes; ref-63 (REF-63, the same check at Viganella) is exact instead.
Reported as a gap. The periods must be known (PSUN-7).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
