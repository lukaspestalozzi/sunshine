# ref-9

Interlaken, 2025-12-21, Europe/Zurich (UTC+1).

**Expected values.** Civil dawn 07:35, sunrise 08:10, sunset 16:43, civil dusk 17:19, UTC+1. Oracle:
timeanddate.com where it has a value, and two implementations (commons-suncalc 3.11, astral
3.2/NOAA). Events as SKY-3 defines them, for an observer at sea level without terrain; tolerance ±2
min (SKY-3). The runner compares instants, so an event of another day fails even if its clock time
is close. Oracle values (timeanddate; suncalc; astral): dawn –; 07:35:07; 07:34:36. Sunrise 08:10;
08:10:14; 08:10:32. Sunset 16:43; 16:43:31; 16:42:55. Dusk –; 17:18:39; 17:18:52.

**Catches.**

- Sunrise at 0° geometric: about 08:16; at the upper edge's 0° (−0.266° geometric): about 08:14.
- Times in UTC (07:10).
- Events with the observer's terrain horizon instead of the astronomical one (they are hours later
  in the valley; the sun periods of LIGHT-2 are not the events of SKY-3).
