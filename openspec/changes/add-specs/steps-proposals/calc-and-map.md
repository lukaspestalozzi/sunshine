# Step proposals: calc-and-map

Steps that the scenarios of `map`, `time-selection`, `sun-position`, `elevation`,
`terrain-horizon` and `point-sunshine` use and `openspec/STEPS.md` lacks. Each goes into the
section of the same name in `openspec/STEPS.md`.

## Steps: servers and terrain

- `the elevation tile {string} is answered after {float} s` — Every request for the elevation tile with this key is answered as otherwise arranged for it, but only this long after it was sent, on the simulated clock; other tiles are answered as arranged.

## Steps: what is shown

- `the text of {string} does not contain {string}` — The element's visible text does not contain this text.
- `the sun periods in {string} match {string} within {int} min, ignoring periods and gaps shorter than {int} min` — Reads the periods `<start>–<end>` of the element's visible text (a headline of PSUN-9), each time an instant of the selected day (DOM-17): `HH:mm` at the offset written after it, else at the selected time's offset, and an end `00:00` the next midnight. The expected periods are written the same way, separated by `, `. They match as the field `periods` of the kind `sun-periods` matches (`spec/cases/README.md` 3.4), with `boundary_minutes` the first number and `sliver_minutes` the second. Fails when the text holds no period (`all day`, `none this day`, `…`, `unknown`).

## Steps: drawn states

- `the time tape labels its hour ticks {string}` — The labels of the time tape's hour ticks (TIME-9) over the whole selected day, from the day's start to its end, are these texts in this order, separated by `, ` (e.g. `0, 1, 3, 4`); they are read whether or not they lie inside the window, without moving the tape or changing the selected time.
