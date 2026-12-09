# ref-11

Interlaken, 2025-09-22, Europe/Zurich (UTC+2).

**Expected values.** B.2: sunrise 07:15, sunset 19:25, UTC+2. Oracle (B.2): timeanddate.com where it
has a value, and two implementations (commons-suncalc 3.11, astral 3.2/NOAA). Events as DOM-23 and
SUN-4 define them, for an observer at sea level without terrain; tolerance ±2 min (B.2, SUN-4). The
runner compares instants, so an event of another day fails even if its clock time is close. Oracle
values: sunrise 07:15; 07:15:36; 07:15:47. Sunset 19:25; 19:26:11; 19:25:47. B.2: the expected
minutes are timeanddate.com's. NOAA's formulas (SUN-1), rounded to the nearest minute (DOM-33),
differ from them by 1 min for the sunrise and sunset, within the tolerance.

**Catches.** UTC+1 used in summer time (06:15), a wrong threshold, and an equation of time with the
wrong sign (about 15 min off in September).
