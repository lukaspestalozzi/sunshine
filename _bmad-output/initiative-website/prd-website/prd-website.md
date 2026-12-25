---
title: "Sunshine website"
template: prd
version: 1.5.0
status: draft
created: "2026-12-25"
updated: "2026-12-25"
sources:
  - spec/SPEC.md
  - spec/cases/README.md
---

# Sunshine website

## Table of Contents

- [Problem and users](#problem-and-users)
- [OKRs](#okrs): what the delivery must prove
- [Scope and non-goals](#scope-and-non-goals)
- [Invariants](#invariants): rules that every epic keeps
- [Shared nouns and seams](#shared-nouns-and-seams)
- [Journeys](#journeys)
- [Capabilities Matrix](#capabilities-matrix)
- [Epic map](#epic-map)
- [Deferred decisions and risks](#deferred-decisions-and-risks)

## Problem and users
<!-- open -->

This plan is for Q, who decides, and for the agents who design and build. It splits the work. What the website does is in [the spec](../../../spec/SPEC.md), and the plan only points there.

Most sun apps give the astronomical sunrise, which assumes a flat horizon. In an Alpine valley the sun may appear hours later. Sunshine traces the real terrain horizon and tells hikers when the sun clears it, for one place and as a map of sun and shade.

The users are hikers who plan trips in the Alps. The website is for Q's personal use and is not listed anywhere (SITE-1).

[ASSUMPTION: this is a new build. The earlier apps on `main` are neither a source nor a baseline.]

[ASSUMPTION: the website comes first. The Android app and the iPhone app each get a plan of their own afterwards.]

## OKRs
<!-- open -->

Waits for Q's answer: what this round must prove, and who judges it.

## Scope and non-goals
<!-- open -->

**In now**

- Everything that the spec asks of the website: sections 1 to 5 without the rules marked "(apps)", and section 6.3.

**Later**

- The Android app and the iPhone app, with offline regions (3.8). They start when Q accepts the website. [ASSUMPTION]

**Never** (1.2 of the spec)

- Weather and clouds.
- Sharing, routes, tracks, waypoints and bookmarks.
- Accounts, other languages, a dark appearance.
- Shade from buildings or trees (PRIN-1).

## Invariants
<!-- open -->

Drafted from the spec. Q has not reviewed the selection.

- **INV-1 — Honest results:** IF a value is missing or still being computed, THEN the website shall show it as unknown or as loading. (PRIN-2)
- **INV-2 — Approved cases:** The website's own calculation code shall pass every approved case in `spec/cases/` within the case's tolerance.
- **INV-3 — Never in the way:** The website shall accept input while a computation or a request runs. (PRIN-3)
- **INV-4 — Free servers:** The website shall stay within the request limits of NETW-3 to NETW-9.
- **INV-5 — Private position:** The website shall send the user's position to no server. (PRIN-5, PRIVACY-2)
- **INV-6 — Usable by everyone:** Every control shall meet LOOK-5 for touch size, contrast and accessible name, and SITE-4 for the keyboard.
- **INV-7 — Spec wins:** IF a story needs behaviour that contradicts the spec, THEN the building agent shall ask Q before it builds that behaviour.

## Shared nouns and seams
<!-- open -->

| Noun | What it is | States | Record |
| --- | --- | --- | --- |
| Selected location | The point under the crosshair (VIEW-7) | moving, at rest | map camera |
| Selected time | One instant, to the minute (CLOCK-2) | – | app state |
| Selected day | The real timeline from 00:00 to 00:00 (CLOCK-3) | – | derived from the selected time |
| Elevation tile | Ground heights from Mapterhorn (TERR-1) | loading, available, not published, unavailable | browser cache |
| Horizon | The terrain's angle in 1440 directions from one point (TERR-4) | computing, complete, incomplete, none | memory |
| Sunshine state | What the sun does at a point and an instant (LIGHT-1) | sun, shade, unknown | derived |
| Overlay | Sunshine states of the whole map view (OVL-3) | computing, shown, kept | memory |
| Place | A search result or typed coordinates (FIND-4, FIND-6) | – | site storage |
| Setting | A stored choice of the user (CFG-1) | – | site storage |

**Seams**

| Outside system | What crosses | Owner |
| --- | --- | --- |
| OpenTopoMap | map tiles | OpenTopoMap |
| Mapterhorn | elevation tiles | Mapterhorn |
| Photon | search text and the rounded map centre out, places back | komoot |
| Browser | position, time zone, storage, screen wake lock | the user's device |
| Static web host | the website's files | Q |

## Journeys
<!-- open -->

Waits for Q's own example of a real use.

## Capabilities Matrix
<!-- open -->

| ID | Capability | Owning epics | OKRs moved |
| --- | --- | --- | --- |
| CAP-1 | Browse the map and read the height at a point | E01 | open |
| CAP-2 | Know when the sun shines at a point | E02 | open |
| CAP-3 | See sun and shade over the whole map view | E03 | open |
| CAP-4 | Find a place by name or coordinates | E04 | open |
| CAP-5 | See and centre on one's own position | E05 | open |
| CAP-6 | Adjust the website and see what it is built on | E06 | open |

## Epic map
<!-- open -->

Provisional. Q confirms the split and the order. The settings that belong to one capability come with its epic.

### E01: Map and height

- Owns CAP-1. A hiker opens the website, moves the map, and reads the coordinates and the height under the crosshair.
- Spec: 3.1, 3.2, INFO-1, 2.1, TERR-1 to TERR-3, 2.6, 5.
- Check: the published website shows the height of a known summit within the bounds of TERR-3.
- Needs: nothing. It sets up the build, the tests and the publishing.

### E02: Sun at one place

- Owns CAP-2. A hiker picks a day and reads when the sun shines at the crosshair, with the terrain counted.
- Spec: TERR-4, TERR-5, 2.3 to 2.5, 3.3, 3.4.
- Check: Interlaken on 21 December 2025 shows the two sun periods of case `ref-60`.
- Needs: E01.

### E03: Sun and shade map

- Owns CAP-3. A hiker sees which slopes are in sun, and scrubs through the day.
- Spec: 3.5, BUDGET-4 to BUDGET-7.
- Check: `Agreement check` (CFG-4) reads at least 99.5 % at zoom 12, as OVL-4 asks.
- Needs: E02.

### E04: Place search

- Owns CAP-4. A hiker finds a place by name or coordinates, and the map goes there.
- Spec: 3.7, NETW-7.
- Check: a search for `Oeschinensee` centres the map on the lake.
- Needs: E01.

### E05: My location

- Owns CAP-5. A hiker sees their position on the map and centres on it.
- Spec: 3.6, SITE-5.
- Check: on a phone, one tap centres the map on the hiker's position.
- Needs: E01.

### E06: Settings and About

- Owns CAP-6. A hiker changes how the website shows and computes things, and sees the sources and licences.
- Spec: 3.9, STATE-4.
- Check: a changed setting takes effect at once and survives a reload.
- Needs: the epics whose settings it shows.

## Deferred decisions and risks
<!-- open -->

| ID | Question | Settled by | Needed |
| --- | --- | --- | --- |
| OQ-1 | Do the website and the later apps share the calculation code, or does each have its own? | Q, on the architect's proposal | before E01 is designed |
| OQ-2 | Where is the website published while the old one still occupies the GitHub Pages site? | Q | before the first story of E01 is finished |

| Risk | What is being done |
| --- | --- |
| The overlay is too slow in a phone's browser (BUDGET-7) | E03 starts with a measured trial before its stories are written. [ASSUMPTION] |
| A free server changes or blocks requests | INV-4 keeps the load low. The tests use the pinned tiles. |
