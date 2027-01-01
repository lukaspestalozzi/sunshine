---
type: epic
title: "Slope at the crosshair"
parent: initiative-sunshine
covers: [CAP-8]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: []
refined: true
risk: low
---

# Slope at the crosshair

![The plan's picture](../../ux-system-sunshine/mockups/15-slope.png)

## Description

So far Sunshine says when the sun shines at a place, but not how directly. The same sun softens a steep slope that faces it much sooner than a flat one. The eighth epic shows how steep the ground under the crosshair is, which way it faces, and at what angle the sun meets it.

## Outcome

A user who moves the crosshair over a slope reads its steepness and direction at once, and sees how directly the sun hits it at the chosen time.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | Q moves the crosshair over a slope, drags the sun, and reads the angle | 1 |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q tries the story from its links | 1 |

## Invariants

Word for word from the [plan](../../prd-sunshine/prd-sunshine.md#invariants), which owns them.

- **INV-1 — Honest results:** IF a value is missing or still being computed, THEN the app shall show it as unknown or as loading. (PRIN-2)
- **INV-2 — Approved cases:** On each platform, the app's own calculation code shall pass every approved case in `spec/cases/` within the case's tolerance.
- **INV-3 — Never in the way:** The app shall accept input while a computation or a request runs. (PRIN-3)
- **INV-4 — Free servers:** The app shall stay within the request limits of NETW-3 to NETW-9.
- **INV-5 — Private position:** The app shall send the user's position to no server. (PRIN-5, PRIVACY-2)
- **INV-6 — Usable by everyone:** Every control shall meet LOOK-5 for touch size, contrast and accessible name. On the website, every control shall also meet SITE-4 for the keyboard.
- **INV-7 — One product:** The three platforms shall behave, read and look the same, apart from what the approved design or section 6 of the spec sets per platform. (PRIN-6)
- **INV-8 — Spec wins:** IF a story contradicts a part of the spec that binds, THEN the building agent shall ask Q before it builds that story.

## Requirements

The rule in brackets holds the details and binds with them. "The app" means all three platforms.

**The slope**

- **E08-REQ-01 (OKR-4) — Steepness and direction:** The app shall show the steepness of the ground at the crosshair in whole degrees and the 8-point direction in which it falls, such as `23° E`. (INFO-12, TERR-6)
- **E08-REQ-02 — How it is measured:** The app shall calculate the slope from the heights of zoom 12 around the crosshair, over a distance of about 26 m. (TERR-6)
- **E08-REQ-03 — Right enough:** At 93 % or more of the points in each of the two test areas, the app shall agree with swisstopo's slope map on whether the ground is steeper than 30°. (TERR-6)
- **E08-REQ-04 — Level ground:** IF the steepness rounds to 0°, THEN the app shall show `0°` without a direction. (INFO-12)
- **E08-REQ-05 — Follows the crosshair:** WHILE its tiles are in memory, the app shall change the slope in the same frame as the altitude. (INFO-1, BUDGET-3)
- **E08-REQ-06 — Few tiles:** The app shall need at most the 4 elevation tiles that BUDGET-5 allows for the altitude, slope included.
- **E08-REQ-07 — Loading and unknown:** IF a height it needs is loading or unavailable, THEN the app shall show the slope as `…` or as `unknown`. (PRIN-2, STATE-1)

**The sun on it**

- **E08-REQ-08 (OKR-1) — Angle of the sun:** WHILE the crosshair is in the sun, the details shall show `Sun on slope`, the angle between the sun's rays and the ground, in whole degrees: 90° is head-on, 0° grazes it.
- **E08-REQ-09 — No sun:** WHILE the crosshair is in shade or it is night, the details shall show `none` for `Sun on slope`.
- **E08-REQ-10 — Not known yet:** WHILE the sun at the crosshair or the slope is not computed yet, the details shall show `…` for `Sun on slope`, and `unknown` IF either is unknown. (PRIN-2, INFO-6)
- **E08-REQ-11 — Never against the headline:** IF the crosshair is in the sun and the calculated angle is below 0°, THEN the app shall show `0°`.
- **E08-REQ-12 — Follows the time:** WHEN the time, the date or the place changes, the app shall update the angle with the other details, once the horizon of the place is known. (INFO-11, BUDGET-4)

**Look**

- **E08-REQ-13 — Place:** The app shall show the slope beside the altitude at the crosshair, and slope and `Sun on slope` as the first row of the details.
- **E08-REQ-14 — Readable:** The app shall show both at every text size without cutting text off, and give the slope the accessible name `Slope`. (LOOK-5)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** The crosshair shows the slope | Move the crosshair over a known slope and compare it with the slope layer of map.geo.admin.ch; drag the sun and watch the angle | E08-REQ-01, E08-REQ-02, E08-REQ-03, E08-REQ-04, E08-REQ-05, E08-REQ-06, E08-REQ-07, E08-REQ-08, E08-REQ-09, E08-REQ-10, E08-REQ-11, E08-REQ-12, E08-REQ-13, E08-REQ-14 | INV-1, INV-2, INV-3, INV-4, INV-6, INV-7, INV-8 |

## Done when

- The check of E08-REQ-03 passes on all three platforms with pinned tiles and pinned reference values.
- The altitude and the slope of a new place read at most 4 elevation tiles.
- Q has tried the epic on Android and in the browser, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: a judgement of the snow or of the avalanche danger. Sunshine shows angles, and the user judges.
- Non-goal: a map coloured by how directly the sun hits each slope.
- Touch point: the label of the altitude gets wider; owner: epic-map-and-height.
- Touch point: the details get a row, so the panel moves up by one more row; owner: epic-sun-at-one-place.

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/15-slope.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md

## Notes

- Decision: 2027-01-01 — Q approved the plan with its picture ("1a,2b,3a,4a"). The slope stands beside the altitude at the crosshair and in the details, so that it is seen without opening anything.
- Decision: 2027-01-01 — The spec gets a rule for the slope and one for `Sun on slope`, and INFO-9 gets the row. Nothing under "Never" changes.
- Decision: 2027-01-01 — Spec draft 0.27 holds the rules: TERR-6, LIGHT-4, INFO-12 and the row in INFO-9. DESIGN.md holds the look. The version is 0.16.0.
- Decision: 2027-01-01 — In shade and at night `Sun on slope` is `none`, also where the slope is unknown, because no sun meets the ground there whatever it looks like (E08-REQ-09 goes before E08-REQ-10).
- Decision: 2027-01-01 — While altitude and slope are both loading or both unknown, the label at the crosshair shows one `…` or `unknown` for the two. A screen reader hears both.
- Decision: 2027-01-01 — Q tried version 0.16.0 and accepted the story, and with it this epic ("works").
- Assumption: Zoom 12 is the right source. On 31 December 2026 the slopes of one zoom-12 tile each at Lauterbrunnen and at Davos were compared with swisstopo's layer `Slope classes over 30°`. Zoom 12 agreed on "steeper than 30°" at 94.6 % and 94.3 % of the points, zoom 13 at 94.2 % and 94.0 %, zoom 14 at 91.4 % and 91.3 %. So the coarser heights are at least as good here, and they are loaded for the altitude anyway.
- Assumption: The reference values are pinned in two new cases, `ref-84` and `ref-85`, taken once from swisstopo's layer, with one more pinned tile for Davos. So they run on all three platforms like the other cases. The approved cases stay as they are.
- Risk: The value is an average over about 26 m. A small cliff or a gully inside that distance reads less steep than it is. Against a 13 m measurement from the finest heights, half of the points were within 2° and 5 % were 7° to 10° or more off.
- Risk: On a phone on its side the details have little room (112 pt). The story has to show that one more row fits there, or let the details scroll as INFO-3 allows.
