# ref-72

**Expected values.** 46°02′38.87″ N, 8°43′49.79″ E gives E 2 699 999.76, N 1 099 999.97 (±0.01 m),
by swisstopo's approximate formulas for WGS84 to LV95, which EARTH-5 names. Oracle: external
(swisstopo, approximate formulas for WGS84 ↔ LV95, December 2016, worked example). swisstopo's
reference point is 2 700 000 / 1 100 000; the result lies 0.24 m and 0.03 m from it. The input is
given in degrees, minutes and seconds as swisstopo states it (README 2.1).

The formulas, with φ and λ the latitude and longitude in decimal degrees:

- φ′ = (3600 · φ − 169 028.66) / 10 000 and λ′ = (3600 · λ − 26 782.5) / 10 000;
- E = 2 600 072.37 + 211 455.93 λ′ − 10 938.51 λ′φ′ − 0.36 λ′φ′² − 44.54 λ′³;
- N = 1 200 147.07 + 308 807.95 φ′ + 3 745.25 λ′² + 76.63 φ′² − 194.56 λ′²φ′ + 119.79 φ′³.

**Catches.**

- λ′ and φ′ swapped, or a missing term of the polynomials: metres to kilometres off.
- The auxiliary values in degrees instead of the units of 10 000 arcseconds.
- Rounding to whole metres before comparing (the display rounds; the conversion must not).
