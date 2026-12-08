# ref-3

Sun position at Interlaken, 2025-12-21 08:20 UTC+1, shortly after sunrise.

**Expected values.** B.1: azimuth 126.1°, apparent elevation 0.9° (geometric 0.53°). Oracle (B.1):
two implementations, commons-suncalc 3.11 and astral 3.2 (NOAA), which agree within 0.02°.
Tolerances are B.1's: azimuth ±0.2°, elevation ±0.1° (the same as DOM-20 and DOM-21). Oracle values:
126.135° / 0.948° (suncalc), 126.140° / 0.948° (astral). DOM-21: with h = 0.53°, R(h) = 1.02 /
tan(0.53 + 10.3 / 5.64) / 60 ≈ 0.41°, so the apparent elevation is about 0.94°. The tolerance of the
geometric elevation is B.1's elevation tolerance (±0.1°, DOM-20).

**Catches.**

- No refraction: the shown elevation 0.53°, 0.37° too low.
- Refraction applied twice (a library that already returns a refracted altitude, plus DOM-21 on
  top): about 1.36°.
- Another refraction model, e.g. a constant 0.57° near the horizon: about 1.10°.
- The upper edge shown instead of the centre: about 1.21°.
