---
type: epic
title: "My places"
parent: initiative-sunshine
covers: [CAP-10]
okrs: [OKR-1, OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
after: []
refined: false
risk: medium
---

# My places

Draft of 31 December 2026. It binds once Q has approved it.

![The plan's picture](../../ux-system-sunshine/mockups/17-my-places.png)

## Description

So far a user who weighs three resting places has to find each one again and remember its sun times. The tenth epic lets them save places under a name and shows the sun periods of all of them for the chosen day, in one list.

## Outcome

A user saves the resting places of a tour and sees at one look which of them is in the sun, and when.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-1 | How fast Sunshine answers "when does the sun reach this slope?" | Q saves three resting places and compares their sun on the day of the tour | 1, 2 |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q tries both stories from their links | 1, 2 |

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

**Saving**

- **E10-REQ-01 (OKR-1) — Save:** WHILE the search field is empty, the page `Search` shall offer `Save this place`, with the coordinates and the altitude of the crosshair.
- **E10-REQ-02 — Name:** WHEN the user taps `Save this place`, the app shall ask for a name, with the coordinates as the proposal, under the rules for the name of a region. (REG-6)
- **E10-REQ-03 — Exact place:** The app shall save the exact position of the crosshair.
- **E10-REQ-04 — Up to 50:** IF 50 places are saved, THEN the app shall disable `Save this place` and say why.
- **E10-REQ-05 — Kept:** The app shall keep the places across restarts and updates until the user deletes them. (KEEP-1)
- **E10-REQ-06 — Storage fails:** IF a place can't be stored, THEN the app shall say so and keep the name typed.
- **E10-REQ-07 — Never an empty list by mistake:** IF the saved places can't be read, THEN the app shall say so in place of the list. (PRIN-2)

**Finding**

- **E10-REQ-08 — List:** WHILE the search field is empty, the page `Search` shall list the places under `My places`, above `Recent`, the last one saved first until E10-REQ-15 orders them by the sun.
- **E10-REQ-09 (OKR-4) — Go there:** WHEN the user taps a place, the app shall bring exactly this position under the crosshair and close the page. (FIND-7)
- **E10-REQ-10 — Found by typing:** WHEN a typed text matches the name of a saved place, the search shall list it before all other results. (FIND-5)
- **E10-REQ-11 — On the map:** The app shall mark each saved place on the map with a small sign, over sun and shade and under the position dot.
- **E10-REQ-12 — Rename and delete:** The app shall let the user rename a place, and delete it after a question. (REG-6)
- **E10-REQ-13 — Never by accident:** WHEN the user clears the searches in the settings, the app shall keep `My places`. The entry `Clear saved places` shall be called `Clear searches`.

**Comparing**

- **E10-REQ-14 (OKR-1) — Sun of the day:** The app shall show for each place its altitude and its sun periods on the selected day, as text and as a bar over the hours. (LIGHT-2, INFO-8)
- **E10-REQ-15 (OKR-4) — In order of the sun:** The app shall list the places by their first sun of that day, then places without sun, then unknown ones. A place that is still being computed shall keep its position until all are known.
- **E10-REQ-16 — Same answer:** The periods in the list shall be the ones that the panel shows at that place. (INV-1)
- **E10-REQ-17 — Loading and unknown:** The app shall show `…` for a place that is being computed and `unknown` for one whose heights are missing. (PRIN-2)
- **E10-REQ-18 — Computed once:** The app shall keep the complete horizon of each saved place, so that another day needs no request and no connection.
- **E10-REQ-19 — Renewed:** WHEN the app computes the horizon at a saved place anew, or an update changes the calculation, the app shall replace the kept one.
- **E10-REQ-20 — Never in the way:** WHILE horizons of saved places are computed, the horizon and the overlay of the map shall come first, and no piece of the list's work on the main thread shall take longer than 50 ms. (PRIN-3, NETW-4, AD-8)

**Privacy and look**

- **E10-REQ-21 — On the device only:** The app shall send neither names nor positions of saved places to any server. The tiles it requests show the area, as they do for the map. (PRIVACY-2)
- **E10-REQ-22 — Backup:** The phone apps shall keep the places out of the phone's backup. (PRIVACY-3)
- **E10-REQ-23 — Look:** The app shall show the list, the bars and the signs as DESIGN.md gives them, at every text size, and name the bars for screen readers. (LOOK-1 to LOOK-5)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** I save places and find them again | Save three places, close the app, open it and go to each of them | E10-REQ-01, E10-REQ-02, E10-REQ-03, E10-REQ-04, E10-REQ-05, E10-REQ-06, E10-REQ-07, E10-REQ-08, E10-REQ-09, E10-REQ-10, E10-REQ-11, E10-REQ-12, E10-REQ-13, E10-REQ-21, E10-REQ-22, E10-REQ-23 | INV-1, INV-3, INV-5, INV-6, INV-7, INV-8 |
| **2** I compare the sun of my places | Change the date and see the order of the three places change, also in flight mode | E10-REQ-14, E10-REQ-15, E10-REQ-16, E10-REQ-17, E10-REQ-18, E10-REQ-19, E10-REQ-20, E10-REQ-21, E10-REQ-23 | INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8 |

## Done when

- Three places saved on Q's phone show their sun for any day in flight mode.
- The list and the panel agree on every pinned place in the tests.
- Q has tried the epic on Android and in the browser, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: folders, notes, pictures, sharing and import of places.
- Non-goal: routes and tracks (1.2 of the spec).
- Non-goal: a date of its own for the list. It follows the date of the map.
- Touch point: the page `Search` and its shelves get a new kind of entry (AD-10); owner: epic-place-search.
- Touch point: the worker for horizons gets jobs that wait behind the map's own (AD-8); owner: epic-sun-at-one-place.

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/17-my-places.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md

## Notes

- Open question: 3 — Should `My places` go into the phone's backup? a) No (recommended: a saved place can be a home or the place where the user stood, and PRIVACY-3 keeps such data off the servers of Google and Apple. A new phone then starts without them). b) Yes, so that they move to a new phone.
- Decision needed with the plan: 1.2 of the spec and "Never" in the plan lose the word bookmarks, and section 3.7 gets rules for `My places`.
- Decision needed with the plan: the name `My places`. The spec already calls the kept search results "saved places", so that word would mean two things. CFG-1, CFG-2, FIND-3, FIND-5, FIND-8 and the app's texts say `searches` there.
- Decision needed with the plan: AD-10 and the port change. Clearing the searches deletes the whole database today, so `My places` get one of their own. Saving says whether it worked, reading says when it failed, and the places are read at the start without holding up the first frame, because the map shows them.
- Decision needed with the plan: it comes after the winter map, because both change the layers of the map, the port and the storage of the shells.
- Decision needed with the plan: no star button on the map. The panel stays free of buttons, and with the longer coordinate formats the search pill has no room for one on a phone.
- Assumption: A horizon has 1440 directions with two values each, so 50 places take about 0.6 MB. The ground doesn't change, so it serves every day.
- Assumption: A place needs up to 53 elevation tiles once (BUDGET-5), and most of them are there already, because the horizon was computed before the user saved it. Saving keeps that horizon.
- Risk: A browser can delete the website's data, in Safari after some days without a visit. The website can't promise to keep places as long as the apps do. The story checks what the browsers do today.
