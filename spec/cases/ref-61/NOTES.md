# ref-61

Lauterbrunnen, 46.5935° N, 7.9091° E, 2025-12-21, Europe/Zurich, on the pinned tiles of T-LAU.

**Expected values.** One period, 11:46–13:13. Oracle: reference computation (README 1) with the sun
model of SKY-2, on the reference data of 2026-12-08 listed in `spec/testdata/reference-tiles.csv`.
The case runs on the tiles that the app reads (T-LAU). The app's result differs from the reference
in the data resolution, the azimuth grid, the height from which the horizon is seen (the reference
computation used an eye 1.7 m above the ground, the app sees it from the ground, TERR-4) and, within
the tolerance of SKY-1, the sun position. The case tests that these differences stay within the
tolerance of LIGHT-3.

Tolerance (LIGHT-3): each boundary within ±5 min; a period or a gap shorter than 5 min may be
missing on either side (README, kind `sun-periods`).

**Catches.**

- Uniform zoom 12 instead of the zooms by distance of TERR-4 (up to 4 min off at Lauterbrunnen).
- Terrain beyond a few km ignored, or the ground height at the position taken from zoom 12 instead
  of zoom 14 (TERR-4): the cliffs close to the village decide the boundaries.
- The selected day built in UTC, or periods merged across the day boundary.
