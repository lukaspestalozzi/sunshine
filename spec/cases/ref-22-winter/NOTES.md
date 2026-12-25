# ref-22-winter

Europe/Zurich, 2025-12-21: an ordinary winter day.

**Expected values.** Analytic: the selected day, from local midnight to the next local midnight
(CLOCK-3), is 24 h; with 5-min steps that is 288 steps and with 10-min steps 144 steps (CLOCK-4:
every k · s shorter than the day). Exact. REF-22 has three dates; each is one case:
ref-22-spring-forward, ref-22-fall-back, ref-22-winter.

**Catches.**

- A day of 24 h assumed on every date (288 and 144 steps everywhere).
- Steps laid out by wall-clock time (on 2025-03-30: 02:00–02:55 created although it does not exist;
  on 2025-10-26: the repeated hour dropped).
- An off-by-one that includes the next midnight as a step (289 and 145).
- A day window in UTC instead of the zone.
