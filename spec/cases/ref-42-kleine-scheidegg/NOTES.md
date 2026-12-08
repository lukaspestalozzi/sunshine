# ref-42-kleine-scheidegg

Kleine Scheidegg: the point of REF-29, 46.5853° N, 7.9610° E, with only its four nearest zoom-12
samples supplied; every other pixel holds the sentinel 15 383.5 m (README 3.6), so reading a
wrong pixel fails the case.

**Expected values.** B.5, REF-42 (analytic, from the pinned values): the samples' heights follow
from their colours by DOM-8 (2061.5, 2061.0, 2061.5, 2061.5 m, exact, ELEV-2), and the expected
result is their bilinear interpolation, 2061.31 m (±0.01 m). B.5 gives the fractions east and south,
(0.686, 0.448), ±0.001; they are the weights of the interpolation (DOM-8: the fractional parts of x
and y) and are checked as `fraction_east` and `fraction_south`.

**Catches.**

- Weights swapped between east and south, or 1 − f used instead of f: 2061.43 m.
- B / 256 dropped in decoding: 2061.0 instead of 2061.5 for three samples.
- Pixel corners instead of centres: column 297 is read (rows stay 287–288), which holds the
  sentinel.
