# ref-70

Rattenberg centre, 47.4399° N, 11.8941° E, 2025-12-21; the device's zone is Europe/Vienna; pinned
tiles of T-RAT.

**Expected values.** B.8: the test date 2025-12-21 lies inside the sunless season, so there is no
sun period. Computed season (reference computation): 28 Nov – 13 Jan (47 d); 100 m south: 31 Oct –
10 Feb; documented: "November to February", in parts of the town (ORF); B.8 marks every documented
season verified. The coordinates are B.8's, exactly (B.8: the season shifts by weeks over 100 m).
Zone (B.8, and 2.1's table): Europe/Vienna.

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
