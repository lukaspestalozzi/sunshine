# ref-44

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 500 m, which is h_eye (TERR-4); a sector at 100.0–100.1 km, 80°–100°, 4000 m above
h_eye; the plain elsewhere; azimuth 90°. The sector is wide enough that the rays of the grid
azimuths near 90° hit it, and 100 m deep, about two zoom-10 pixels there. README 2.5 defines the
fields of the terrain.

**Expected values.** Analytic: a peak 4000 m higher than the observer, 100 km away at azimuth 90°,
is the only terrain above the observer; horizon at 90°: 1.90°, not the 2.29° of a flat earth
(±0.05°). atan((4000 − 100 000² × 6.83 × 10⁻⁸) / 100 000) = atan(3317.2 / 100 000) = 1.90°.

**Catches.**

- No curvature and no refraction (flat earth): 2.29°.
- Curvature without refraction (k = 0): 1.84°, just outside the tolerance.
- Refraction added to the curvature instead of subtracted (1 + k): about 1.78°.
- Terrain beyond some limit below 150 km ignored (TERR-4): 0° (flat ground only).
