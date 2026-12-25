# ref-49

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the terrain of
ref-48, plus a sector at 30.0–30.1 km, 80°–100°, at the elevation angle 6°; azimuth 90°. README 2.5
defines the fields of the terrain.

**Expected values.** Analytic: an incomplete horizon, lower bound 6°, upper bound 12.09° (±0.05°).
TERR-5: "Where data is missing along a ray, the ray goes on past the gap." The lower bound is the
largest angle of the terrain that is available, here the sector beyond the gap; the upper bound
depends only on the missing range and is largest at its near end, 20 km, as in ref-48.

**Catches.**

- A ray that stops at the first missing point: lower bound 2°.
- An upper bound measured from the last missing point or from the terrain beyond the gap.
- The 6° terrain making the horizon complete (6° is below the upper bound 12.09°, so it stays
  incomplete).
