# ref-48

**Expected values.** B.6 (analytic): eye at 500 m; the horizon at 90° within 10 km is 2°; the tile
20 km away is unavailable → incomplete horizon, lower bound 2°, upper bound 12.09° (±0.05°). HOR-7:
upper = atan(max over d ≥ 20 km of (4810 − 500 − d² × 6.83 × 10⁻⁸) / d), largest at d = d_gap = 20
km (the eye is below H): atan((4310 − 27.3) / 20 000) = 12.09°.

The terrain is synthetic (README 2.5): B.6 states the situation in words, and the case writes it as
rings around the observer. Readings that B.6 leaves open are listed under "Readings"; each is chosen
so that the expected value is the same for any other choice consistent with B.6.

**Readings.** Observer at Interlaken, 46.6863° N, 7.8632° E: B.6 gives no location; it matters only
for the height bound H, which is 4810 m there (REF-52). The eye at 500 m is a ground of 498.3 m
(HOR-2). "The horizon at 90° within 10 km is 2°": a ring sector at 5–10 km appearing at exactly 2°
from the eye; any placement within 10 km gives the same lower bound. "The tile … away is
unavailable" is written as a `missing` ring sector: the points of the ray at those distances have no
height (HOR-6). The near end of the missing range is the distance B.6 names, which is the d_gap of
HOR-7; its far end does not change any expected value. Here: 20–25 km, as the tile 20 km away is a
zoom-11 tile (HOR-4: zoom 11 up to 25 km), and beyond 25 km zoom-10 tiles serve the ray.

**Catches.**

- Missing data treated as flat or 0 m (HOR-6 forbids a default): a complete horizon of 2°.
- The upper bound taken at 150 km instead of the nearest gap: about 1.1°, below the lower bound (the
  azimuth would wrongly be complete).
- The height bound 8849 m used in the Alps (DOM-25): about 22.6°.

Not caught: a bound with H − ground instead of H − eye (0.005° off).
