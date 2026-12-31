---
type: epic
title: "Dark appearance"
parent: initiative-sunshine
covers: [CAP-11]
okrs: [OKR-4]
invariants: [INV-1, INV-3, INV-6, INV-7, INV-8]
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

# Dark appearance

Draft of 31 December 2026. It binds once Q has approved it.

![The plan's picture](../../ux-system-sunshine/mockups/18-dark.png)

## Description

So far Sunshine is white, which dazzles in a hut or before dawn. The eleventh epic adds a dark appearance for every screen and for the map.

## Outcome

A user who looks at Sunshine in the dark isn't dazzled, and reads sun, shade and unknown as easily as by day.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-4 | Q's decision after the epic: go on, change something, or stop BMad | Q uses the app in a dark room for some minutes | 1 |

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

**The choice**

- **E11-REQ-01 — Setting:** The settings shall offer `Appearance` under `Display` with `Same as device`, `Light` and `Dark`, and `Same as device` as the default. (CFG-1)
- **E11-REQ-02 — At once:** WHEN the user changes the setting, or the device changes its own while `Same as device` is chosen, the app shall change its look at once and leave everything else as it is.
- **E11-REQ-03 — From the first frame:** The app shall start in the right appearance, without a flash of the other one after its first frame. (STATE-4)
- **E11-REQ-04 — The phone around it:** The phone apps shall give the system's bars and the date and time pickers the same appearance.

**Colours**

- **E11-REQ-05 — Same meaning:** Every colour of LOOK-1 shall have a dark value with the same meaning. (LOOK-1)
- **E11-REQ-06 — Sun stays yellow:** The app shall keep Sun as it is, and text and signs on it dark, in both appearances.
- **E11-REQ-07 — Contrast:** Text and controls shall keep the contrasts of LOOK-5 in the dark appearance.
- **E11-REQ-08 — Layers apart:** The app shall set dialogs and cards apart from the page behind them without relying on a shadow.

**The map**

- **E11-REQ-09 — Dimmed map:** WHILE the dark appearance is on, the app shall dim the pictures of either map and of the slopes, keep the ski routes readable, and show every legend in the colours that the map then has. (VIEW-13)
- **E11-REQ-10 (OKR-4) — Sun and shade:** At the default `Overlay opacity`, sun and shade on a white part of the map shall differ in contrast at least as much in the dark appearance as in the light one, and at every other opacity at least 90 % as much. (OVL-5)
- **E11-REQ-11 — Unknown:** Unknown shall stay hatched and distinguishable from sun and shade. (LOOK-3, PRIN-2)
- **E11-REQ-12 — Nothing new to compute:** WHEN the appearance changes, the app shall neither compute the overlay nor request a tile again. (OVL-5)

**All screens**

- **E11-REQ-13 — Complete:** Every page, dialog, notice and the debug box shall have the dark appearance on all three platforms.

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** Sunshine in the dark | Choose `Dark` in a dark room, look at a tour with sun and shade, and open every page | E11-REQ-01, E11-REQ-02, E11-REQ-03, E11-REQ-04, E11-REQ-05, E11-REQ-06, E11-REQ-07, E11-REQ-08, E11-REQ-09, E11-REQ-10, E11-REQ-11, E11-REQ-12, E11-REQ-13 | INV-1, INV-3, INV-6, INV-7, INV-8 |

## Done when

- The automatic contrast check passes on every screen in both appearances.
- The tests' pictures of every screen exist in both appearances, and Q has seen the dark ones.
- Q has tried the epic on Android and in the browser, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: a red night light, and a switch by the time of day. The phone's own schedule does that with `Same as device`.
- Non-goal: a map drawn for the dark. The pictures come from the servers as they are and are only dimmed.
- Touch point: `look.css`, and the colours that the overlay and the position dot have in their own code; owners: epic-sun-and-shade-map and epic-my-location.
- Touch point: both shells for bars, pickers and the launch screen; owner: epic-map-and-height.

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/18-dark.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md

## Notes

- Open question: 4 — What happens to the map in the dark? a) It is dimmed, as in the picture (recommended: it covers most of the screen, so a bright map would undo the rest). b) It keeps its full brightness, and only the panel, the pages and the buttons turn dark.
- Decision needed with the plan: 1.2 of the spec and "Never" in the plan lose the dark appearance, LOOK-1 gets a second column of colours, and CFG-1 gets the setting. In DESIGN.md the map no longer keeps its own colours in the dark.
- Decision needed with the plan: it is the last of the four, so that the new parts of the other three get their dark look once.
- Decision needed with the plan: `Same as device` is the default. A user whose phone is dark sees Sunshine dark after the update.
- Assumption: The shade needs a colour of its own in the dark. Calculated for white ground at 60 % opacity: sun and shade differ by 2.6:1 today. On a map dimmed to 55 % the same blue leaves only 1.4:1, and #0B1C33 gives 2.7:1. The picture uses that value.
- Assumption: The map is dimmed to 55 % of its brightness. Q judges the value on the phone.
- Risk: The launch screen follows the phone, not the setting, because the system draws it before the app runs. Android can be told from version 12 on. On Android 10 and 11, and on an iPhone, a user who chose the other appearance sees the phone's colour for a moment.
