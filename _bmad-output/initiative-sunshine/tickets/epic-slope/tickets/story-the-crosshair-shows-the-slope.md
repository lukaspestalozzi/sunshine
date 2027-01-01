---
id: 1
type: story
title: "The crosshair shows the slope"
parent: epic-slope
covers: [E08-REQ-01, E08-REQ-02, E08-REQ-03, E08-REQ-04, E08-REQ-05, E08-REQ-06, E08-REQ-07, E08-REQ-08, E08-REQ-09, E08-REQ-10, E08-REQ-11, E08-REQ-12, E08-REQ-13, E08-REQ-14]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["3.3"]
refined: true
hitl: false
risk: low
---

# The crosshair shows the slope

## Description

Sunshine says when the sun shines at a place, but not how directly. With this story it also shows how steep the ground at the crosshair is, which way it faces, and at what angle the sun meets it.

**What the user sees.** After the altitude stands the slope, `1708 m · 23° E`. It changes with the altitude while the map moves. The details begin with a new row: `Slope` and `Sun on slope`. The second one is the angle between the sun's rays and the ground: 90° is head-on, 0° grazes it. In shade and at night it says `none`.

**What Q does.** Move the crosshair over a slope that Q knows and compare it with the layer of slope classes on map.geo.admin.ch. Then drag the sun and watch `Sun on slope`.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E08-REQ-01 (OKR-4) — Steepness and direction:** The app shall show the steepness of the ground at the crosshair in whole degrees and the 8-point direction in which it falls, such as `23° E`. (INFO-12, TERR-6)
- **E08-REQ-02 — How it is measured:** The app shall calculate the slope from the heights of zoom 12 around the crosshair, over a distance of about 26 m. (TERR-6)
- **E08-REQ-03 — Right enough:** At 93 % or more of the points in each of the two test areas, the app shall agree with swisstopo's slope map on whether the ground is steeper than 30°. (TERR-6)
- **E08-REQ-04 — Level ground:** IF the steepness rounds to 0°, THEN the app shall show `0°` without a direction. (INFO-12)
- **E08-REQ-05 — Follows the crosshair:** WHILE its tiles are in memory, the app shall change the slope in the same frame as the altitude. (INFO-1, BUDGET-3)
- **E08-REQ-06 — Few tiles:** The app shall need at most the 4 elevation tiles that BUDGET-5 allows for the altitude, slope included.
- **E08-REQ-07 — Loading and unknown:** IF a height it needs is loading or unavailable, THEN the app shall show the slope as `…` or as `unknown`. (PRIN-2, STATE-1)
- **E08-REQ-08 (OKR-1) — Angle of the sun:** WHILE the crosshair is in the sun, the details shall show `Sun on slope`, the angle between the sun's rays and the ground, in whole degrees: 90° is head-on, 0° grazes it.
- **E08-REQ-09 — No sun:** WHILE the crosshair is in shade or it is night, the details shall show `none` for `Sun on slope`.
- **E08-REQ-10 — Not known yet:** WHILE the sun at the crosshair or the slope is not computed yet, the details shall show `…` for `Sun on slope`, and `unknown` IF either is unknown. (PRIN-2, INFO-6)
- **E08-REQ-11 — Never against the headline:** IF the crosshair is in the sun and the calculated angle is below 0°, THEN the app shall show `0°`.
- **E08-REQ-12 — Follows the time:** WHEN the time, the date or the place changes, the app shall update the angle with the other details, once the horizon of the place is known. (INFO-11, BUDGET-4)
- **E08-REQ-13 — Place:** The app shall show the slope beside the altitude at the crosshair, and slope and `Sun on slope` as the first row of the details.
- **E08-REQ-14 — Readable:** The app shall show both at every text size without cutting text off, and give the slope the accessible name `Slope`. (LOOK-5)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-2 (approved cases), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the altitude's own text, its tiles away from a tile's edge, and the 96 cases from before.
- Not in this story: a word about snow or avalanches, and a map coloured by the sun's angle.

## Verification

"Engines" are Chromium, WebKit and Firefox.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E08-REQ-01, E08-REQ-02 | Planes of a known steepness that fall in each of the eight directions, in the north and in the south; a pinned place, calculated on its own in Python | Steepness within 0.1°, the right direction | Unit tests; engines show the pinned place |
| E08-REQ-03, INV-2 | Cases `ref-84` and `ref-85` with the 96 from before | All pass | Engines; Android; iPhone |
| E08-REQ-04 | Level ground, 0.4°, 0.6° | `0°`, `0°`, `1°` with a direction | Unit tests; engines show `0°` on the sea |
| E08-REQ-05 | A quick drag over slopes, and the same way slowly | Altitude and slope of a place are the same both times | Engines |
| E08-REQ-06 | A place where four tiles meet, one pixel beside a tile's edge, and inside a tile | 4, 2 and 1 tiles | Unit tests; engines |
| E08-REQ-07 | A tile on its way; a tile that fails; a place whose altitude is known while the tile beside it fails | `…`; `unknown`; `<m> m · unknown` | Unit tests; engines |
| E08-REQ-08, E08-REQ-12 | Suns and slopes with known angles; the time is dragged at a place in the sun | The angle within 0.1°; the details follow | Unit tests; engines |
| E08-REQ-09, E08-REQ-10 | Shade, night, a horizon on its way, unknown heights | `none`, `none`, `…`, `unknown`; `none` at night also without heights | Unit tests; engines |
| E08-REQ-11 | Sun at 5° behind a slope of 30° | `0°` | Unit test |
| E08-REQ-13, E08-REQ-14, INV-6 | All windows and text sizes of the tests before, from a small phone to a wide window | Nothing is cut off or covers anything else; a screen reader hears `Slope 23° E` | Engines; pictures looked at; Android and iPhone read both |
| INV-3, INV-4 | The tests of all stories before | As before | Engines; Android; iPhone |

Verify: open the website at Lauterbrunnen on a winter day, open the details, and drag the sun from morning to evening.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-slope/epic-slope.md, section Requirements
- spec — spec/SPEC.md (TERR-6, LIGHT-4, INFO-9, INFO-12)
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/15-slope.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-5, AD-8, AD-9)
