---
id: 3
type: story
title: "The bottom area is for the sun"
parent: epic-sun-at-one-place
covers: [E03-REQ-24, E03-REQ-25, E03-REQ-39, E03-REQ-40]
okrs: [OKR-1, OKR-4]
invariants: [INV-3, INV-6, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: [2]
refined: true
hitl: false
risk: low
---

# The bottom area is for the sun

## Description

Q tried 0.14.0 and found two things. The bottom area sometimes moves the map and sometimes the sun: only the sun itself and its time take a drag, the ridge takes only taps, and what shows of the map between the ridge and the sun's path moves the map. And the line from the crosshair is always equally long, although it could show how high the sun stands.

**What Q does.** Drag anywhere in the bottom area. Pick a day in June and drag the sun from noon to the evening.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E03-REQ-24 — Drag the sun:** WHEN the user drags the sun, the app shall select the step of 5 minutes that is nearest to it. (INFO-5, CLOCK-4)
- **E03-REQ-25 — Tap on the picture:** WHEN the user taps the upper part of the panel, the app shall select the step nearest to the tapped point. (INFO-5)
- **E03-REQ-39 — Every touch for the time:** WHEN a drag begins or a tap falls anywhere from the sun's path down to the hours, or up to 24 pt around them, the app shall take it for the time and leave the map where it is. (INFO-5, INV-3)
- **E03-REQ-40 — Line as high as the sun:** The app shall draw the sun line the shorter, the higher the sun stands. (INFO-10)

## Invariants & Boundaries

- Binding invariants: INV-3 (never in the way), INV-6 (usable by everyone), INV-8 (spec wins).
- Must not change: above the area, the map answers. A tap on the sun or its time leaves the time as it is.
- Not in this story: the lines and buttons below the hours. A drag there does nothing.

## Verification

"Engines" are Chromium, WebKit and Firefox.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E03-REQ-39, E03-REQ-24 | 21 June, four hours of the day, and at each a drag from 21 pt above the picture, its edge, between path and ridge, the ridge and the hours, that ends over the map | The sun stands under the finger, and the map doesn't move | Engines, in Chromium also with a finger; Android; iPhone, beside the sun |
| E03-REQ-39, SITE-4 | The wheel over the ridge, between ridge and path, and above; a drag above | Nothing; the map zooms; the map moves, and the time stays | Engines |
| E03-REQ-25 | A tap between ridge and path, and a swipe up that begins on the ridge | The step at that point; nothing | Engines |
| E03-REQ-39, SITE-3 | A drag that the system ends, as the way back at the edge of a phone | The time from before | Engines |
| E03-REQ-40 | Interlaken on 21 June at 06:00, 08:00, 10:00, 13:30 and 19:00, on a phone upright, in a wide window and on a phone on its side | 120, 160 and 70 pt at 0°, a ninetieth less with each degree, at least 24 pt | Engines |
| INV-3 | The tests of all stories before | As before | Engines; Android; iPhone |

Tests never send a request to the real servers.
