# ref-50-cell-unknown

**Input (B.6).** B.6's overlay view: a 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells,
about 26 m), centred on the anchor at Interlaken, 46.6863° N, 7.8632° E; the terrain of ref-48 (B.6:
"As REF-48"), anchored at the map centre. Synthetic sun (B.6): azimuth 90°, upper edge 5°, used for
every cell. "The cell" is the one that contains the map centre (B.6); its sample point lies within
about one cell of the anchor, which changes the angles involved by less than 0.01°. The case's
`[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, exact state): an overlay cell in the situation of REF-48 (lower
bound 2°, upper bound 12.09° towards the sun at 90°) is unknown with the sun's upper edge at 5.0°
(DOM-26, SHADE-4: "its lower bound, upper bound and height bound are those of HOR-6 and HOR-7").

**Catches.**

- A cell whose missing data upwind is ignored or filled with a default height: sun at 5°.
- An overlay upper bound computed from the area's edge instead of from the cell (a few km closer or
  farther, a different bound; caught when it crosses 5.0°).
