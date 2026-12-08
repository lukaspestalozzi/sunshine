# ref-50-cell-unknown

**Expected values.** B.6 (analytic, exact state): an overlay cell in the situation of REF-48 (lower
bound 2°, upper bound 12.09° towards the sun at 90°) is unknown with the sun's upper edge at 5.0°
(DOM-26, SHADE-4: "its lower bound, upper bound and height bound are those of HOR-6 and HOR-7").

**Readings.** The overlay of a 400 × 850 pt map at map zoom 12 centred on Interlaken, `Normal` (2 pt
cells), with the synthetic terrain anchored at the map centre: B.6 names only "an overlay cell"; the
checked cell is the one that contains the map centre. Its sample point lies within about one cell
(26 m) of the anchor, which changes the angles involved by less than 0.01°. The sun is synthetic
(README 2.6). Terrain as ref-48. "The tile … away is unavailable" is written as a `missing` ring
sector: the points of the ray at those distances have no height (HOR-6). The near end of the missing
range is the distance B.6 names, which is the d_gap of HOR-7; its far end does not change any
expected value.

**Catches.**

- A cell whose missing data upwind is ignored or filled with a default height: sun at 5°.
- A cell that is unknown whenever any tile is missing: unknown at 20°.
- An overlay upper bound computed from the area's edge instead of from the cell (a few km closer or
  farther, a different bound; caught when it crosses 5.0°).
