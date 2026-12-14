# ref-43

**Input.** Observer at 60.0° N, 7.8632° E; the ground at the observer is 500 m, which is h_eye
(TERR-4); a sector at 5.0–5.1 km, 170°–190°, 1000 m above h_eye; the plain elsewhere; azimuth 180°.
The observer stands at 60° N, where the sun's centre at azimuth 180° goes down to about 6.6° (21
December): 11.29° there decides the sun's visibility on some days, so a method that stops where the
sun can never be (TERR-4) must still hold it. At Interlaken the sun at azimuth 180° never drops
below about 19.9°. H is 4810 m at 60° N (TERR-5); the horizon is complete, so H does not enter.
README 2.5 defines the fields of the terrain.

**Expected values.** Analytic: the only terrain above the observer is a ridge 1000 m higher, 5 km
away at azimuth 180°; the horizon at 180° is 11.29° (±0.05°, the tolerance of TERR-4). By TERR-4
with (1 − k) / (2R) = 6.83 × 10⁻⁸ m⁻¹ (EARTH-3): atan((1000 − 5000² × 6.83 × 10⁻⁸) / 5000) =
atan(998.29 / 5000) = 11.29°. A flat earth gives 11.31°. The ridge is given relative to h_eye, so
the angle does not depend on the ground height.

**Catches.**

- The direction reversed or measured anticlockwise: the ray at 180° sees flat ground (0°).
- Distance in degrees or a wrong earth radius: a different angle.

Not caught: a flat earth (no curvature and refraction term). The tolerance of ±0.05° cannot separate
11.29° from the flat-earth 11.31°. ref-44 and ref-56 catch a flat earth.
