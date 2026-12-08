# ref-20

Tromsø, 2025-05-17, Europe/Oslo.

**Expected values.** B.2: a sunset before the sunrise on the same day. B.2's polar cases are
structural: only the presence, absence and order of the events are oracles, not their times (the two
implementations differ by up to 4 min 6 s there). The case therefore checks that both events occur
within the selected day and that the (first) sunset precedes the (first) sunrise.

B.2 also gives "sunset about 00:04–00:08, sunrise about 01:13–01:16 (UTC+2)". These windows are not
checked: the polar preamble says times are not oracles, B.2 gives no tolerance for them, and the
oracles themselves fall outside them (astral's sunset 00:03:40, suncalc's sunrise 01:12:47).
Reported as a gap.

**Catches.**

- Events searched as "sunrise, then the following sunset" (the 00:0x sunset is lost or taken from
  the previous day).
- An event list sorted by kind instead of by time.
- A day window in UTC (it starts at 02:00 local and misses the sunset).
