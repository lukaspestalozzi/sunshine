# ref-22-spring-forward

Europe/Zurich, 2025-03-30: the day the clocks go forward.

**Expected values.** B.3, REF-22 (analytic): the day window from local midnight to the next local
midnight (DOM-17) is 23 h; with 5-min steps that is 276 steps and with 10-min steps 138 steps
(DOM-19: k · s below the day's length). Exact (B.3). REF-22 gives three dates; each is one case:
ref-22-spring-forward, ref-22-fall-back, ref-22-winter.

**Catches.**

- A day of 24 h assumed on every date (288 and 144 steps everywhere).
- Steps laid out by wall-clock time (on 2025-03-30: 02:00–02:55 created although it does not exist;
  on 2025-10-26: the repeated hour dropped).
- An off-by-one that includes the next midnight as a step (277 and 139).
- A day window in UTC instead of the zone.
