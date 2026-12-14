# ref-13

Interlaken, 2025-10-26, Europe/Zurich: the clocks go back from 03:00 UTC+2 to 02:00 UTC+1, so the
selected day (CLOCK-3) is 25 h long.

**Expected values.** Sunrise 07:02 UTC+1, sunset 17:22 UTC+1. Oracle: timeanddate.com where it has a
value, and two implementations (commons-suncalc 3.11, astral 3.2/NOAA). Events as SKY-3 defines
them, for an observer at sea level without terrain; tolerance ±2 min (SKY-3). The runner compares
instants, so an event of another day fails even if its clock time is close. Oracle values (suncalc;
astral; timeanddate.com has none): sunrise 07:01:58; 07:02:12. Sunset 17:22:32; 17:22:01.

**Catches.** The offset of the day's start (UTC+2) applied to the whole day: sunrise 08:02, sunset
18:22. A day window cut at 24 h after midnight (23:00 local) would still contain both events;
ref-22-fall-back catches it.
