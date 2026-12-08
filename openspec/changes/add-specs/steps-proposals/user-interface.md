# Step proposals: user-interface

Steps that the capability `user-interface` needs and that `openspec/STEPS.md` lacks. A later merge
moves them into `openspec/STEPS.md`. The two steps of the section `Steps: text fields and links`
are written exactly as the proposals of `location-search-settings` write them, so that the merge
keeps one copy.

## Steps: test seams of the horizon

- `the horizon of every location is a complete {float}° at every azimuth and {float}° in the sectors {string}` —
  As `the horizon of every location is a complete … at every azimuth`, except that at the grid
  azimuths of HOR-1 inside the listed sectors the complete angle is the second value. The sectors
  are written `<from>-<to>` in degrees and separated by `, ` (e.g. `170-175, 195-200`); each runs
  from its first azimuth clockwise to its second, both included.

## Steps: text fields and links

- `the user taps the link {string} in {string}` — Taps the link whose visible text is this text
  inside the element (links inside attribution lines have no test ids, UI-49).
- `the text field {string} is empty` — The text field holds no text; a placeholder it shows does
  not count as text.

## Steps: layout

- `line {int} of {string} has the form {string}` — The element's text, as laid out, has on its line
  of this number, counted from 1, a text that equals this one when each `#` in it stands for any
  one ASCII digit (e.g. `Sunshine ##:##–##:##,`).
- `{string} ends at y {float} pt within {float} pt` — The bottom edge of the element's visible
  bounds in the window (shadows excluded, UI-12) lies at this y.
