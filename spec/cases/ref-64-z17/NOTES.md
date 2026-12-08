# ref-64-z17

The `Sun & shade` overlay at Interlaken, 2025-12-21 02:00 UTC+1 (the sun's upper edge about −60°),
map zoom 17, 400 × 850 pt, on the pinned tiles of T-INT-O.

**Expected values.** B.7 (analytic, from REF-56; exact): every cell with known ground is shade, and
no terrain beyond the visible area's own ground tiles is used (SHADE-5: the upper edge at the
reference point is below −3.5°). The DEM column of B.7 says "the zoom-14 tiles of T-INT-O": at map
zoom 17, z_v = min(14, ⌊zoom⌋ + 2) = 14. `own_area_tiles_only` is defined in the README (kind
`overlay`): every tile read is a zoom-z_v tile of the computed area, grown by one cell (SHADE-1) and
one pixel.

**Readings.** B.7 says "at any zoom". The pinned tiles allow map zoom 12 and more: at zoom 12 the
view is the one T-INT-O was built for; at zoom 11 z_v would be 13, which T-INT-O does not hold, and
the view would be larger than T-INT-O. The case is written for map zoom 12 (ref-64-z12) and the
largest map zoom 17 (ref-64-z17). `dem` names all of T-INT-O, because TEST-4's `dem` lists whole
sets; the expected `own_area_tiles_only` enforces the zoom-14 restriction.

**Catches.**

- A night step computed like a day step: upwind tiles of zooms 12, 11 and 10 (or zoom-14 tiles
  beyond the area) are read.
- Night cells marked unknown, or the overlay left empty, instead of shade.

Not caught here: a wrong night threshold (any threshold between −60° and 0° passes at 02:00); ref-56
checks the analytic basis of −3.5°.
