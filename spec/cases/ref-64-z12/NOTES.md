# ref-64-z12

The `Sun & shade` overlay at Interlaken, 2025-12-21 02:00 UTC+1 (the sun's upper edge about −60°),
map zoom 12, 400 × 850 pt, on the pinned tiles of T-INT-O.

**Expected values.** B.7 (analytic, from REF-56; exact): "Every cell with known ground is shade. No
elevation tile is read other than those that SHADE-5 allows." The upper edge at the reference point
is below −3.5° and Interlaken lies where H is 4810 m, so SHADE-5 decides every cell. The tiles
SHADE-5 allows are those of zoom z_v (SHADE-3) that cover the computed area grown on every side by
one cell side and by one pixel of zoom z_v, or the coarser tile that replaces such a tile (ELEV-4);
at map zoom 12, z_v = min(14, ⌊zoom⌋ + 2) = 14. The case checks this as `shade5_tiles_only` (README,
kind `overlay`).

**View (B.7).** "Overlay of the view of REF-58 at map zooms 12 and 17": a 400 × 850 pt map view,
`Normal`, centred on Interlaken, here at map zoom 12. B.7's DEM column says "the zoom-14 tiles of
T-INT-O"; `dem` lists whole sets (TEST-4), so it names T-INT-O, and `shade5_tiles_only` enforces the
zoom-14 restriction.

**Catches.**

- A night step computed like a day step: upwind tiles of zooms 12, 11 and 10 (or zoom-14 tiles
  beyond the area) are read.
- Night cells marked unknown, or the overlay left empty, instead of shade.

Not caught here: a wrong night threshold (any threshold between −60° and 0° passes at 02:00); ref-56
checks the analytic basis of −3.5°.
