# ref-45

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 500 m; the plain only, at the same height; azimuths 90° and 270°. There the sun's
upper edge crosses 0° on some days of the year (it does so at azimuths of about 55° to 125° and 235°
to 305° at Interlaken), so the sun stands at the expected angle at these azimuths (README 3.7).
README 2.5 defines the fields of the terrain.

**Expected values.** Analytic: the horizon is seen from the ground itself (TERR-4), so on flat
terrain h − h_eye is 0 everywhere, and the terrain at distance d appears at atan(−d × (1 − k) /
(2R)) = −(6.83 × 10⁻⁸ · d) rad. That is largest at the first sample, d = 5 m: −3.4 × 10⁻⁷ rad =
−0.00002°. The case expects 0.0° at both azimuths (±0.01°).

**Catches.**

- An eye 1.7 m above the ground: the angle −(1.7 / d + 6.83 × 10⁻⁸ · d) is largest at d ≈ 4990 m,
  where it is −0.039°. Caught.
- The curvature term with the wrong sign: far terrain seems to rise, to 0.59° at 150 km.
- The horizon taken from the farthest sample instead of the largest angle: −0.59°.
- h_eye not the ground at the observer, for example 0 m: the plain 5 m away appears at 89°.
- A profile whose first sample lies more than about 2.6 km away: below −0.01°.

Not caught:

- A flat earth, and k = 0: the first sample is at 0° to five decimals either way. ref-44 and ref-56
  catch both.
- Where the highest sample lies: any first sample within about 2.6 km passes.
