# ref-43

**Expected values.** B.6 (analytic): the only terrain above the eye is a ridge 1000 m higher than
the eye, 5 km away at azimuth 180°; the horizon at 180° is 11.29° (±0.05°). By HOR-3 and DOM-24 with
(1 − k) / (2R) = 6.83 × 10⁻⁸ m⁻¹: atan((1000 − 5000² × 6.83 × 10⁻⁸) / 5000) = atan(998.29 / 5000) =
11.29°. A flat earth gives 11.31°.

The terrain is synthetic (README 2.5): B.6 states the situation in words, and the case writes it as
rings around the observer. Readings that B.6 leaves open are listed under "Readings"; each is chosen
so that the expected value is the same for any other choice consistent with B.6.

**Readings.** Observer at 60.0° N, 7.8632° E: B.6 gives no location. At Interlaken (46.69° N) the
sun at azimuth 180° never drops below about 19.9°, so HOR-5 lets a correct profile record there only
that terrain cannot block the sun, and the angle would not be tested. At 60° N the sun's centre at
azimuth 180° goes down to about 6.6° (21 December), so an angle of 11.29° there decides the sun's
visibility on some days, and HOR-5 requires the profile to hold it. The location also gives the
height bound H, 4810 m (35° N to 72° N, 25° W to 35° E, DOM-25); the ring is complete, so H does not
enter. Ground at the observer and elsewhere 500 m (any height gives the same angle, as the rest of
the terrain lies below the eye). The ridge is a ring sector 100 m deep (5000–5100 m) over azimuths
170°–190°: its nearest point decides the angle, and 100 m is wider than half a pixel of the data the
app uses at 5 km.

**Catches.**

- The direction reversed or measured anticlockwise: the ray at 180° sees flat ground (about −0.04°).
- Distance in degrees or a wrong earth radius: a different angle.
- Not caught: a flat earth (no curvature and refraction term). The tolerance of ±0.05° (B.6, HOR-5)
  cannot separate 11.29° from the flat-earth 11.31° (reported). ref-45 catches a flat earth, and so
  does ref-44.
