# ref-55-shade

**Input.** A 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells, about 26 m), centred on the
anchor at Interlaken, 46.6863° N, 7.8632° E; the plain only, at the anchor's ground, 500 m.
Synthetic sun: azimuth 180°, upper edge −10°, used for every cell. Every cell is checked. README 2.5
defines the fields of the terrain.

**Expected values.** Analytic, exact state: with the upper edge at −10° it is night (SKY-4: the
upper edge is at or below 0°), and at night every point is in shade (LIGHT-1). No terrain decides
it. ref-55-sun is the counterpart by day on the same plain.

**Catches.**

- Cells along the area's edges or the last row or column left out or wrongly classed (OVL-3: the
  overlay covers the whole map view).
- Night cells left empty or marked unknown instead of shade.
