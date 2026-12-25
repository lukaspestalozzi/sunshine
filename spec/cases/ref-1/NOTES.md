# ref-1

Sun position at Interlaken, 2025-12-21 12:00 UTC+1 (Europe/Zurich).

**Expected values.** Azimuth 173.5° and elevation 19.7°; the elevation is the apparent elevation of
SKY-2. Oracle: two implementations, commons-suncalc 3.11 and astral 3.2 (NOAA), which agree within
0.02°: 173.488° / 19.664° (suncalc), 173.493° / 19.660° (astral). Tolerances: azimuth ±0.2°,
elevation ±0.1°, those of SKY-1. The geometric elevation is about 19.62°; Sæmundsson's refraction
adds about 0.05°.

**Catches.**

- The time read as 12:00 UTC instead of 12:00 in the zone: azimuth about 188.1°.
- The longitude taken as west (−7.8632°): azimuth about 158.6°.
- Azimuth counted from south or anticlockwise: −6.5° or 186.5°.
- The upper edge (0.266° higher, SKY-2) shown as the elevation: about 19.93°.

Not caught here: a missing refraction (19.62° lies within ±0.1° of 19.7°); ref-3 catches it.
