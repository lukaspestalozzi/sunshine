# ref-74

**Expected values.** LV95 2 700 000 / 1 100 000 gives 46.04413° N, 8.73050° E, ±0.00002°, by
swisstopo's approximate formulas for LV95 to WGS84. Oracle: external (swisstopo): the result lies
0.42 m and 0.16 m from swisstopo's reference point. The expected values are the five-decimal ones;
unrounded, the formulas give 46.044127, 8.730499.

The formulas, with E and N in metres:

- y = (E − 2 600 000) / 1 000 000 and x = (N − 1 200 000) / 1 000 000;
- λ′ = 2.6779094 + 4.728982 y + 0.791484 yx + 0.1306 yx² − 0.0436 y³;
- φ′ = 16.9023892 + 3.238272 x − 0.270978 y² − 0.002528 x² − 0.0447 y²x − 0.0140 x³;
- longitude = λ′ · 100 / 36 and latitude = φ′ · 100 / 36, in degrees.

**Catches.** x and y swapped (northing as y), a missing term of the polynomials, the factor 100 / 36
omitted (results in units of 10 000″), or the inverse computed by iterating the forward formulas
(within tolerance, passes).
