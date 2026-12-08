# ref-18

Longyearbyen, 2025-12-21, Europe/Oslo.

**Expected values.** B.2: no events; the sun is below the horizon all day; day length 0 h. B.2's
polar cases are structural: only the presence, absence and order of the events are oracles, not
their times (the two implementations differ by up to 4 min 6 s there). Oracle: two implementations.
The day length takes SUN-5's tolerance, ±2 min, as in ref-17 (SUN-5 says "MUST be 0", which reads as
exact; reported).

**Catches.** A next-year "sunrise" (Appendix C.1: 2026-02-15) shown for this day; a civil dawn
substituted at noon (the sun's centre stays below −6° all day at 78° N in December); whole-day class
`above` from a sign error in the declination.
