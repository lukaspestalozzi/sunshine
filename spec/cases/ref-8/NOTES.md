# ref-8

Interlaken, 2025-06-21, Europe/Zurich (UTC+2).

**Expected values.** Civil dawn 04:55, sunrise 05:34, sunset 21:25, civil dusk 22:06, UTC+2. Oracle:
timeanddate.com where it has a value, and two implementations (commons-suncalc 3.11, astral
3.2/NOAA). Events as SKY-3 defines them, for an observer at sea level without terrain; tolerance ±2
min (SKY-3). The runner compares instants, so an event of another day fails even if its clock time
is close. Oracle values (timeanddate; suncalc; astral): dawn –; 04:55:29; 04:54:53. Sunrise 05:34;
05:35:05; 05:35:09. Sunset 21:25; 21:26:11; 21:25:40. Dusk –; 22:05:33; 22:05:55. The expected
minutes are timeanddate.com's where it gives a value. NOAA's formulas (SKY-1), rounded to the
nearest minute (SPEC 0.2), differ from them by 1 min for the sunrise, sunset and civil dusk, within
the tolerance.

**Catches.**

- Sunrise and sunset at 0° geometric instead of −0.833°: about 05:41 and 21:20.
- At the night threshold (upper edge at 0°, centre −0.266° geometric, SKY-4) instead: about 05:39
  and 21:22.
- Times in UTC (03:34) or with the standard offset UTC+1 all year (04:34).
- Civil twilight at −6° of the apparent instead of the geometric elevation is the same below 0°
  (SKY-2) and passes, as it should.
