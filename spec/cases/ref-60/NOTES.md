# ref-60

Interlaken, 2025-12-21, Europe/Zurich (UTC+1), on the pinned tiles of T-INT. This is an example of
the format that `README.md` defines (without `platforms`, which defaults to all three).

**Expected values.** Two periods, 10:09–14:51 and 15:11–15:52. Oracle: reference computation (README
1) with the sun model of SKY-2, on the reference data of 2026-12-08 listed in
`spec/testdata/reference-tiles.csv`. The case runs on the tiles that the app reads (T-INT). The
app's result differs from the reference in the data resolution, the azimuth grid, the height from
which the horizon is seen (the reference computation used an eye 1.7 m above the ground, the app
sees it from the ground, TERR-4) and, within the tolerance of SKY-1, the sun position. The case
tests that these differences stay within the tolerance of LIGHT-3. Earlier values of the reference
computation, within 1 min of these, were confirmed on a device. GEN-15 also requires the app itself
to show these two periods in its headline.

Tolerance (LIGHT-3): each boundary within ±5 min; a period or a gap shorter than 5 min may be
missing on either side (README, kind `sun-periods`). The gap 14:51–15:11 (20 min) is longer than 5
min, so it must be present.

**Catches.**

- A horizon that misses the narrow peak at about 215° (between the 210° and 220° samples of the
  plausibility horizons in `spec/testdata/SETS.md`): one period 10:09–15:52.
- Zoom 12 used everywhere instead of the zooms by distance of TERR-4 (up to 4–8 min off at some
  places).
- The sun's centre instead of the upper edge: boundaries 1–3 min later and earlier (may pass);
  refraction below 0°, such as the model the reference computation used for the sunless seasons
  (1.02 / tan(h + 10.3 / (h + 5.11)) arcmin with h clamped at −1.9°), instead of SKY-2: passes here,
  as the horizon is far above 0°.
- UTC instead of the zone: everything an hour off.
- Pixel corners instead of centres or nearest-neighbour sampling: shifted or spurious periods.
