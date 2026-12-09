# ref-14

Tokyo, 35.6762° N, 139.6503° E, 2025-06-21; the device's zone is Asia/Tokyo (UTC+9).

**Expected values.** B.2: sunrise 04:26, sunset 19:00, UTC+9. Oracle (B.2): timeanddate.com where it
has a value, and two implementations (commons-suncalc 3.11, astral 3.2/NOAA). Events as DOM-23 and
SUN-4 define them, for an observer at sea level without terrain; tolerance ±2 min (B.2, SUN-4). The
runner compares instants, so an event of another day fails even if its clock time is close. Oracle
values (two implementations): sunrise 04:26:02; 04:26:06. Sunset 19:00:33; 19:00:15. B.2: the
expected minutes are timeanddate.com's. NOAA's formulas (SUN-1), rounded to the nearest minute
(DOM-33), differ from them by 1 min for the sunset, within the tolerance.

**Catches.**

- A day window in UTC: the UTC day 2025-06-21 starts at 09:00 local, so a search in it returns the
  sunrise of 2025-06-22 (04:26 the next day, 24 h off as an instant).
- An hour angle not wrapped for a large east longitude.
- Times converted to Europe/Zurich or to the location's zone by some other rule than the device's
  zone (DOM-15); here both are Asia/Tokyo, so only the first error shows.
