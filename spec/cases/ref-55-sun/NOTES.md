# ref-55-sun

**Input (B.6).** B.6's overlay view: a 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells,
about 26 m), centred on the anchor at Interlaken, 46.6863° N, 7.8632° E; the plain only, at the
anchor's ground, 500 m. Synthetic sun (B.6): azimuth 180°, upper edge 30°, used for every cell.
Every cell is checked. The case's `[input]` writes B.6's row field by field (README 2.5, 2.6).

**Expected values.** B.6 (analytic, exact state): on a flat plain every cell is sun with the upper
edge at 30° and shade at −10°. The horizon of a flat plain is −0.039° (ref-45), so 30° is above it
and −10° below it (also below −3.5°, SHADE-5). Here: 30.0° → sun.

**Catches.**

- Cells along the area's edges or the last row or column left out or wrongly classed (SHADE-7: every
  cell).
- Self-shadowing: a cell compared against its own ground or eye (shade at 30° on a flat plain).
- A cell whose sample point lies outside the computed terrain (unknown on a plain with data
  everywhere).
