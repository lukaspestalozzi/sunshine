# Notes: j01-first-look

S at each point (start 12:00:00): launch 1 s, search 2 s, chosen result 3 s, pinches 4 s and 5 s, drag 6 s, tap 7 s, tape drag 8 s, fling 9 s. `Now` is tapped at 9 s, so it gives 12:00. No other check depends on the seconds.

## Where the set-ups and values come from

| Block | Source |
| --- | --- |
| Launch: Alps overview, zoom 10, hint, `Off` | screens-and-navigation, `The first launch opens the map screen at the start view, …`; idle button: common-states, `A launch starts with the location button idle …`; `12:00`: the default clock |
| Typed coordinates centre the map | map-screen, `A chosen search result changes the selected location`; zoom 13 from 10: place-search, `An entry chosen below map zoom 13 is shown at zoom 13`; so 13 + 1 + 2 = 16; pinches of 1 and 2 levels: map-screen, `A pinch zooms the map in and out` |
| Drag by 103 pt at zoom 16 | map-screen, `A drag changes the selected location` |
| Two sun periods | time-and-sun-information, `The headline gives Interlaken's two sun periods of 21 December` (case `ref-60`) |
| 21 June, `06:04–20:09` | the same file, `A change of date updates the headline without new terrain` |
| The time chip reads 15:00 after the tape drag | time-and-sun-information, `After several changes of time the details belong to the last one` |
| Shade at 15:00 | sun-and-shade-overlay, `The centre cell agrees with the panel at Interlaken at 15:00, …`; 15:00 lies between the periods, 9 and 11 min from their ends |
| `Now`, azimuth 173.5° | time-and-sun-information, `Now returns from another date …`, `The sun line follows the selected time …` |
| Altitude 568 m, sunrise 05:34 | terrain, `The app shows the altitude of Interlaken from the pinned tiles`; time-and-sun-information, `The details are those of the selected day` |
| Row stays while the panel scrolls | the same file, `The row of date, time and Now stays in place …` (there at 200 % text) |
| Zoom limits | map-screen, `A double tap at map zoom 17 …`, `A pinch does not zoom out below map zoom 5`; four pinches out by 3 levels from 17 to 5: offline-regions, `Offline inside a complete region no map tile is blank …` |
| Attribution | map-screen, `After Got it the attribution card is collapsed, …`; screens-and-navigation, `A link of the attribution card opens in the external browser …` |

## Values without a direct anchor

1. The tolerance ±0.0002 on the search pill's numbers. It is the ±0.0002° that map-screen gives a centre after a gesture; the pinch before the drag may move the centre by a fraction of a pt.
2. The tap `103 pt left`, back to 7.8632° E: the mirror of the anchored drag.

## Choices to review

- **Typed coordinates bring the map to Interlaken.** This is not in the outline. A pan there would ask for elevation tiles outside `T-INT`, which fails a scenario on real terrain (4.3). A chosen entry moves the map at once.
- **The drag and the tap happen at Interlaken, not at the start view.** Dragging at the start view would keep zoom-10 and zoom-11 tiles of the synthetic plain, which Interlaken's horizon would then read. The stated horizon at the start view avoids the same thing at the launch: only one zoom-12 tile is fetched there (12/2141/1443), outside `T-INT`.
- **The drag leaves the centre of `T-INT` by 84 m**, against the advice of 7.6. By the box rule of `SETS.md` the box there touches the same tiles: zoom 14 8549–8550, inside 8548–8550; zoom 10 up to 539.97, inside 540. An app that reads more than the box rule allows would fail here.
- **The terrain goes back to a plain before the zooming**, since a pinch at map zoom 5 may move the centre by hundreds of metres. No height or sun period is checked after that.
- The details are collapsed again before the pinches, so that the fingers do not land on the panel.

## Left out

- The details after the tape drag. They are collapsed there, and no scenario gives a value for them at 15:00: `After several changes of time the details belong to the last one` only compares them with a noted text.
- `The attribution card collapses at the next gesture`: after `Got it` the card is collapsed already (VIEW-13), and it is expanded again only at a launch. j06 checks the collapse after its second launch.
- The clock and date dialogs' own checks (`is open at`): steps 95 and 96 operate both dialogs in one step each.
- The visit to the browser is modelled by the app going to the background and returning: step 111 records the address and starts nothing (4.8).

## Device steps

`goes to the background`, `returns to the foreground` (55, 56); `is fully visible` (101). No emulator-only step.

## To watch at the first run

- The four pinches out by 3 levels, from 17 to exactly 5: a pinch that falls short, for example by the platform's touch slop, leaves the zoom above 5. The source ends with the same check after the same pinches.
