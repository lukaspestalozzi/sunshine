# ref-55-shade

**Expected values.** B.6 (analytic, exact state): on a flat plain every cell is sun with the upper
edge at 30° and shade at −10°. The horizon of a flat plain is −0.039° (ref-45), so 30° is above it
and −10° below it (also below −3.5°, SHADE-5). Here: -10.0° → shade.

**Readings.** B.6 gives no map, location, height or sun azimuth; the case uses a 400 × 850 pt map at
map zoom 12 centred on Interlaken, `Normal`, a plain at 500 m and azimuth 180°. The result does not
depend on them.

**Catches.**

- Cells along the area's edges or the last row or column left out or wrongly classed (SHADE-7: every
  cell).
- Self-shadowing: a cell compared against its own ground or eye (shade at 30° on a flat plain).
- A cell whose sample point lies outside the computed terrain (unknown on a plain with data
  everywhere).
