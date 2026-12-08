# ref-49

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); the terrain of ref-48 (B.6: "As REF-48"), plus a sector at 30.0–30.1 km, 80°–100°,
at the elevation angle 6°; azimuth 90°. The case's `[input]` writes B.6's row field by field (README
2.5, 2.6).

**Expected values.** B.6 (analytic): as REF-48, plus terrain 30 km away at 6° → incomplete horizon,
lower bound 6°, upper bound 12.09° (±0.05°). HOR-6: the lower bound includes available terrain
beyond the missing points, and the ray continues past them; the upper bound depends only on the
nearest gap (20 km), as in ref-48.

**Catches.**

- A ray that stops at the first missing point: lower bound 2°.
- An upper bound measured from the last missing point or from the terrain beyond the gap.
- The 6° terrain making the horizon complete (6° is below the upper bound 12.09°, so it stays
  incomplete).
