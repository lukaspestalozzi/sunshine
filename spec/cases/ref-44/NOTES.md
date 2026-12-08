# ref-44

**Expected values.** B.6 (analytic): a peak 4000 m higher than the eye, 100 km away at azimuth 90°,
the only terrain above the eye; horizon at 90°: 1.90°, not the 2.29° of a flat earth (±0.05°).
atan((4000 − 100 000² × 6.83 × 10⁻⁸) / 100 000) = atan(3317.2 / 100 000) = 1.90°.

The terrain is synthetic (README 2.5): B.6 states the situation in words, and the case writes it as
rings around the observer. Readings that B.6 leaves open are listed under "Readings"; each is chosen
so that the expected value is the same for any other choice consistent with B.6.

**Readings.** Observer at Interlaken, 46.6863° N, 7.8632° E: B.6 gives no location; it matters only
for the height bound H, which is 4810 m there (REF-52). Ground 500 m. The peak is a ring sector 100
m deep (100.0–100.1 km) over azimuths 80°–100°: wide enough that rays of the grid azimuths near 90°
and samples half a zoom-10 pixel apart (about 26 m) hit it.

**Catches.**

- No curvature and no refraction (flat earth): 2.29°.
- Curvature without refraction (k = 0): 1.84°, just outside the tolerance.
- Refraction added to the curvature instead of subtracted (1 + k): about 1.78°.
- Terrain beyond some limit below 150 km ignored (HOR-4): about −0.04° (flat ground only).
