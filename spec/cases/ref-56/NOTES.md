# ref-56

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 4810.3 m, which is h_eye (TERR-4); the plain at −1000 m; azimuth 90°. At 46.69° N
the sun crosses azimuth 90° at elevations between about −33° and 33° in the year, so it stands at
−2.80° there on some days, at night. README 2.5 defines the fields of the terrain.

**Expected values.** Analytic: −2.80° (±0.01°). From the ground at 4810.3 m, terrain at −1000 m at
distance d appears at atan(−(5810.3 / d + 6.83 × 10⁻⁸ · d)). This grows with d up to √(5810.3 / 6.83
× 10⁻⁸) ≈ 292 km, so within 150 km it is largest at 150 km: atan(−(0.03874 + 0.01024)) = −2.804°.
The first sample, 5 m away, lies on the plain, 5810 m below the observer: the anchor's ground ends
at 1 m (README 2.5). "At 150 km" is not checked: the kind does not report where the maximum lies.

At or below 0° it is night (SKY-4), so this angle alone decides no state. It still belongs to the
horizon: angles are interpolated between grid azimuths (TERR-4), and a horizon cut off at 0° is too
high beside a neighbour above 0°. A method that keeps no angle below 0° fails this case (README
3.7). The tolerance, ±0.01°, is tighter than the ±0.05° of TERR-4: the last sample must lie within
555 m of 150 km.

**Catches.**

- Terrain considered only up to some distance below 150 km (e.g. 40 km): about −8.4°.
- Earth curvature missing: about −2.22°. Refraction missing (k = 0): about −2.89°.
- A sample at 5 m that reads the observer's own ground: about 0°.

Not caught: an eye 1.7 m above the ground (−2.805°, 0.001° off).
