# ref-61

Lauterbrunnen, 46.5935° N, 7.9091° E, 2025-12-21, Europe/Zurich, on the pinned tiles of T-LAU.

**Expected values.** B.7: one period, 11:46–13:13. Oracle (B.7): reference computation (PSUN-8) with
this specification's sun model (B.1), on the reference data of 2026-12-08 listed in
`spec/testdata/reference-tiles.csv`. The case runs on the app-resolution tiles of B.11; by PSUN-8
the app's result differs from the reference only in the data resolution, the azimuth grid and,
within the tolerance of DOM-20, the sun position, so the case tests that these differences stay
within PSUN-8's tolerance.

Tolerance (B.7, PSUN-8): each boundary within ±5 min; a period or a gap of shade shorter than 5 min
in either result may be absent from the other (README, kind `sun-periods`).

**Catches.**

- Uniform zoom 12 instead of the zooms of HOR-4 (Appendix C.2: up to 4 min off at Lauterbrunnen).
- Terrain beyond a few km ignored, or the eye on the valley floor taken from zoom 12 instead of zoom
  14 (HOR-2): the cliffs close to the village decide the boundaries.
- The selected day built in UTC, or periods merged across the day boundary.
