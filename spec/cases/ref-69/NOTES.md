# ref-69

Vicosoprano village, 46.3507° N, 9.6216° E, 2025-12-21; the device's zone is Europe/Zurich; pinned
tiles of T-VIC.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 18 Nov – 23 Jan (67 d); documented:
mid-November – end of January (SRF); B.8 marks every documented season verified. The coordinates are
B.8's, exactly (B.8: the season shifts by weeks over 100 m). B.8 gives no zone; the case uses
Europe/Zurich (2.1). 2.1 lists 46.35074° N, 9.62165° E; B.8's values are used.

**Tolerance.** B.8 gives none, so the case takes the rule's own: PSUN-8, which B.8's values cite,
lets a period shorter than 5 min in either result be absent from the other. A computed period
shorter than 5 min therefore passes; ref-63 (REF-63, the same check at Viganella) is exact instead.
Reported as a gap. The periods must be known (PSUN-7).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
