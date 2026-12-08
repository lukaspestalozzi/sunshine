# ref-53

**Expected values.** B.6 (analytic, ±1 cell): a plain at 500 m with an east–west ridge whose crest
is 1000 m above the plain; the sun's upper edge 20° at azimuth 180° → shade on the plain up to 2741
m north of the crest, sun beyond. A cell x m north of the crest has its eye at 501.7 m and sees the
crest at atan((998.3 − x² × 6.83 × 10⁻⁸) / x); this equals 20° at x = 2741 m (SHADE-3, HOR-3).

"±1 cell" is written as `edge_cells = 1`: cells whose sample point lies within one cell side (2 pt,
about 26 m here) of 0 m or 2741 m north of the crest are not checked (README, kind `overlay`).

**Readings.** B.6 gives no map, location, cell size or ridge shape. The case uses a 400 × 850 pt map
at map zoom 12 centred on Interlaken, `Normal`; the ridge is a wall 100 m thick at full height whose
north face (the crest line) runs along the map centre's parallel; the plain fills the rest. The
north half of the view (5.57 km) contains the shadow edge. The synthetic sun is the same for every
cell (SHADE-2's reference point).

**Catches.**

- Terrain sampled only a short way upwind (the cell's own tile, or 1 km): shade stops early.
- Sun direction reversed (shadow cast to the south): sun on the north plain.
- Cells whose state is placed a cell or more away from their sample point.

Not caught (within one cell): no earth curvature and refraction (edge at 2742.8 m), the eye at the
ground without 1.7 m (2746 m).
