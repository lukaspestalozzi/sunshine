# ref-70

Rattenberg centre, 47.4399° N, 11.8941° E, 2025-12-21; the device's zone is Europe/Zurich; pinned
tiles of T-RAT.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 28 Nov – 13 Jan (47 d); 100 m south: 31 Oct –
10 Feb; documented: "November to February", in parts of the town (ORF); B.8 marks every documented
season verified. The coordinates are B.8's, exactly (B.8: the season shifts by weeks over 100 m).
B.8 gives no zone and 2.1's table has "–" for Rattenberg (Austria); by 2.1 the device's zone is then
Europe/Zurich, which the case uses. Europe/Vienna would give the same day window (UTC+1). Reported.

**Tolerance.** B.8 gives none, so the case takes the rule's own: PSUN-8, which B.8's values cite,
lets a period shorter than 5 min in either result be absent from the other. A computed period
shorter than 5 min therefore passes; ref-63 (REF-63, the same check at Viganella) is exact instead.
Reported as a gap. The periods must be known (PSUN-7).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
