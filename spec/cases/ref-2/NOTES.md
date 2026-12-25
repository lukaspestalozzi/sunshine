# ref-2

Sun position at Interlaken, 2025-06-21 15:00 UTC+2 (Europe/Zurich, summer time).

**Expected values.** Azimuth 225.4°, apparent elevation 60.6°. Oracle: two implementations,
commons-suncalc 3.11 and astral 3.2 (NOAA), which agree within 0.02°: 225.407° / 60.627° (suncalc),
225.424° / 60.624° (astral). Tolerances: azimuth ±0.2°, elevation ±0.1°, those of SKY-1.

**Catches.**

- The zone's standard offset UTC+1 used in summer (no daylight saving time): azimuth about 245.2°,
  elevation about 52.1°.
- The time read as UTC: azimuth about 259.5°, elevation about 42.3°.
- Azimuth or elevation formula errors at high sun (e.g. an hour angle with the wrong sign: azimuth
  about 134.6°).
