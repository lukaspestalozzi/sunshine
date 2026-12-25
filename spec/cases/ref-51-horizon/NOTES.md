# ref-51-horizon

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 2498.3 m, which is h_eye (TERR-4); otherwise as ref-48, the 2° sector seen from this
height (an elevation angle is measured from h_eye, README 2.5); azimuth 90°.

**Expected values.** Analytic: upper bound atan((4810 − 2498.3 − 20 000² × 6.83 × 10⁻⁸) / 20 000) =
atan(2284.4 / 20 000) = 6.516°, within the ±0.05° of the expected 6.51°. Only the upper bound is
checked here; ref-51-point checks the state.

**Catches.**

- An upper bound that ignores the observer's height (H / d): about 13.5°.
- The bound taken at 150 km: about 0.3°, below the lower bound 2°, so the azimuth would wrongly be
  complete.

Not caught: an eye 1.7 m above the ground (6.511°, 0.005° off).
