# ref-83

**Input.** Observer at Interlaken, 46.6863° N, 7.8632° E (H = 4810 m there, ref-52); the ground at
the observer is 500 m, which is h_eye (TERR-4); the plain at 0 m; missing heights at 3–151 km,
300°–320°: the tiles beyond 3 km to the north-west are unavailable (the range ends past 150 km, so
the ray has no available point beyond the gap). Synthetic sun: azimuth 310°, upper edge −3.3° and
−12°. The state at the observer is checked. README 2.5 defines the fields of the terrain.

The sun stands at both positions: at 46.69° N it crosses azimuth 310° with its upper edge between
−58.8° and −3.08° in the year (highest on 20 June, at about 21:44 UTC+2). It stands at 310.0° with
its upper edge at −3.30° on 2025-06-13 at 21:43:28 UTC+2, and crosses 310° at about −12° in early
May and early August. At this azimuth it is always night.

**Expected values.** Analytic, exact state: both upper edges are at or below 0°, so it is night
(SKY-4) and the state is shade, whatever the horizon. LIGHT-1: a position is "in shade when the
upper edge is at or below 0°, where it is night"; unknown needs an upper edge above 0°. The case
proves that night wins also where the horizon is incomplete.

The horizon at 310° is incomplete, and without the night rule −3.3° would lie between its bounds.
Every available point of the ray lies on the plain at 5 m ≤ d < 3 km and appears at atan(−(500 / d +
6.83 × 10⁻⁸ · d)), which rises with d up to √(500 / 6.83 × 10⁻⁸) ≈ 85.6 km. So the lower bound
(TERR-5) is that of the last sample before 3 km: −9.47° (−9.49° to −9.47°, as that sample lies
within 6.5 m of 3 km). The upper bound is the largest angle that terrain rising to H could reach
where data is missing, largest at the near end of the gap, 3 km (the observer is below H):
atan((4810 − 500 − 0.6) / 3000) = atan(4309.4 / 3000) = 55.2°. So −3.3° lies between the bounds, and
−12° lies below the lower bound.

**Catches.**

- Unknown at night because tiles are missing: an implementation that compares the upper edge with
  the bounds before it asks whether it is night answers unknown at −3.3°.
- A night threshold below −3.3°, such as −3.5°: unknown at −3.3°.
- Unknown wherever the horizon is incomplete, whatever the sun: unknown at both.

Not caught:

- Unknown above 0° on an incomplete horizon: that is the job of ref-50-point.
- Missing data read as flat ground or as 0 m, a ray that stops at its first missing point, a wrong
  bound: at night each of them gives shade. ref-48 to ref-51-point catch them.
- A night threshold between −3.3° and 0°.
