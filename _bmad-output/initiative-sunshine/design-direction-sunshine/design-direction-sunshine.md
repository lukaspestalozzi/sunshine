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

**Q chose C3, the ridge as panel**, on 25 December 2026.

Three lighter versions are on the page `Lighter skyline` of the same canvas, each for phone and web. All of them use OpenTopoMap in colour with a blue shade, thin lines, and plain text for the date, the time and `Now`. The status says how long the sun or the shade lasts.

| Version | The skyline | Panel on the phone |
| --- | --- | --- |
| C1 Fine line | A thin ridge line on white | 32 % of the height |
| C2 Soft | A pale blue ridge, with the sun periods as pale yellow windows | 33 % |
| C3 Ridge as panel | The upper edge of the white panel is the ridge itself, and the sun runs over the map | 23 % on average, 28 % at the highest point of the ridge |

The first sketch of C took about 42 %.

### Ridge as panel, worked out

<!-- open: Q has not approved the screens yet -->

20 screens are on the first page of the canvas. The sun, the ridge and the shade in them are computed for real places and days. The search results, the settings and the regions are samples.

**What the hard cases showed.** The panel stays low. On the phone (390 × 844) it covers this much of the height:

| Place and day | On average | At the highest point |
| --- | --- | --- |
| Kleine Scheidegg, 16 January | 23 % | 28 % |
| Kleine Scheidegg, 21 June | 22 % | 26 %, and the sun's path rises to 37 % |
| Lauterbrunnen, 16 January | 27 % | 32 % |
| Foot of the Eiger's north face, 16 January, no sun | 32 % | 37 % |

**Rules**

- **Width.** The panel shows the time from just before sunrise to just after sunset of the selected day. At night the sun waits at the nearer end. The clock behind the time button reaches every other time.
- **Height.** One scale holds for the ridge and the sun, 3 pt for each degree on the phone. It shrinks on days and in places where either would rise more than 170 pt.
- **Crosshair.** It has a fixed place, 41 % from the top on the phone, so that the panel never reaches it and it never jumps.
- **Controls.** They stand at the top, because the lower edge of the map changes with every place. All notices appear in one place, under the search pill.
- **Text.** The headline says what holds at the selected time and until when. The line below it lists the sun periods of the day and stays the same while the sun is dragged.
- **Loading.** After a move, the old ridge stays, faded and without yellow, until the new one is ready.
- **Unknown.** Without height data the ridge becomes a flat hatched band.

**Where this differs from the spec.** When Q approves the screens, the spec is corrected here:

| Spec | Now | With this design |
| --- | --- | --- |
| INFO-5, INFO-6 | A strip of the whole day moves under a fixed needle, with a progress in per cent | The sun moves along its path. There is no progress; `Computing sun and shade …` shows when a time is not ready |
| INFO-7, INFO-8 | A badge with the state, and a headline with the periods | The headline holds the state, the line below it the periods |
| INFO-9 | `Civil dawn`, `Civil dusk`, `Azimuth`, `Elevation`, `Altitude` | `First light`, `Last light`, `Direction`, `Sun height`; the altitude stands at the crosshair; new is `Sun in total` |
| VIEW-7 | The crosshair is in the centre of the whole map view | At its fixed place above the centre |
| VIEW-10, VIEW-13 | An attribution card at every launch, and a button for it | One line that is always visible; a tap opens the card |
| VIEW-1 | `Settings` and `Search` replace the map everywhere | On wide windows they open beside or over the map |
| OVL-1, STATE-3 | The overlay is `Off` at every launch | It stays as the user left it, and is off at the first launch |

## Open questions

- Q's approval of the screens and of the differences from the spec.
- The map background: the normal map is Q's choice for now, not for good.
- Not drawn: the date and clock dialogs (Android and iPhone use their own), the choices behind the settings, the notices of the location button, tablets (they get the web layout).
