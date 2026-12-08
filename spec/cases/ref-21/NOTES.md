# ref-21

A synthetic, complete horizon of 10° at every azimuth (no terrain data), Interlaken, 2025-12-21.

**Expected values.** B.3: one sun period, 09:32:52–15:20:40: the upper edge (apparent elevation +
0.266°, DOM-21, DOM-22) is above 10°. Oracle: a scan at 1 s steps gives 09:32:52–15:20:40 (suncalc)
and 09:32:53–15:20:36 (astral), within 4 s. Tolerance ±20 s (B.3). B.3 also notes that evaluation at
10 s steps gives 09:32:55–15:20:35, within the tolerance. B.3 states the zone as UTC+1; the case
uses Interlaken's zone Europe/Zurich (2.1), which has UTC+1 on that date.

**Catches.**

- The sun's centre instead of its upper edge: about 09:35:19–15:18:10, 2.5 min off.
- No refraction: about 09:33:43–15:19:46, about 50 s off.
- State evaluated less often than every 10 s with the boundary put on a sample (PSUN-6), e.g. every
  minute: up to 60 s off.
- "Above" taken as "at or above" makes no measurable difference and passes.
