# ref-53

**Input (B.6).** Map centre and anchor at 60.0° N, 7.8632° E; anchor's ground and plain 500 m; a
band at n from −100 m to 0 m at 1500 m, whose north edge, the crest, is the map centre's parallel;
B.6's overlay view, a 400 × 850 pt map view at map zoom 12, `Normal`, centred on the anchor.
Synthetic sun (B.6): azimuth 180°, upper edge 20°, used for every cell. At 60° N, 1 pt is 9.54 m
(DOM-5), so a cell (2 pt) is about 19 m and the north half of the view (425 pt) about 4.06 km, which
contains the shadow edge. B.6 places the map at 60° N, where the sun at azimuth 180° reaches 20°
(its noon elevation goes down to about 6.6°); at Interlaken the upper edge at azimuth 180° never
drops below about 20.2°. The case's `[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, ±1 cell): a plain at 500 m with an east–west ridge whose crest
is 1000 m above the plain; the sun's upper edge 20° at azimuth 180° → shade on the plain up to 2741
m north of the crest, sun beyond. A cell x m north of the crest has its eye at 501.7 m and sees the
crest at atan((998.3 − x² × 6.83 × 10⁻⁸) / x); this equals 20° at x = 2741 m (SHADE-3, HOR-3).

"±1 cell" is written as `edge_cells = 1`: cells whose sample point lies within one cell side (2 pt,
about 19 m here) of 0 m or 2741 m north of the crest are not checked (README, kind `overlay`).

**Catches.**

- Terrain sampled only a short way upwind (the cell's own tile, or 1 km): shade stops early.
- Sun direction reversed (shadow cast to the south): sun on the north plain.
- Cells whose state is placed a cell or more away from their sample point.

Not caught (within one cell): no earth curvature and refraction (edge at 2742.8 m), the eye at the
ground without 1.7 m (2746 m).
