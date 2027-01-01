---
title: "Sunshine"
template: prd
version: 1.6.1
status: draft
created: "2026-12-25"
updated: "2027-01-01"
sources:
  - spec/SPEC.md
  - spec/cases/README.md
---

# Sunshine

## Table of Contents

- [Problem and users](#problem-and-users)
- [OKRs](#okrs): how Q judges the result
- [Scope and non-goals](#scope-and-non-goals)
- [Invariants](#invariants): rules that every epic keeps
- [Shared nouns and seams](#shared-nouns-and-seams)
- [Journeys](#journeys)
- [Capabilities Matrix](#capabilities-matrix)
- [Epic map](#epic-map)
- [Deferred decisions and risks](#deferred-decisions-and-risks)

## Problem and users
<!-- open -->

This plan is for Q, who decides, and for the agents who design and build. It splits the work. What Sunshine does is in [the spec](../../../spec/SPEC.md), and the plan only points there.

Most sun apps give the astronomical sunrise, which assumes a flat horizon. In an Alpine valley the sun may appear hours later. Sunshine traces the real terrain horizon and says when the sun clears it, for one place and as a map of sun and shade.

The users are people who plan trips in the Alps, on foot or on skis. On a ski tour the sun decides two things: how good the snow is, and where it is pleasant to rest ([UJ-1](#journeys)).

Sunshine is a website, an Android app and an iPhone app. All three are built together, feature by feature.

The second purpose is a trial of BMad: does it give a very good product with little work for Q? Q is the only judge.

This is a new build. The earlier apps, which stood on `main` until 29 December 2026, are neither a source nor a baseline.

**What binds, and what guides.** For the look and the operation of the app, the approved design wins: [DESIGN.md](../ux-system-sunshine/DESIGN.md). Draft 0.24 of the spec agrees with it, and is corrected where the two still differ. The spec binds in everything else: the calculations (section 2), what the app can do, honest results (PRIN-2), performance, the limits towards the servers, privacy, and the platform rules.

## OKRs

Q's words: BMad is a good way to develop software when "the outcome is very good, with limited workload for me". Q is the only judge and chose to measure the app in use. There are no scores and no hours to count.

**Objective:** Sunshine gives Q what a ski tour needs, and Q finds BMad worth going on with.

| ID | What Q looks at | Read from |
| --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | E03 for one place, E04 for the whole map |
| OKR-2 | Whether its sun times match what Q sees outside | E03 |
| OKR-3 | How fast the shade appears on the map | E04 |
| OKR-4 | Q's decision after each epic: go on, change something, or stop BMad | E01 |

At the end of each epic, Q gets the OKRs that can be read by then, on Android and in the browser, and takes the decision of OKR-4.

## Scope and non-goals

**In now**

- Everything in the spec, on the website, Android and iPhone (E01 to E07, accepted).

**Next: four epics that Q picked on 31 December 2026**

Q approved their plans on 1 January 2027. The spec gets the rules of each one when it is built.

- The slope at the crosshair (E08), a Swiss winter map with ski routes (E09), saved places (E10) and a dark appearance (E11).

**Never**

- Weather and clouds, sharing, routes, tracks and waypoints of the user, accounts, other languages (1.2 of the spec). Bookmarks and a dark appearance stood here until Q picked E10 and E11.
- Shade from buildings or trees (PRIN-1).
- A judgement of the snow or of the avalanche danger. Sunshine shows the sun, and the user judges.
- A map coloured by the time of first sun. Moving through the day answers the same question.

## Invariants

Q approved these eight. "The app" means Sunshine on each of the three platforms.

- **INV-1 — Honest results:** IF a value is missing or still being computed, THEN the app shall show it as unknown or as loading. (PRIN-2)
- **INV-2 — Approved cases:** On each platform, the app's own calculation code shall pass every approved case in `spec/cases/` within the case's tolerance.
- **INV-3 — Never in the way:** The app shall accept input while a computation or a request runs. (PRIN-3)
- **INV-4 — Free servers:** The app shall stay within the request limits of NETW-3 to NETW-9.
- **INV-5 — Private position:** The app shall send the user's position to no server. (PRIN-5, PRIVACY-2)
- **INV-6 — Usable by everyone:** Every control shall meet LOOK-5 for touch size, contrast and accessible name. On the website, every control shall also meet SITE-4 for the keyboard.
- **INV-7 — One product:** The three platforms shall behave, read and look the same, apart from what the approved design or section 6 of the spec sets per platform. (PRIN-6)
- **INV-8 — Spec wins:** IF a story contradicts a part of the spec that binds, THEN the building agent shall ask Q before it builds that story.

## Shared nouns and seams

| Noun | What it is | States | Record |
| --- | --- | --- | --- |
| Selected location | The point under the crosshair (VIEW-7) | moving, at rest | map camera |
| Selected time | One instant, to the minute (CLOCK-2) | – | app state |
| Selected day | The real timeline from 00:00 to 00:00 (CLOCK-3) | – | derived from the selected time |
| Elevation tile | Ground heights from Mapterhorn (TERR-1) | loading, available, not published, unavailable | apps: tile store; website: browser cache |
| Horizon | The terrain's angle in 1440 directions from one point (TERR-4) | computing, complete, incomplete, none | memory |
| Sunshine state | What the sun does at a point and an instant (LIGHT-1) | sun, shade, unknown | derived |
| Overlay | Sunshine states of the whole map view (OVL-3) | computing, shown, kept | memory |
| Place | A search result or typed coordinates (FIND-4, FIND-6) | – | app storage |
| Setting | A stored choice of the user (CFG-1) | – | app storage |
| Region (apps) | An area downloaded for use without a connection (REG-3) | waiting, downloading, incomplete, paused, complete | app storage |

**Seams**

| Outside system | What crosses | Owner |
| --- | --- | --- |
| OpenTopoMap | map tiles | OpenTopoMap |
| swisstopo | tiles of the Swiss winter map and of the ski routes | swisstopo, with the SAC for the routes |
| Mapterhorn | elevation tiles | Mapterhorn |
| Photon | search text and the rounded map centre out, places back | komoot |
| Browser, Android, iOS | position, time zone, storage, keeping the screen on, background downloads (apps) | the user's device |
| Web host | the website's files | Q |
| App delivery | the Android and iPhone builds that Q installs | Q |

## Journeys
<!-- open -->

**UJ-1 — Plan a ski tour.** Q plans a ski tour and wants to know when the sun reaches which slope.

| Step | What Q gets | Epic |
| --- | --- | --- |
| Goes to the area of the tour and picks the day [ASSUMPTION] | The right map and date | E01, E03, E05 |
| Turns on sun and shade and moves through the day | When the sun reaches each slope, to judge the snow quality | E04 |
| Puts the crosshair on possible resting places | When each place is in the sun | E03 |
| Chooses times and resting places | A plan for the tour | – |

## Capabilities Matrix

OKR-4 is read after every epic. The other OKRs move with the capabilities that answer Q's question.

| ID | Capability | Owning epics | OKRs moved |
| --- | --- | --- | --- |
| CAP-1 | Browse the map and read the height at a point | E01 | OKR-4 |
| CAP-2 | Adjust Sunshine, and see what it does inside | E02 | OKR-4 |
| CAP-3 | Know when the sun shines at a point | E03 | OKR-1, OKR-2, OKR-4 |
| CAP-4 | See sun and shade over the whole map view | E04 | OKR-1, OKR-3, OKR-4 |
| CAP-5 | Find a place by name or coordinates | E05 | OKR-1, OKR-4 |
| CAP-6 | See and centre on one's own position | E06 | OKR-2, OKR-4 |
| CAP-7 | Use an area without a connection (apps) | E07 | OKR-4 |
| CAP-8 | Read the slope at a point, and how directly the sun hits it | E08 | OKR-1, OKR-4 |
| CAP-9 | Plan on the Swiss winter map with ski routes | E09 | OKR-1, OKR-4 |
| CAP-10 | Save places and compare their sun | E10 | OKR-1, OKR-4 |
| CAP-11 | Use Sunshine in the dark | E11 | OKR-4 |

## Epic map

Q approves each epic's plan before it is built, and tries every finished story before the next one starts. A story is finished when it works on all of its platforms.

Q tries a story on one device, and the whole epic on Android and in the browser. Q has no iPhone, so the agents show the iPhone app in pictures and recordings from the simulator. They do the same for each story on the platforms that Q does not try.

E01 comes first, because everything else stands on it. Settings and debug come second, at Q's request, so that every later epic can be inspected while it is built.

### E01: Map and height

- Owns CAP-1. A user opens Sunshine, moves the map, and reads the coordinates and the height under the crosshair.
- Spec: 3.1, 3.2, INFO-1, 2.1, TERR-1 to TERR-3, 2.6, 5, 6.
- Check: all three platforms show the height of a known summit within the bounds of TERR-3.
- Check: on Q's phone, no two frames are more than 100 ms apart while the map is panned, pinched or zoomed by a double tap. If that can't be reached, the phone apps switch to the evaluation's S2 before E02 starts.
- Needs: nothing. It sets up the build, the tests and the delivery for all three platforms.

Saved for this epic:

- The first story puts the map on Q's phone and shows the longest time between two frames, so that the 100 ms are tested before much is built on them.

### E02: Settings and debug

- Owns CAP-2. A user changes how Sunshine shows things, and sees the sources and licences. Q sees in the debug box what Sunshine does inside.
- Spec: 3.9, STATE-4.
- Check: a changed setting takes effect at once and survives a restart, and the debug box counts the elevation tiles of E01.
- Needs: E01.

Saved for this epic:

- A setting or a group of debug lines whose feature does not exist yet comes with the epic of that feature.

### E03: Sun at one place

- Owns CAP-3. A user picks a day and reads when the sun shines at the crosshair, with the terrain counted.
- Spec: TERR-4, TERR-5, 2.3 to 2.5, 3.3, 3.4.
- Check: Interlaken on 21 December 2025 shows the two sun periods of case `ref-60` on all three platforms.
- Needs: E01.

### E04: Sun and shade map

- Owns CAP-4. A user sees which slopes are in the sun, and moves through the day.
- Spec: 3.5, BUDGET-4 to BUDGET-7.
- Check: `Agreement check` (CFG-4) reads at least 99.5 % at zoom 12 on all three platforms, as OVL-4 asks.
- Needs: E02, E03.

### E05: Place search

- Owns CAP-5. A user finds a place by name or coordinates, and the map goes there.
- Spec: 3.7, NETW-7.
- Check: a search for `Oeschinensee` centres the map on the lake.
- Needs: E01.

### E06: My location

- Owns CAP-6. A user sees their position on the map and centres on it.
- Spec: 3.6, ANDROID-2, APPLE-2, SITE-5.
- Check: on a phone, one tap centres the map on the user's position.
- Needs: E01.

### E07: Offline maps

- Owns CAP-7. A user downloads an area on Android or iPhone and uses Sunshine there without a connection.
- Spec: 3.8, ANDROID-3, APPLE-3, 5.3.
- Check: in flight mode, a downloaded area shows the same map, heights, sun periods and overlay as online.
- Needs: E04.

### E08: Slope at the crosshair

- Owns CAP-8. A user reads how steep the ground at the crosshair is, which way it faces, and at what angle the sun meets it.
- Plan: [approved](../tickets/epic-slope/epic-slope.md) by Q on 1 January 2027.
- Check: at 93 % or more of the points in two test areas, the app agrees with swisstopo on what is steeper than 30°.
- Needs: E03.

### E09: Swiss winter map

- Owns CAP-9. A user switches to swisstopo's winter map and lays ski routes over either map.
- Plan: [approved](../tickets/epic-swiss-winter-map/epic-swiss-winter-map.md) by Q on 1 January 2027.
- Check: on Q's phone, the winter map with the ski routes moves without a pause over 100 ms, and a place without data says so.
- Needs: E04, E06, E07.

### E10: My places

- Owns CAP-10. A user saves places under a name and sees the sun periods of all of them for the chosen day.
- Plan: [approved](../tickets/epic-my-places/epic-my-places.md) by Q on 1 January 2027.
- Check: in flight mode, three saved places show the same sun periods as the panel, for any day.
- Needs: E03, E05, E09.

### E11: Dark appearance

- Owns CAP-11. A user looks at every screen and the map in the dark without being dazzled.
- Plan: [approved](../tickets/epic-dark-appearance/epic-dark-appearance.md) by Q on 1 January 2027.
- Check: every screen keeps the contrasts of LOOK-5, and sun and shade differ as clearly as in the light appearance.
- Needs: E04, E07, and E08 to E10 so that their parts get their dark look once.

## Deferred decisions and risks
<!-- open -->

| ID | Question | Settled by | Needed |
| --- | --- | --- | --- |
| OQ-1 | Which stack? **Decided on 25 December 2026:** one web app for all three, in a small native shell on the phones ([decision](../tech-evaluation-stack/tech-evaluation-stack.md#decision)). | Q | done |
| OQ-2 | Where is the website published while the old one still has the address? **Decided on 26 December 2026:** beside the old one under `/sunshine/next/`; once the work is on `main`, it replaces the old one. That was on 29 December 2026: the website now stands at `/sunshine/` ([how](../arch-spine-sunshine/arch-spine-sunshine.md#structural-seed-and-operations)). | Q | done |
| OQ-3 | How does the Android build reach Q's phone, and where are the iPhone pictures made? **Decided on 26 December 2026:** a download link on GitHub; the new app replaces the old one. The iPhone pictures come from the simulator on GitHub's Macs ([how](../arch-spine-sunshine/arch-spine-sunshine.md#structural-seed-and-operations)). | Q | done |

| Risk | What is being done |
| --- | --- |
| The overlay is too slow on one of the platforms, above all in a phone's browser (BUDGET-7) | On a cloud server one moment takes 0.1 to 0.25 s in every language in question, half of BUDGET-4 or less. In the trial on Q's phone it took 0.29 s in the web version, with a limit of 0.5 s. |
| Nobody uses the iPhone app on a real device | Q judges it by pictures and recordings. A person with an iPhone has to try it before a release. |
| iPhone builds need a Mac, and the agents work on Linux | The architect plans builds on hosted Macs (OQ-3). [ASSUMPTION] |
| A free server changes or blocks requests | INV-4 keeps the load low. The tests use the pinned tiles. |
