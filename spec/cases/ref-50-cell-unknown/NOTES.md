# ref-50-cell-unknown

**Input.** A 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells, about 26 m), centred on the
anchor at Interlaken, 46.6863° N, 7.8632° E; the terrain of ref-48, anchored at the map centre.
Synthetic sun: azimuth 90°, upper edge 5°, used for every cell. "The cell" is the one that contains
the map centre; its sample point lies within about one cell of the anchor, which changes the angles
involved by less than 0.01°. README 2.5 defines the fields of the terrain.

**Expected values.** Analytic, exact state: an overlay cell in the situation of ref-48 (lower bound
2°, upper bound 12.09° towards the sun at 90°) is unknown with the sun's upper edge at 5.0°: above
0° and between the bounds (LIGHT-1, by which OVL-3 decides each cell; the bounds are those of
TERR-5).

**Catches.**

- A cell whose missing data towards the sun is ignored or filled with a default height: sun at 5°.
- An overlay upper bound computed from the area's edge instead of from the cell (a few km closer or
  farther, a different bound; caught when it crosses 5.0°).
