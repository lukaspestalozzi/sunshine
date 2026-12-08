# ref-54-shade

**Input (B.6).** B.6's overlay view: a 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells,
about 26 m), centred on the anchor at Interlaken, 46.6863° N, 7.8632° E; anchor's ground 500 m; the
sector of REF-44 (100.0–100.1 km, 80°–100°, 4000 m above the anchor's eye); the plain elsewhere.
Synthetic sun (B.6): azimuth 90°, upper edge 1.80°, used for every cell. "The cell" is the one that
contains the map centre (B.6); its sample point lies within about one cell of the anchor, which
changes the angles involved by less than 0.01°. The sector is far wider than SHADE-3's allowed
sideways offset at 100 km (d · tan 0.125° = 218 m). The case's `[input]` writes B.6's row field by
field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, exact state): the only terrain above a cell's eye is a peak 4000
m higher, 100 km away towards the sun; horizon 1.90° (as ref-44) → shade with the upper edge at
1.80°, sun at 2.00°. Here: upper edge 1.80° → shade.

**Catches.**

- Terrain beyond some distance (e.g. the 20–30 km of a cut computed for higher sun) ignored: sun at
  1.80°.
- The cell's horizon taken from far data offset sideways by more than SHADE-3 allows (it misses a
  narrower peak; not caught with this wide sector).
