# ref-65

The `Sun & shade` overlay at Lauterbrunnen, map centre 46.5935° N, 7.9091° E, map zoom 12, 400 × 850
pt, `Normal`, 2025-12-21 15:00 UTC+1, on the pinned tiles of T-LAU-O.

**Expected values.** At least 99.5 % of the cells have the state that point sunshine gives at their
sample points (OVL-4: at zoom 12 and more). Oracle: consistency within the app, no external oracle.
The point sunshine of each cell is LIGHT-1 at its sample point (with its own horizon of TERR-4 and
TERR-5), evaluated with the sun position that the overlay used (OVL-3).

**Cells.** Every cell is checked; for each, a runner may trace only the two grid azimuths around the
sun's azimuth (README, kind `overlay`). The view has about 85 000 cells; two rays per cell replace a
full point horizon each.

**Catches.**

- An overlay with zoom-12 data near the cells instead of zoom 14 (TERR-4): 0.5–2 % of the cells
  contradict the panel at cliffs.
- Earth curvature ignored in the overlay but not in the point tracer (up to 0.13 % of the cells;
  passes alone).
- Different ground heights (a sample point's ground from another zoom than the zoom 14 of TERR-4) or
  a different sample point than the one the cell reports.
- A sun position per cell, or of another point than the centre of the map view.
