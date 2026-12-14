# ref-48

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 498.3 m, which is h_eye (TERR-4); a sector at 5–10 km, 80°–100°, at the elevation
angle 2°; missing heights at 20–25 km, 80°–100°: the tile 20 km away is unavailable (a zoom-11 tile:
TERR-4 reads zoom 11 from 6 to 25 km); the plain, at 498.3 m, elsewhere; azimuth 90°. The near end
of the missing range decides the upper bound; its far end changes no expected value. README 2.5
defines the fields of the terrain.

**Expected values.** Analytic: an incomplete horizon, lower bound 2°, upper bound 12.09° (±0.05°).
The lower bound is the sector, which is given as the elevation angle 2° from h_eye. TERR-5: the
upper bound is the largest angle that terrain rising to H could reach where data is missing, (4810 −
498.3 − d² × 6.83 × 10⁻⁸) / d for 20 km ≤ d < 25 km, largest at 20 km (the observer is below H):
atan((4311.7 − 27.3) / 20 000) = 12.09°.

**Catches.**

- Missing data treated as flat or 0 m (TERR-5 gives bounds, not a default): a complete horizon of
  2°.
- The upper bound taken at 150 km instead of the near end of the gap: about 1.1°, below the lower
  bound (the azimuth would wrongly be complete).
- The height bound 8849 m used in the Alps (TERR-5): about 22.6°.

Not caught: an eye 1.7 m above the ground (upper bound 12.087°, 0.005° off). ref-45 and ref-46 catch
it.
