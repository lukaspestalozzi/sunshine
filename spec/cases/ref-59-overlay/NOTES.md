# ref-59-overlay

The `Sun & shade` overlay at Interlaken, 2025-12-21 12:00 UTC+1, on the pinned tiles of T-INT-O.

**Expected values.** The overlay cell at the map centre is sun, exact state. Oracle: consistency
with ref-60 (as ref-59-point). OVL-4 lets the overlay differ from the panel within one cell of a
shadow edge; at 12:00 UTC+1 the centre is far from one (see ref-59-point), so the cell must agree.

**View.** The view of ref-58-overlay: a 400 × 850 pt map view at map zoom 12, `Normal`, centred on
the point. T-INT-O is that view's area, 46.6362–46.7363° N, 7.8289–7.8975° E
(`spec/testdata/SETS.md`).

**Catches.**

- Terrain beyond the visible area not used (a failure mode of other sun-shade maps): passes here.
- The overlay computed with the data zoom of the map tiles or with zoom 12 near the cell (TERR-4:
  zoom 14 below 1.5 km).
- The sun position of another point than the centre of the map view, or of the wrong instant
  (OVL-3).
