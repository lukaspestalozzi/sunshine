# ref-26

A synthetic tile 0/0/0 of 2 × 2 px (S = 2, README 3.6), heights 0, 10 (top row) and 20, 30 (bottom
row). Its pixel centres lie at 90° W and 90° E, and at ±66.51° latitude.

**Expected values.** Analytic, ±0.01 m. With N = 2, the formulas of TERR-1 give x = (λ + 180) / 360
· 2 − 0.5 and, at the equator, y = 0.5:

- 0° N, 90° W: x = 0, so columns 0 and 1 with weight 0 on column 1; rows 0 and 1 at 0.5 give (0 +
  20) / 2 = 10.0 m.
- 0° N, 45° W: x = 0.25; the rows give 2.5 and 22.5, so 12.5 m.
- 0° N, 0° E: x = 0.5; the rows give 5 and 25, so 15.0 m.

**Catches.**

- Pixel corners instead of centres (no −0.5): y = 1.0 at the equator, so only the bottom row (or a
  row below the tile) is read, e.g. 27.5 m at 45° W.
- Nearest-neighbour instead of bilinear: 0, 10, 20 or 30 m.
- An interpolation that works only with tiles of 512 px (the kind gives S = 2 for this case).

Not caught: rows counted from the bottom (at the equator both rows weigh 0.5).
