# ref-21

A synthetic, complete horizon of 10° at every azimuth (no terrain data), Interlaken, 2025-12-21.

**Expected values.** One sun period, 09:32:52–15:20:40: the upper edge (the apparent elevation of
the centre plus 0.266°, SKY-2) is above 10° (LIGHT-1). Oracle: two implementations, by a scan at 1 s
steps: 09:32:52–15:20:40 (suncalc) and 09:32:53–15:20:36 (astral), within 4 s. Tolerance ±20 s.
LIGHT-2 lets each boundary lie 10 s from the state change; an evaluation at 10 s steps gives
09:32:55–15:20:35, within the tolerance. Zone: Europe/Zurich, UTC+1 on that date.

**Catches.**

- The sun's centre instead of its upper edge: about 09:35:19–15:18:10, 2.5 min off.
- No refraction: about 09:33:43–15:19:46, about 50 s off.
- A state evaluated only every minute, with the boundary put on a sample: up to 60 s off (LIGHT-2
  allows 10 s).
- "Above" taken as "at or above" makes no measurable difference and passes.
