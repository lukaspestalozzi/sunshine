# ref-58-overlay

The `Sun & shade` overlay at Interlaken, 2025-12-21 15:00 UTC+1, on the pinned tiles of T-INT-O.

**Expected values.** B.7: the overlay cell at the map centre is shade, exact state, consistent with
REF-60 (as ref-58-point). SHADE-6 lets the overlay differ from the panel within one cell of a shadow
edge; at 15:00 UTC+1 the centre is far from one (see ref-58-point), so the cell must agree.

**Readings.** B.7 gives no map zoom, map size or shade resolution. T-INT-O is defined (B.11) as the
visible area at map zoom 12 and 400 × 850 pt around Interlaken (46.6362–46.7363° N, 7.8289–7.8975°
E, checked), so the case uses that view, with `Normal`, the default resolution (SHADE-15).

**Catches.**

- Terrain beyond the visible area not used (Appendix C.3: a failure mode of other sun-shade maps): a
  rough trace on the pinned tiles puts the peak that hides the sun 4–6 km to the south-west, near or
  beyond the view's western edge (2.6 km from the centre), so it may be lost.
- The overlay computed with the data zoom of the map tiles or zoom 12 near the cell (SHADE-3: z_v =
  14 within 1.5 km of the area).
- The sun position of the wrong reference point or of the wrong instant (SHADE-2).
