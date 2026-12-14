# ref-47

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 500 m, which is h_eye (TERR-4); a sector at 1.0–1.1 km, 170°–190°, at the elevation
angle 30°; missing heights at 40.0–66.8 km, 170°–190°: the tile 40 km away in that direction is
unavailable (26.8 km, one zoom-10 tile at 46.7° N); the plain elsewhere; azimuth 180°. The near end
of the missing range decides the upper bound; its far end changes no expected value. The sun at
azimuth 180° lies between about 19.9° and 66.8° there in the year, so it reaches 30°. README 2.5
defines the fields of the terrain.

**Expected values.** Analytic: a complete horizon of 30° (±0.05°). The sector's height is h_eye + d
× tan 30° + d² × 6.83 × 10⁻⁸ (README 2.5; 1077.4 m at 1 km), so it appears at exactly 30° from the
ground at the observer (TERR-4). TERR-5: the upper bound is the largest angle that terrain rising to
H could reach where data is missing, atan((4810 − 500 − 40 000² × 6.83 × 10⁻⁸) / 40 000) =
atan(4200.8 / 40 000) = 6.0°. That is at or below the lower bound 30°, so the direction is complete
and its angle is 30°.

**Catches.**

- Any missing point making the azimuth incomplete, without the rule of TERR-5: "A direction is
  complete when its upper bound is at or below its lower bound."
- A missing range replaced by 0 m or flat terrain (passes here, but ref-48 and ref-49 catch it).
- The ray stopped at the gap: still 30° here; ref-49 catches it.
