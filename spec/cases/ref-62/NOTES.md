# ref-62

Interlaken, 2025-06-21, Europe/Zurich (UTC+2), on the pinned tiles of T-INT.

**Expected values.** One period, 06:04–20:09 UTC+2. Oracle: reference computation (README 1) with
the sun model of SKY-2, on the reference data of 2026-12-08 listed in
`spec/testdata/reference-tiles.csv`. The case runs on the tiles that the app reads (T-INT). The
app's result differs from the reference in the data resolution, the azimuth grid, the height from
which the horizon is seen (the reference computation used an eye 1.7 m above the ground, the app
sees it from the ground, TERR-4) and, within the tolerance of SKY-1, the sun position. The case
tests that these differences stay within the tolerance of LIGHT-3. An older prediction of sunshine
within about 15 min of the 05:34 sunrise contradicts this value; it is no oracle.

Tolerance (LIGHT-3): each boundary within ±5 min; a period or a gap shorter than 5 min may be
missing on either side (README, kind `sun-periods`).

**Catches.**

- UTC+1 used in summer: boundaries an hour early.
- Low terrain in the north-east and north-west ignored or flattened: sunshine from sunrise (05:34)
  to sunset (21:25).
- Azimuths beyond 90° from south mishandled (the June sun rises at about 54° and sets at about
  306°).
