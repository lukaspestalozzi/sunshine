# ref-27-antimeridian

**Expected values.** B.4 (analytic, exact): at 46.6863° N, 180.0° E the elevation needs tile columns
4095 and 0 (x = 4096 · 512 − 0.5: column 511 of tile 4095 and column 0 of tile 0, wrapping around
the 180° meridian, DOM-6, DOM-8). At 179.9999° E, 0.58 px west of the antimeridian, column 4095
only.

B.4 states only the tile columns for these points, so `columns` (the set of x of the needed tiles)
is checked, not full keys. The row is the same as for the first point of ref-27-tiles (1445), but
B.4 does not state it.

**Catches.**

- No wrap-around: column 4096 requested (an invalid tile; Mapterhorn answers 500), or the point
  treated as having no data.
- A longitude of 180° mapped to x = 0 only (the west neighbour 4095 missing).
- Pixel corners instead of centres: at 179.9999° E columns 4095 and 0.
