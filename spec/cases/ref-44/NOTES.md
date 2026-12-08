# ref-44

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 500 m; a sector at 100.0–100.1 km, 80°–100°, 4000 m above the eye;
the plain elsewhere; azimuth 90°. The sector is wide enough that rays of the grid azimuths near 90°,
sampled half a zoom-10 pixel apart (about 26 m), hit it. The case's `[input]` writes B.6's row field
by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic): a peak 4000 m higher than the eye, 100 km away at azimuth 90°,
the only terrain above the eye; horizon at 90°: 1.90°, not the 2.29° of a flat earth (±0.05°).
atan((4000 − 100 000² × 6.83 × 10⁻⁸) / 100 000) = atan(3317.2 / 100 000) = 1.90°.

**Catches.**

- No curvature and no refraction (flat earth): 2.29°.
- Curvature without refraction (k = 0): 1.84°, just outside the tolerance.
- Refraction added to the curvature instead of subtracted (1 + k): about 1.78°.
- Terrain beyond some limit below 150 km ignored (HOR-4): about −0.04° (flat ground only).
