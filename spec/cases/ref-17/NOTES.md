# ref-17

Longyearbyen, 78.2232° N, 15.6267° E, 2025-06-21, Europe/Oslo.

**Expected values.** B.2: no civil dawn, sunrise, sunset or civil dusk; the sun is above the horizon
all day; day length 24 h (= 1440 min, the actual length of this 24 h day, SUN-5). B.2's polar cases
are structural: only the presence, absence and order of the events are oracles, not their times (the
two implementations differ by up to 4 min 6 s there). Oracle: two implementations.

**Tolerance.** B.2's polar table gives none. The day length takes SUN-5's own tolerance, ±2 min,
which SUN-5 states for REF-15 to REF-18. SUN-5 also says the day length "MUST equal the day's actual
length" here, which reads as exact; this is reported as a gap. Events and the whole-day class are
compared exactly.

**Catches.**

- An event of another day substituted for an absent one (Appendix C.1: an unbounded search returned
  a "sunrise" months later).
- An estimate in place of an absent event.
- A day length of 0, or one computed as sunset − sunrise, when there are no events.
