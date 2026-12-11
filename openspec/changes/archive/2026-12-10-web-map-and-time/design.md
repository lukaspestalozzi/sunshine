# Design

## Context

Architecture §3 (map rendering), §4 (clock S and the seams), §5 (test seam), §6 (workers). Decisions
here are those of section 11 of `docs/web-architecture.md`; the text stays there.

## Goals / Non-Goals

**Goals:** the map, time and sun scenarios pass; PSUN and SUN values equal the cases'; REF-60 in the
headline. **Non-Goals:** the Sun & shade overlay (`web-overlay`), search, location and settings
pages (`web-location-search-settings`).

## Decisions

- **Own renderer, no map library** (§0 decision 3): one canvas for tiles, one SVG for marks, own
  camera and gestures. Rejected in §3: MapLibre GL JS 6.22
  (its tile queue, retries and parent-tile stand-ins would not follow NET-5, NET-10, MAP-11).
- **Time and input:** D1 (24-hour clock dialog), D6 (single tap centres after 250 ms of S), D7 (rest
  150 ms after the last wheel event), D8 (a wheel notch is half a level), D24 (tap ≤ 6 pt, fling
  ≥ 300 pt/s), D42 (tape on one canvas), D43 (tape tap and fling), D46 (date field 1900–2199), D47
  (the tape's control is a read-only text field with role `slider`).
- **Network use of the map:** D25 (failed tiles requested again when needed; 404 not again), with D16
  and D17 from `web-calculations`.
- **Layout and drawing:** D18 (attribution card), D23 (last view stored at every rest), D26
  (crosshair stroke 3 pt, C.7 says 2), D27 (panel minimum), D44 (`…` while the camera moves), D45
  (each detail cell one element), D48 (badge fill 1 pt beyond its box), D50 (`Now` with 10 pt
  corners).
- **Gap G3** (injected horizon and unknown ground) and **G1** (MAP-12/WEB-22 notice reading;
  reclassified D by the checkers).
- **Dependency:** none beyond `web-calculations`.

## Risks / Trade-offs

- Open at the last record: the `#map` focus ring is drawn inside the map's bottom edge, under the
  docked panel (a WEB-11 scenario); web-map's, not assigned.
- Conflicts of 4 scenarios with STEPS 6.2 and NET-5 (step 13 answers once, then requests are held
  again) and of 2 with UI-19 and step 75 (the tape cannot be dragged 700 pt on a 368 pt strip) are
  logged, not worked around (PROJ-2).
