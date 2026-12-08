# ref-48

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 498.3 m (eye 500 m, HOR-2); a sector at 5–10 km, 80°–100°, at the
elevation angle 2°; missing heights at 20–25 km, 80°–100°, B.6's "tile 20 km away is unavailable" (a
zoom-11 tile: HOR-4 uses zoom 11 up to 25 km); the plain, at the anchor's ground, elsewhere; azimuth
90°. The near end of the missing range is the d_gap of HOR-7; its far end changes no expected value.
The case's `[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic): eye at 500 m; the horizon at 90° within 10 km is 2°; the tile
20 km away is unavailable → incomplete horizon, lower bound 2°, upper bound 12.09° (±0.05°). HOR-7:
upper = atan(max over d ≥ 20 km of (4810 − 500 − d² × 6.83 × 10⁻⁸) / d), largest at d = d_gap = 20
km (the eye is below H): atan((4310 − 27.3) / 20 000) = 12.09°.

**Catches.**

- Missing data treated as flat or 0 m (HOR-6 forbids a default): a complete horizon of 2°.
- The upper bound taken at 150 km instead of the nearest gap: about 1.1°, below the lower bound (the
  azimuth would wrongly be complete).
- The height bound 8849 m used in the Alps (DOM-25): about 22.6°.

Not caught: a bound with H − ground instead of H − eye (0.005° off).
