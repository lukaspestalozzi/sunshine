# ref-12

Interlaken, 2025-03-30, Europe/Zurich: the clocks go forward from 02:00 UTC+1 to 03:00 UTC+2, so the
selected day (DOM-17) is 23 h long.

**Expected values.** B.2: sunrise 07:12 UTC+2, sunset 19:55 UTC+2. Oracle (B.2): timeanddate.com
where it has a value, and two implementations (commons-suncalc 3.11, astral 3.2/NOAA). Events as
DOM-23 and SUN-4 define them, for an observer at sea level without terrain; tolerance ±2 min (B.2,
SUN-4). The runner compares instants, so an event of another day fails even if its clock time is
close. Oracle values (two implementations; timeanddate.com has none): sunrise 07:11:45; 07:11:55.
Sunset 19:55:12; 19:54:46.

**Catches.**

- The offset of the day's start (UTC+1) applied to the whole day: sunrise 06:12, sunset 18:55.
- A day window of 24 h from midnight (DOM-17 makes it 23 h): no effect on these events, but
  ref-22-spring-forward catches it.
