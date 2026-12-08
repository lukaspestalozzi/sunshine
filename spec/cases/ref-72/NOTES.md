# ref-72

**Expected values.** B.10: 46°02′38.87″ N, 8°43′49.79″ E → E 2 699 999.76, N 1 099 999.97 (±0.01 m),
by swisstopo's approximate formulas of MAP-10 (verified: swisstopo, approximate formulas for WGS84 ↔
LV95, December 2016, worked example). B.10 adds ±1 m to swisstopo's reference point 2 700 000 / 1
100 000; the ±0.01 m check implies it (0.24 m and 0.03 m off), so it is not checked separately. The
input is given in degrees, minutes and seconds as B.10 states it (README 2.1).

**Catches.**

- λ′ and φ′ swapped, or a missing term of the polynomials: metres to kilometres off.
- The auxiliary values in degrees instead of the 10 000 arcsecond units of MAP-10.
- Rounding to whole metres before comparing (the display rounds; the conversion must not).
