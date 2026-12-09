# ref-62

Interlaken, 2025-06-21, Europe/Zurich (UTC+2), on the pinned tiles of T-INT.

**Expected values.** B.7: one period, 06:04–20:09 UTC+2. Oracle (B.7): reference computation
(PSUN-8) with this specification's sun model (B.1), on the reference data of 2026-12-08 listed in
`spec/testdata/reference-tiles.csv`. The case runs on the app-resolution tiles of B.11; by PSUN-8
the app's result differs from the reference only in the data resolution, the azimuth grid and,
within the tolerance of DOM-20, the sun position, so the case tests that these differences stay
within PSUN-8's tolerance. Appendix C.2 ("Not usable as oracles") notes that this contradicts an older
prediction of sunshine within about 15 min of the 05:34 sunrise.

Tolerance (B.7, PSUN-8): each boundary within ±5 min; a period or a gap of shade shorter than 5 min
in either result may be absent from the other (README, kind `sun-periods`).

**Catches.**

- UTC+1 used in summer: boundaries an hour early.
- Low terrain in the north-east and north-west ignored or flattened: sunshine from sunrise (05:34)
  to sunset (21:25).
- Azimuths beyond 90° from south mishandled (the June sun rises at about 54° and sets at about
  306°).
