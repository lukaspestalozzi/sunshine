# ref-56

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 4810.3 m (eye 4812 m, the extreme B.6 names); the plain at −1000 m;
azimuth 90°. B.6 checks it at azimuth 90°, where the sun reaches −2.80° (HOR-5): at 46.69° N the sun
crosses azimuth 90° at elevations between about −33° and +33° in the year. The case's `[input]`
writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic): the lowest possible horizon, an eye at most 4812 m and ground
at least 1000 m below sea level out to 150 km, is −2.80° at 150 km (±0.01°): −(5812 / d + 6.83 ×
10⁻⁸ · d) grows with d up to √(5812 / 6.83 × 10⁻⁸) ≈ 292 km, so within 150 km it is largest at 150
km: atan(−(0.03875 + 0.01024)) = −2.80°. B.6 adds: "Every horizon of an eye at most 4812 m therefore
lies above −2.9°. Where H is 4810 m (DOM-25), no eye is higher, so an upper edge below −3.5° is
shade wherever the ground is known (SHADE-5)" (tested by ref-64). "At 150 km" is not checked: the
kind does not report where the maximum lies.

**Catches.**

- Terrain considered only up to some distance below 150 km (e.g. 40 km): about −8.4°.
- Earth curvature missing: about −2.22°.
- Rays that stop before 150 km because they assume the horizon cannot rise further, at an azimuth
  where the sun reaches −2.80°.
