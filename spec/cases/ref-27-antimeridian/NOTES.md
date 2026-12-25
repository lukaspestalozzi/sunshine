# ref-27-antimeridian

**Expected values.** Analytic, exact: at 46.6863° N, 180.0° E the elevation needs the tiles
12/4095/1445 and 12/0/1445 (x = 4096 · 512 − 0.5: column 511 of tile 4095 and column 0 of tile 0;
TERR-1 interpolates across the 180° meridian, and README 2.4 defines the tile keys). At 179.9999° E,
0.58 px west of the meridian, only 12/4095/1445. The row 1445 is that of ref-27-tiles' first point,
at the same latitude.

**Catches.**

- No wrap-around: column 4096 requested (an invalid tile; Mapterhorn answers 500), or the point
  treated as having no data.
- A longitude of 180° mapped to x = 0 only (the west neighbour 4095 missing).
- Pixel corners instead of centres: at 179.9999° E the tiles 12/4095/1445 and 12/0/1445.
