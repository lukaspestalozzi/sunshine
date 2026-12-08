# ref-20

Tromsø, 2025-05-17, Europe/Oslo.

**Expected values.** B.2: a sunset before the sunrise on the same day. B.2's polar cases are
structural: only the presence, absence and order of the events are oracles, not their times (the two
implementations differ by up to 4 min 6 s there). The case checks that both events occur within the
selected day, that the (first) sunset precedes the (first) sunrise, and that each lies in the window
B.2 gives: "sunset between 00:03 and 00:08, sunrise between 01:12 and 01:17 (UTC+2)". Suncalc gives
00:07:46 and 01:12:47, astral 00:03:40 and 01:16:16, NOAA's formulas 00:07:24 and 01:12:53: all
inside. The case compares the event rounded to the nearest minute as the app shows it (DOM-33), with both
ends included and each end widened by SUN-4's ±2 min, as B.2 says for these windows (README, kind
`sun-events`): a sun position within DOM-20's tolerance can move NOAA's sunset (00:07:24) past
00:08.

**Catches.**

- Events searched as "sunrise, then the following sunset" (the 00:0x sunset is lost or taken from
  the previous day).
- An event list sorted by kind instead of by time.
- A day window in UTC (it starts at 02:00 local and misses the sunset).
