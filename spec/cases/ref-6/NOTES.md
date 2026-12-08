# ref-6

Interlaken, 2025-12-21 08:11 UTC+1 (the same instant as ref-4).

**Expected values.** B.1: "the sun is above the horizon: geometric −0.725° ≥ −0.833°, although the
shown elevation is negative". `above_horizon` is DOM-23's threshold "above the horizon" (geometric
elevation of the centre at or above −0.833°). `elevation_below_zero` states that the shown
(apparent, DOM-21) elevation is negative. The tolerance of the geometric elevation is B.1's ±0.1°.
Oracle: geometric −0.725° (suncalc), −0.724° (astral).

**Catches.**

- "Above the horizon" decided by the apparent or shown elevation (≥ 0°): false.
- Decided by the upper edge at 0° (the night threshold of DOM-23): −0.725 + 0.266 = −0.46°, false.
- Decided by the geometric elevation at 0°: false.
- Refraction applied below 0° (elevation about −0.27°) passes `elevation_below_zero`, but ref-4
  catches it.
