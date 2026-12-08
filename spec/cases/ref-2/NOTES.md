# ref-2

Sun position at Interlaken, 2025-06-21 15:00 UTC+2 (Europe/Zurich, summer time).

**Expected values.** B.1: azimuth 225.4°, apparent elevation 60.6°. Oracle (B.1): two
implementations, commons-suncalc 3.11 and astral 3.2 (NOAA), which agree within 0.02°. Tolerances
are B.1's: azimuth ±0.2°, elevation ±0.1° (the same as DOM-20 and DOM-21). Oracle values: 225.407° /
60.627° (suncalc), 225.424° / 60.624° (astral).

**Catches.**

- The zone's standard offset UTC+1 used in summer (no daylight saving time): azimuth about 245.2°,
  elevation about 52.1°.
- The time read as UTC: azimuth about 259.5°, elevation about 42.3°.
- Azimuth or elevation formula errors at high sun (e.g. an hour angle with the wrong sign: azimuth
  about 134.6°).
