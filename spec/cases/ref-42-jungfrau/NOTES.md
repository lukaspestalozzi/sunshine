# ref-42-jungfrau

Jungfrau summit: the point of ref-31, 46.53679° N, 7.96258° E, with only its four nearest zoom-12
samples supplied; every other pixel holds the sentinel 15 383.5 m (README 3.6), so reading a wrong
pixel fails the case.

**Expected values.** Analytic, from the pinned values: the samples' heights follow from their
colours by TERR-1 (4142.0, 4150.5, 4150.0, 4154.5 m, exact), and the expected result is their
bilinear interpolation, 4151.53 m (±0.01 m). The fractions east and south, (0.890, 0.442), ±0.001,
are the weights of the interpolation (the fractional parts of x and y of TERR-1) and are checked as
`fraction_east` and `fraction_south`.

**Catches.**

- Weights swapped between east and south: 4151.30 m; 1 − f instead of f: 4147.15 m.
- Nearest-neighbour: 4150.5 m.
- Pixel corners instead of centres: column 306 is read (rows stay 186–187), which holds the
  sentinel.
