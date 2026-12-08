# ref-74

**Expected values.** B.10: LV95 2 700 000 / 1 100 000 → 46.04413° N, 8.73050° E (46.044127,
8.730499), ±0.00002°; 0.42 m and 0.16 m from swisstopo's reference (verified: swisstopo). The case
uses the five-decimal values of B.10's headline; the six-decimal values in brackets lie within
0.000003° of them (both readings pass the same implementations, reported).

**Catches.** x and y swapped (northing as y), the polynomial of SRCH-24 with a missing term, the
factor 100 / 36 omitted (results in units of 10 000″), or the inverse computed by iterating the
forward formulas (within tolerance, passes).
