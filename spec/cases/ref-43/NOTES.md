# ref-43

**Input (B.6).** Observer at 60.0° N, 7.8632° E; anchor's ground 500 m (B.6's default; eye 501.7 m);
a sector at 5.0–5.1 km, 170°–190°, 1000 m above the eye; the plain elsewhere; azimuth 180°. B.6
places the observer at 60° N, where the sun's centre at azimuth 180° goes down to about 6.6° (21
December): 11.29° there decides the sun's visibility on some days, so HOR-5 requires the profile to
hold it. At Interlaken the sun at azimuth 180° never drops below about 19.9°, and a profile could
record there only that terrain cannot block it. H is 4810 m at 60° N (DOM-25); the horizon is
complete, so H does not enter. The case's `[input]` writes B.6's row field by field (README 2.5,
2.6).

**Expected values.** B.6 (analytic): the only terrain above the eye is a ridge 1000 m higher than
the eye, 5 km away at azimuth 180°; the horizon at 180° is 11.29° (±0.05°). By HOR-3 and DOM-24 with
(1 − k) / (2R) = 6.83 × 10⁻⁸ m⁻¹: atan((1000 − 5000² × 6.83 × 10⁻⁸) / 5000) = atan(998.29 / 5000) =
11.29°. A flat earth gives 11.31°.

**Catches.**

- The direction reversed or measured anticlockwise: the ray at 180° sees flat ground (about −0.04°).
- Distance in degrees or a wrong earth radius: a different angle.
- Not caught: a flat earth (no curvature and refraction term). The tolerance of ±0.05° (B.6, HOR-5)
  cannot separate 11.29° from the flat-earth 11.31°, as B.6 notes. ref-45 catches a flat earth, and
  so does ref-44.
