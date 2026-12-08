# ref-10

Interlaken, 2025-03-20, Europe/Zurich (UTC+1).

**Expected values.** B.2: sunrise 06:31, sunset 18:41, UTC+1. Oracle (B.2): timeanddate.com where it
has a value, and two implementations (commons-suncalc 3.11, astral 3.2/NOAA). Events as DOM-23 and
SUN-4 define them, for an observer at sea level without terrain; tolerance ±2 min (B.2, SUN-4). The
runner compares instants, so an event of another day fails even if its clock time is close. Oracle
values: sunrise 06:31; 06:31:31; 06:31:37. Sunset 18:41; 18:41:34; 18:41:03. B.2 gives no civil
twilight for this date, so none is checked.

**Catches.** A wrong threshold (0° instead of −0.833°: about 5 min off), UTC times, and a
declination or equation-of-time error near the equinox, where the sun's declination changes fastest.
