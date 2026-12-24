# Notes for j02-sun-and-shade

96 steps, one launch, at map zoom 12. All sources are in `sun-and-shade-overlay` unless another capability is named.

## Where the set-up and the values come from

| Block | Source |
| --- | --- |
| Terrain (ridge 300 to 400 m south), stated horizon 0°, shade north of the ridge while the panel's own horizon gives sun | `The panel shows sun from the crosshair's own horizon where the overlay cells are in shade` (there at map zoom 14) |
| Points (-40, -60) in shade and (-40, 100) in sun at 12:00 | `Cells north of a ridge are in shade and cells south of it in sun at noon on 21 December` (same points, map zoom 14, other ridge); checked again for this ridge and zoom, below |
| `Computing sun and shade …` on held tiles | `Computing sun and shade … shows and the map stays clear until the first overlay is ready` |
| Unknown everywhere with zoom 14 failing; hatching #A3AAB1 on #EDF0F3 | `Cells are unknown by day where their ground height is unavailable`; `Unknown is hatched at the overlay opacity` |
| Offline, online, 5 s, then known | `The overlay is computed again when the network returns while its cells are unknown` |
| #89A2C0 | `Sun is left clear and shade is tinted Shade at the default opacity of 60 %` |
| Strip: own state with `Off`, the cell's state with the overlay | time-and-sun-information, `With Sun & shade at zoom 11 the strip shows the overlay cell under the crosshair` |
| 02:00 shade everywhere, no notice, no new computation | `Scrubbing to a ready step shows it at once without a notice or a new computation` |
| Pans, seams | `After pans the overlay shows neither gaps nor double tint` |
| Held pan: notice, old overlay moved, new part #FFFFFF | `The previous overlay moves with the map and the newly shown part stays clear` |
| Below map zoom 11 and back | `Zooming out below map zoom 11 removes the overlay and zooming in brings it back` |
| 288 × 5, 48 × 30, 144 × 10 min; sliders | `Detailed has a time step of 5 min`, `The two sliders of the Custom resolution page change the cell size and the time step`, `Fast has a time step of 10 min` |
| Opacity without a computation | `A new overlay opacity tints the shown overlay without a new computation` |
| Kept day | `A kept day of another date is shown again without a new computation` (one other date there, two here) |
| Debug box | settings, `The debug box with every group does not scroll and leaves the crosshair clear`; `Tiles that fail are counted as unavailable for the horizon` for the counting step |
| `Off` | `Switching to Off removes the overlay` |

## The clock S

Launch 1 s; the network's return 6 s; pause 7 s; tape drags 8 and 9 s; pans 10, 11 and 12 s; pinches 13, 14 and 15 s; pause 16 s; pause after the dates 17 s; pause after `Off` 18 s; last drag 19 s. The four counts of computations use these values. S moves by less than 20 s, and only by 1 s while tiles are held, so no held tile times out.

## Not anchored to a scenario

1. #C4D1E0, shade at 30 %: Shade over white as in 6.12, 255 - (255 - c) × 0.3 per channel. The same formula gives the sources' colours at 20 % and 80 % exactly. Used twice.
2. Shade and sun at the check points for this ridge at map zoom 12 and 13. At zoom 12 one pt is 13.1 m, so (-40, -60) is 790 m north and (-40, 100) 1310 m south of Interlaken's latitude; at zoom 13 half that. With the upper edge at about 20° (`ref-53`) the shadow of 1000 m reaches about 2350 m north of Interlaken. All points lie hundreds of metres from an edge. A pan east or west changes nothing, as the ridge runs at every longitude.
3. The strip at 12:00 is sun after the drag 100 pt up: the crosshair is then 1310 m south, beyond the ridge.
4. The drag of (200, 100) pt under held tiles must need new tiles: a zoom 14 tile is 128 pt wide at map zoom 12, so at least one new column is needed, if the app loads no more than NETW-3 allows.
5. No unavailable tiles for the overlay in the debug box: every tile is answered by then. No scenario checks this with the overlay on. The check is weak: a source that the `Tiles` group does not give counts as 0 (step 225), so an empty group passes too.
6. The strip at 12:00 is sun right after the launch, while no elevation tile is answered. The nearest source is time-and-sun-information, `The sun's details are astronomical whatever the terrain`: there every elevation tile fails, here every one is held, and the stated horizon still gives a known headline. A stated horizon reads no terrain (4.3), so nothing is awaited. If the app waits for the ground height all the same, this first check fails.

## Changed or left out

- The resolutions come in the order `Detailed`, `Custom`, `Fast`, and `Detailed` and `Custom` are chosen while the map is at zoom 10. The journey starts with `Fast` stored. Reason: each step waits for the whole day (5.2). A day of `Detailed` at zoom 12 has 32 times the cells of a `Fast` day, one of `Normal` 8 times, and choosing `Custom` starts at the values of `Normal`. So no `Detailed` overlay is drawn, only its strip checked: that the overlay follows the change is not shown for `Detailed`.
- The value of the agreement check cannot be read: no step reads a line of the debug box, except the tile counts (step 225). Only the switch and the box are checked.
- `Off` stopping running work is not shown: the day is complete by then. `The day's work stops when the overlay is switched off` shows it with held tiles. Here `Off` starts no new work after a pan.
- "Scrub across the day" is two long drags, to 02:00 and back to 12:00. Another time of day would need a computed value.

## Cost

About eleven whole days at `Fast` or coarser are computed at the full window. If that is too long, split the journey after the zoom out below 11. The split does not help the two steps named below, which come before it.

## Device steps (4.8)

Every overlay pixel, hatching and scroll check (6.11; 135, 144 to 146, 230, 250, 131). No step needs the emulator only.

## To watch at the first run

- **Real time of the two heaviest steps (5.5)**, both before the first overlay is known:
  1. The first `the held requests to `tiles.mapterhorn.com` are answered`. By the `T-INT-O` row of `SETS.md` a view of this size at map zoom 12 needs about 265 elevation tiles, 54 of them of zoom 14 (which fail here) and 169 of zoom 10. They are drawn, encoded and decoded in this one step, which also computes a whole `Fast` day with unknown cells.
  2. `5 s pass` after the network's return: the tiles of zoom 14 arrive and the whole day is computed again.

  The limit that the definitions set for whole-day steps must cover both; near the minimum of 60 s they may fail on a slow device.
- The pixel at (-60, -60) pt is #FFFFFF during the held pan only if the app draws no overlay beyond the visible area. The point lies 60 pt beyond the previous overlay's edge, 30 pt in the source.
