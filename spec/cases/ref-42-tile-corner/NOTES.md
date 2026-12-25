# ref-42-tile-corner

Tile corner in the Lauterbrunnen valley: the point of ref-30, 46.55886° N, 7.91016° E, with only its
four nearest zoom-12 samples supplied; every other pixel holds the sentinel 15 383.5 m (README 3.6),
so reading a wrong pixel fails the case.

**Expected values.** Analytic, from the pinned values: the samples' heights follow from their
colours by TERR-1 (1124.0, 1134.0, 1130.5, 1140.0 m, exact), and the expected result is their
bilinear interpolation, 1132.35 m (±0.01 m). The fractions east and south, (0.522, 0.503), ±0.001,
are the weights of the interpolation (the fractional parts of x and y of TERR-1) and are checked as
`fraction_east` and `fraction_south`.

**Catches.**

- Samples across tile borders taken from the wrong tile, or clamped to the edge of the point's own
  tile: pixels that hold the sentinel, or a wrong value.
- Column 512 of tile 2137 instead of column 0 of tile 2138: a pixel that does not exist, or, clamped
  to column 511, a wrong value.
- Pixel corners instead of centres: only tile 2138/1448 would be read, at columns and rows 0–1, of
  which all but (0, 0) hold the sentinel.
- Weights swapped between east and south: 1132.29 m.
