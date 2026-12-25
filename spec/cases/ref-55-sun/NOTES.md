# ref-55-sun

**Input.** A 400 × 850 pt map view at map zoom 12, `Normal` (2 pt cells, about 26 m), centred on the
anchor at Interlaken, 46.6863° N, 7.8632° E; the plain only, at the anchor's ground, 500 m.
Synthetic sun: azimuth 180°, upper edge 30°, used for every cell. Every cell is checked. README 2.5
defines the fields of the terrain.

**Expected values.** Analytic, exact state: the horizon of a flat plain seen from the ground is 0.0°
(ref-45), so an upper edge at 30° is above 0° and above the horizon: every cell is in sun (LIGHT-1).
ref-55-shade is the counterpart at night.

**Catches.**

- Cells along the area's edges or the last row or column left out or wrongly classed (OVL-3: the
  overlay covers the whole map view).
- Self-shadowing: a cell shaded by its own ground (shade at 30° on a flat plain).
- A cell whose sample point lies outside the computed terrain (unknown on a plain with data
  everywhere).
