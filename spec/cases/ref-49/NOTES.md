# ref-49

**Expected values.** B.6 (analytic): as REF-48, plus terrain 30 km away at 6° → incomplete horizon,
lower bound 6°, upper bound 12.09° (±0.05°). HOR-6: the lower bound includes available terrain
beyond the missing points, and the ray continues past them; the upper bound depends only on the
nearest gap (20 km), as in ref-48.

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
zoom-11 tile (HOR-4: zoom 11 up to 25 km), and beyond 25 km zoom-10 tiles serve the ray. The terrain
30 km away is a ring sector 100 m deep (30.0–30.1 km) appearing at exactly 6°.

**Catches.**

- A ray that stops at the first missing point: lower bound 2°.
- An upper bound measured from the last missing point or from the terrain beyond the gap.
- The 6° terrain making the horizon complete (6° is below the upper bound 12.09°, so it stays
  incomplete).
