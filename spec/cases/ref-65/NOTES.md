# ref-65

The `Sun & shade` overlay at Lauterbrunnen, map centre 46.5935° N, 7.9091° E, map zoom 12, 400 × 850
pt, `Normal`, 2025-12-21 15:00 UTC+1, on the pinned tiles of T-LAU-O.

**Expected values.** B.7: at least 99.5 % of the cells have the state that point sunshine gives at
their sample points (SHADE-6: map zoom 12 or more). Oracle: internal consistency, no external
oracle. The point sunshine of each cell is PSUN-2 at its sample point (with its own horizon of HOR-1
to HOR-8), evaluated with the sun position the cell used (SHADE-2).

**Cells (B.7).** "Every cell is checked; for each, a runner MAY trace only the two grid azimuths
around the sun's azimuth that DOM-25 uses." The view has about 85 000 cells; two rays per cell
replace a full point horizon each (Appendix C.3: about 1.7 s per full point horizon on a phone).

**Catches.**

- An overlay with zoom-12 data near the cells instead of z_v = 14 (Appendix C.3: 0.5–2 % of the
  cells contradict the panel at cliffs).
- Earth curvature ignored in the overlay but not in the point tracer (up to 0.13 % of the cells;
  passes alone).
- Different eyes (sample-point ground from another zoom than HOR-2's) or a different sample point
  than the one the cell reports.
- A sun position per cell or of the wrong reference point.
