# ref-53

**Input.** Map centre and anchor at 60.0° N, 7.8632° E; anchor's ground and plain 500 m; a band at n
from −100 m to 0 m at 1500 m, whose north edge, the crest, is the map centre's parallel; a 400 × 850
pt map view at map zoom 12, `Normal`, centred on the anchor. Synthetic sun: azimuth 180°, upper edge
20°, used for every cell. At 60° N, 1 pt is 9.54 m (EARTH-4), so a cell (2 pt) is about 19 m and the
north half of the view (425 pt) about 4.06 km, which contains the shadow edge. The map stands at 60°
N, where the sun at azimuth 180° reaches 20° (its noon elevation goes down to about 6.6°); at
Interlaken the upper edge at azimuth 180° never drops below about 20.2°. README 2.5 defines the
fields of the terrain.

**Expected values.** Analytic, ±1 cell: a plain at 500 m with an east–west ridge whose crest is 1000
m above the plain; with the sun's upper edge at 20° at azimuth 180° the plain is in shade up to 2741
m north of the crest and in sun beyond. A cell x m north of the crest sees the crest from its own
ground at 500 m (TERR-4), at atan((1000 − x² × 6.83 × 10⁻⁸) / x); this equals 20° at x = 2746 m. The
expected bound of 2741 m is the edge for an eye 1.7 m above the ground; it lies 5 m, a quarter of a
cell, short of the edge seen from the ground.

"±1 cell" is written as `edge_cells = 1`: cells whose sample point lies within one cell side (2 pt,
about 19 m here) of 0 m or 2741 m north of the crest are not checked (README, kind `overlay`). The
edge at 2746 m lies inside that strip, 14 m from its far side; the ±0.05° of TERR-4 moves the edge
by 7.5 m at most.

**Catches.**

- Terrain sampled only a short way towards the sun (the cell's own tile, or 1 km): shade stops
  early.
- Sun direction reversed (shadow cast to the south): sun on the north plain.
- Cells whose state is placed a cell or more away from their sample point.

Not caught (within one cell): no earth curvature and refraction (edge at 2747.5 m); an eye 1.7 m
above the ground (2741.4 m).
