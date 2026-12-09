# ref-60

Interlaken, 2025-12-21, Europe/Zurich (UTC+1), on the pinned tiles of T-INT. This is TEST-4's
example case, written as TEST-4 shows it (without `platforms`, which defaults to all three).

**Expected values.** B.7: two periods, 10:09–14:51 and 15:11–15:52. Oracle (B.7): reference
computation (PSUN-8) with this specification's sun model (B.1), on the reference data of 2026-12-08
listed in `spec/testdata/reference-tiles.csv`. The case runs on the app-resolution tiles of B.11; by
PSUN-8 the app's result differs from the reference only in the data resolution, the azimuth grid
and, within the tolerance of DOM-20, the sun position, so the case tests that these differences stay
within PSUN-8's tolerance. Earlier values of the reference computation, within 1 min of these, were
confirmed on a device. 9.6 also requires the app itself to show these two periods in its headline.

Tolerance (B.7, PSUN-8): each boundary within ±5 min; a period or a gap of shade shorter than 5 min
in either result may be absent from the other (README, kind `sun-periods`). The gap 14:51–15:11 (20
min) is longer than 5 min, so it must be present.

**Catches.**

- A horizon that misses the narrow peak at about 215° (between the 210° and 220° samples of B.9's
  table in `spec/testdata/SETS.md`): one period 10:09–15:52.
- Zoom 12 used everywhere instead of HOR-4's zooms by distance (Appendix C.2: up to 4–8 min off at
  some places).
- The sun's centre instead of the upper edge: boundaries 1–3 min later and earlier (may pass);
  refraction below 0°, such as the model the reference computation used for the seasons of B.8
  (1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°), instead of DOM-21: passes
  here, as the horizon is far above 0°.
- UTC instead of the zone: everything an hour off.
- Pixel corners instead of centres or nearest-neighbour sampling: shifted or spurious periods.
