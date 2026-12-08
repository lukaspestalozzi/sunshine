# ref-42-interlaken

Interlaken: the point of REF-28, 46.6863° N, 7.8632° E, with only its four nearest zoom-12 samples
supplied; every other pixel holds the sentinel 15 383.5 m (README 3.6), so reading a wrong pixel
fails the case.

**Expected values.** B.5, REF-42 (analytic, from the pinned values): the samples' heights follow
from their colours by DOM-8 (568.0, 568.0, 568.0, 568.0 m, exact, ELEV-2), and the expected result
is their bilinear interpolation, 568.00 m (±0.01 m). B.5 gives the fractions east and south, (0.960,
0.560), ±0.001; they are the weights of the interpolation (DOM-8: the fractional parts of x and y)
and are checked as `fraction_east` and `fraction_south`.

**Catches.**

- Pixel corners instead of centres: column 239 and row 456 are read, which hold the sentinel.
- Rows counted from the bottom of the tile, or x and y swapped: pixels that hold the sentinel.
- Wrong decoding of #823800.
