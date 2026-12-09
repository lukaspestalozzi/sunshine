# ref-69

Vicosoprano village, 46.3507° N, 9.6216° E, 2025-12-21; the device's zone is Europe/Zurich; pinned
tiles of T-VIC.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 18 Nov – 23 Jan (67 d); documented:
mid-November – end of January (SRF); B.8 marks every documented season verified. The coordinates are
B.8's, exactly (B.8: the season shifts by weeks over 100 m). Zone (B.8): Europe/Zurich. 2.1 lists
46.35074° N, 9.62165° E; the case uses B.8's values, as B.8 says.

**Provenance.** The computed season comes from a reference computation independent of the app, on
Mapterhorn tiles fetched in September 2026 at the reference resolution of PSUN-8, with NOAA's sun
position, continuous refraction 1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°,
and the upper limb at +0.266°. The coordinates are from OpenStreetMap.

**Tolerance.** B.8: "no sun period (exact, as REF-63)". A computed period of any length (PSUN-6
already omits periods under 1 min) fails; no sliver allowance applies. The periods must be known
(PSUN-7).

**Catches.**

- Terrain beyond 25 km (zoom 10) ignored or rays cut short: the sun appears through low distant
  notches.
- Uniform coarse data or nearest-neighbour sampling flattening the near cliffs.
- A horizon azimuth grid coarser than 0.25° missing a narrow ridge.
