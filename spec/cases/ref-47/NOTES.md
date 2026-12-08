# ref-47

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 500 m (eye 501.7 m); a sector at 1.0–1.1 km, 170°–190°, at the
elevation angle 30°; missing heights at 40.0–66.8 km, 170°–190°, B.6's "tile 40 km away in that
direction is unavailable" (26.8 km, one zoom-10 tile at 46.7° N); the plain elsewhere; azimuth 180°.
The near end of the missing range is the d_gap of HOR-7; its far end changes no expected value. The
sun at azimuth 180° lies between about 19.9° and 66.8° there in the year, so it reaches 30° (HOR-5).
The case's `[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic): a near ridge at 30° at azimuth 180°; the tile 40 km away in
that direction is unavailable → complete horizon, 30° (±0.05°). By HOR-7 the upper bound is
atan((4810 − 501.7 − 40 000² × 6.83 × 10⁻⁸) / 40 000) ≈ 6.0°, at or below the lower bound 30°,
so the azimuth is complete and its angle exact.

**Catches.**

- Any missing point making the azimuth incomplete, without HOR-7's rule "upper bound at or below the
  lower bound → complete".
- A missing range replaced by 0 m or flat terrain (passes here, but ref-48 and ref-49 catch it).
- The ray stopped at the gap: still 30° here; ref-49 catches it.
