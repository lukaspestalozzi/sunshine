# ref-5

Interlaken, 2025-12-21 02:00 UTC+1: the sun is far below the horizon.

**Expected values.** Azimuth 46.9°, elevation −60.1° (apparent equals geometric below 0°, SKY-2).
Oracle: two implementations, commons-suncalc 3.11 and astral 3.2 (NOAA), which agree within 0.02°:
46.941° / −60.131° (suncalc), 46.951° / −60.127° (astral). Tolerances: azimuth ±0.2°, elevation
±0.1°, those of SKY-1.

**Catches.**

- The time read as UTC: azimuth about 66.3°, elevation about −51.5°.
- Quadrant errors of the azimuth below the horizon (an `atan` instead of `atan2`): 226.9° or 133.1°.
- Elevation clamped at 0° or at −0.833° for night instants.
