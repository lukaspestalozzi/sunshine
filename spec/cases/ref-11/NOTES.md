# ref-11

Interlaken, 2025-09-22, Europe/Zurich (UTC+2).

**Expected values.** Sunrise 07:15, sunset 19:25, UTC+2. Oracle: timeanddate.com where it has a
value, and two implementations (commons-suncalc 3.11, astral 3.2/NOAA). Events as SKY-3 defines
them, for an observer at sea level without terrain; tolerance ±2 min (SKY-3). The runner compares
instants, so an event of another day fails even if its clock time is close. Oracle values
(timeanddate; suncalc; astral): sunrise 07:15; 07:15:36; 07:15:47. Sunset 19:25; 19:26:11; 19:25:47.
The expected minutes are timeanddate.com's where it gives a value. NOAA's formulas (SKY-1), rounded
to the nearest minute (SPEC 0.2), differ from them by 1 min for the sunrise and sunset, within the
tolerance.

**Catches.** UTC+1 used in summer time (06:15), a wrong threshold, and an equation of time with the
wrong sign (about 15 min off in September).
