# ref-64-z12

The `Sun & shade` overlay at Interlaken, 2025-12-21 02:00 UTC+1 (the sun's upper edge about −60°),
map zoom 12, 400 × 850 pt, `Normal`. `dem` names T-INT-O, the set of this place's overlay, but a
correct implementation reads none of its tiles.

**Expected values.** Analytic, exact: the upper edge at the centre of the map view is far below 0°,
so it is night (SKY-4): every point is in shade (LIGHT-1) and no terrain is read.
`known_cells = "shade"` checks every cell here: no terrain is read, so no cell has a ground height
that was read and found unknown (README, kind `overlay`). `shade5_tiles_only = true` fails the case
if the app requests any elevation tile.

**View.** A 400 × 850 pt map view, `Normal`, centred on Interlaken, here at map zoom 12; ref-64-z17
is the same at map zoom 17.

**Catches.**

- A night step computed like a day step: elevation tiles are read.
- The ground heights of the cells read at night, although nothing needs them.
- Night cells marked unknown, or the overlay left empty, instead of shade.

Not caught here: a wrong night threshold (any threshold between −60° and 0° passes at 02:00). ref-83
catches a threshold below −3.3°.
