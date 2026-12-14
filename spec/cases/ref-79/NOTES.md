# ref-79

**Expected values.** Analytic: `2'700'000, 1'100'000` is LV95 2 700 000 / 1 100 000, which gives
46.04413° N, 8.73050° E (as ref-74); `1170652 2632479` (northing first) and `2’632’479 1’170’652`
(U+2019 as separator) are LV95 2 632 479 / 1 170 652, which gives 46.6863° N, 7.8632° E (as ref-75).
±0.00002°.

**Catches.**

- Easting and northing assigned by position instead of by value (FIND-6: either order; in the area
  of use an easting starts with 2 and a northing with 1): the second text then fails.
- Only `'` U+0027 accepted as group separator, not `’` U+2019 (FIND-6).
- LV95 numbers read as decimal degrees (out of range, so searched as a name).
