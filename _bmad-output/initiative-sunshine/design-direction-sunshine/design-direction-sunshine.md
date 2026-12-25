---
title: "Sunshine map screen"
template: design-direction
version: 1.0.0
status: draft
created: "2026-12-25"
updated: "2026-12-25"
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
---

# Sunshine map screen

## Table of Contents

- [Context and audience](#context-and-audience)
- [Visual explorations](#visual-explorations)
- [Open questions](#open-questions)

## Context and audience

The map screen of Sunshine on Android, iPhone and the web. The design is made for planning a ski tour at home and checking it outside: when does the sun reach this slope, and where is there a sunny place to rest. `spec/SPEC.md` is a guideline for look and operation; the design that Q approves wins there. The calculations, honest results, performance, privacy and platform rules of the spec stay binding.

Q decided that moving through the day is enough. There is no map of the first sun.

## Visual explorations

**Q chose direction C, the skyline**, on 25 December 2026, with two changes: lighter than the first sketch, which felt "slightly too heavy", and on the normal map in colour for now.

### Three directions

Three directions, each for phone (390 × 844) and web (1280 × 800), are on the canvas [Sunshine map screen directions](https://claude.ai/artifact/Dmqiu3qnmPu2LAep2NXn34) (private to Q). They show the same place and day, 46.5800° N 7.9640° E on 16 January 2027, with sun and shade computed from the elevation tiles by a script for the sketches, not by the app.

| Direction | Choosing the time | Map | Strength | Price |
| --- | --- | --- | --- | --- |
| A Map sheet | A ruler with the whole day, dawn to dusk, and steps of 5 minutes | OpenTopoMap in colour, blue shade, 1 km grid | Every value visible without a tap | The least room for the map on the phone (about 54 % of the height) |
| B Sundial | The sun is pulled along an arc around the crosshair | Grey map, warm sunlight, dark blue shade | The most map; sun and shade are easiest to tell apart; the sun's direction and the time are one control | The dial lies over the map; time runs from right to left, because the morning sun is in the east |
| C Skyline | The sun is moved along its path above the terrain's horizon | Pale map, blue shade | Shows why and when the terrain blocks the sun | The panel takes about 42 % of the phone's height |

New against the spec in all three: the time control shows only the daylight hours and not the whole day; the overlay is on in the sketches (OVL-1 starts it `Off`). C draws the horizon that the app computes anyway (TERR-4) in the sun's direction.

### Lighter skylines

<!-- open: Q has not chosen one yet -->

Three lighter versions are on the first page of the same canvas, each for phone and web. All of them use OpenTopoMap in colour with a blue shade, thin lines, and plain text for the date, the time and `Now`. The status says how long the sun or the shade lasts.

| Version | The skyline | Panel on the phone |
| --- | --- | --- |
| C1 Fine line | A thin ridge line on white | 32 % of the height |
| C2 Soft | A pale blue ridge, with the sun periods as pale yellow windows | 33 % |
| C3 Ridge as panel | The upper edge of the white panel is the ridge itself, and the sun runs over the map | 23 % on average, 28 % at the highest point of the ridge |

The first sketch of C took about 42 %.

Recommendation: C1. It is the calmest, and the ridge and the sun's path stay easy to read on white. C3 shows the most map, but the sun's path crosses the map's own lines, and the edge of the panel changes with every place: in a deep valley or on a summer day it needs much more height. C2 shows the sun periods best and is the heaviest of the three.

## Open questions

- Which of the lighter skylines.
- The map background: the normal map is Q's choice for now, not for good.
- After the choice: all states (computing, offline, unknown, night, below map zoom 11), summer days with their long arc, the first-run hint, the attribution button, tablets and landscape, large text sizes.
