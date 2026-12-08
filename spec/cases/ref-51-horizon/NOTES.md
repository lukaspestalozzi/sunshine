# ref-51-horizon

**Input (B.6).** Observer at Interlaken, 46.6863° N, 7.8632° E, B.6's default anchor (H = 4810 m
there, REF-52); anchor's ground 2498.3 m (eye 2500 m), otherwise as ref-48, the 2° sector seen from
this eye (an elevation angle is measured from the anchor's eye, B.6); azimuth 90°. The case's
`[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic): eye at 2500 m, otherwise as REF-48 → upper bound 6.51°
(±0.05°): atan((4810 − 2500 − 20 000² × 6.83 × 10⁻⁸) / 20 000) = atan(2282.7 / 20 000) =
6.51°. B.6 states only the upper bound and the state (ref-51-point); the lower bound (2°) is not
stated for REF-51 and is not checked.

**Catches.**

- An upper bound that ignores the eye height (H / d): about 13.5°.
- The bound taken at 150 km: about 0.3°, below the lower bound 2°, so the azimuth would wrongly be
  complete.

Not caught: H − ground instead of H − eye (0.005° off).
