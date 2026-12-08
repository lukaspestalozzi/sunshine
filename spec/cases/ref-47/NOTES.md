# ref-47

**Expected values.** B.6 (analytic): a near ridge at 30° at azimuth 180°; the tile 40 km away in
that direction is unavailable → complete horizon, 30° (±0.05°). By HOR-7 the upper bound is
atan((4810 − 501.7 − 40 000² × 6.83 × 10⁻⁸) / 40 000) ≈ 6.0°, at or below the lower bound 30°, so
the azimuth is complete and its angle exact.

The terrain is synthetic (README 2.5): B.6 states the situation in words, and the case writes it as
rings around the observer. Readings that B.6 leaves open are listed under "Readings"; each is chosen
so that the expected value is the same for any other choice consistent with B.6.

**Readings.** Observer at Interlaken, 46.6863° N, 7.8632° E: B.6 gives no location; it matters only
for the height bound H, which is 4810 m there (REF-52). Ground 500 m (eye 501.7 m). "Near ridge at
30°": a ring sector at 1.0–1.1 km whose height makes it appear at exactly 30° from the eye
(`elevation_deg`, README 2.5); its distance is not given by B.6 and does not matter. "The tile …
away is unavailable" is written as a `missing` ring sector: the points of the ray at those distances
have no height (HOR-6). The near end of the missing range is the distance B.6 names, which is the
d_gap of HOR-7; its far end does not change any expected value. Here: 40.0–66.8 km (one zoom-10 tile
at 46.7° N is 26.8 km wide, Appendix C.2).

**Catches.**

- Any missing point making the azimuth incomplete, without HOR-7's rule "upper bound at or below the
  lower bound → complete".
- A missing range replaced by 0 m or flat terrain (passes here, but ref-48 and ref-49 catch it).
- The ray stopped at the gap: still 30° here; ref-49 catches it.
