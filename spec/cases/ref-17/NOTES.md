# ref-17

Longyearbyen, 78.2232° N, 15.6267° E, 2025-06-21, Europe/Oslo.

**Expected values.** No civil dawn, sunrise, sunset or civil dusk; the sun is above the horizon all
day; day length 24 h (= 1440 min, the actual length of this 24 h day, SKY-3). The polar cases
(ref-17 to ref-20) are structural: only the presence, absence and order of the events are oracles,
not their times (the two implementations differ by up to 4 min 6 s there). Oracle: two
implementations.

**Tolerance.** The day length has the tolerance of SKY-3, ±2 min. Events and the whole-day class are
compared exactly.

**Catches.**

- An event of another day substituted for an absent one (an unbounded search returns a "sunrise"
  months later).
- An estimate in place of an absent event.
- A day length of 0, or one computed as sunset − sunrise, when there are no events.
