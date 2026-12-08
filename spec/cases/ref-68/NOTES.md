# ref-68

Bristen hamlet, 46.7694° N, 8.6918° E, 2025-12-21; the device's zone is Europe/Zurich; pinned tiles
of T-BRI.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 30 Oct – 11 Feb (105 d); documented: village
centre: 30 Oct – 13 Feb (SRF, computed by solartopo.com); B.8 marks every documented season
verified. The coordinates are B.8's, exactly (B.8: the season shifts by weeks over 100 m). B.8 gives
no zone; the case uses Europe/Zurich, the zone of 2.1's table for Bristen. 2.1 lists Bristen at
46.76943° N, 8.69181° E; B.8's 46.7694, 8.6918 is used (reported).

**Tolerance.** B.8 gives none, so the case takes the rule's own: PSUN-8, which B.8's values cite,
lets a period shorter than 5 min in either result be absent from the other. A computed period
shorter than 5 min therefore passes; ref-63 (REF-63, the same check at Viganella) is exact instead.
Reported as a gap. The periods must be known (PSUN-7).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
