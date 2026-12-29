---
type: epic
title: "My location"
parent: initiative-sunshine
covers: [CAP-6]
okrs: [OKR-2, OKR-4]
invariants: [INV-1, INV-3, INV-5, INV-6, INV-7, INV-8]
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

# My location

## Description

So far a user finds the place where they stand by dragging the map or by searching for it. The sixth epic adds a button that brings it under the crosshair, and a red dot that shows it on the map. Sunshine can also start at the place where the user is.

## Outcome

A user who stands on a slope taps once and sees until when the sun shines there. They look up and can check it.

## OKRs

| ID | What Q looks at | How it is read | Owning stories |
| --- | --- | --- | --- |
| OKR-2 | Whether its sun times match what Q sees outside | Q stands outside, taps the button, and compares the times in the panel with the sun | 1, 2 |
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

The rule in brackets holds the details and binds with them. "The app" means all three platforms. "Question" stands where the spec says something else or nothing, and Q decides (see Notes).

**The button**

- **E06-REQ-01 (OKR-4) — Always there:** The app shall show the location button on the map, online and offline. (POS-1, VIEW-10, VIEW-11)
- **E06-REQ-02 — Says what it does:** The location button shall show whether it is idle, waits for a position or knows a fresh one. (POS-1, LOOK-4, LOOK-5)
- **E06-REQ-03 (OKR-2) — Go there:** WHEN the user taps the button while a fresh position is known, the app shall bring that position under the crosshair at once. (POS-1, VIEW-7, BUDGET-3)
- **E06-REQ-04 (OKR-2) — One tap is enough:** WHEN a fresh position arrives while the button waits, the app shall bring it under the crosshair. (question 1; POS-1)
- **E06-REQ-05 (OKR-2) — More exact:** WHEN a clearly more exact position comes within 30 s after the app has gone to a rough one, the app shall bring it under the crosshair. (question 1; POS-1)
- **E06-REQ-06 — Never against the user:** WHEN the user moves the map or chooses a search result, the app shall neither go to the position any more nor correct the place. (VIEW-9, FIND-7)
- **E06-REQ-07 — End of waiting:** WHEN the user taps the waiting button, a page covers the map, the app leaves the screen or no position can come, the app shall end the waiting. (question 1; POS-1)
- **E06-REQ-08 (OKR-2) — Zoom:** IF the map is too far out for sun and shade when it goes to the position, THEN the app shall zoom in to 13. (question 2; POS-1, OVL-2)
- **E06-REQ-09 — Time stays:** WHEN the map goes to the position, the app shall leave the time and the switch for sun and shade as they were. (VIEW-7)

**Access**

- **E06-REQ-10 — Asks only when needed:** The app shall ask for the location only after a tap on the button or the choice of `My location` for `Start at`. (POS-2)
- **E06-REQ-11 — While in use:** The phone apps shall ask for access while the app is in use, precise or approximate, and for nothing more. (POS-2, ANDROID-2, APPLE-2)
- **E06-REQ-12 — The tap goes on:** WHEN the user allows access in the dialog that a tap has opened, the app shall go on as if the access had been there before. (POS-2)
- **E06-REQ-13 — Refused:** IF access is refused for good, THEN a tap shall show `Location access is off for Sunshine.`, in the phone apps with a way to the settings of the app. (POS-2, SITE-5)
- **E06-REQ-14 — Switched off:** IF the location of the phone is switched off, THEN a tap shall show `Location is switched off.` with a way to the settings. (POS-2, APPLE-2)
- **E06-REQ-15 — No position in the browser:** IF the browser says that it has no position, THEN the website shall say so after a tap. (question 3; SITE-5)
- **E06-REQ-16 — Approximate:** WHILE a phone app may use the approximate location only, a tap shall also show `Approximate location only. Allow precise location for your exact position.` (POS-2)
- **E06-REQ-17 — Withdrawn:** IF the user has withdrawn the access, THEN the app shall remove the dot without a notice. (POS-2)
- **E06-REQ-18 — Notices:** The app shall show one notice of the location at a time, for at least 8 s and without blocking anything. (POS-3, VIEW-10, LOOK-5)

**The dot**

- **E06-REQ-19 (OKR-2) — Dot:** WHILE access is allowed and the map is visible, the app shall show the latest position as a red dot, without a tap. (POS-4, SITE-5)
- **E06-REQ-20 — How exact:** The app shall draw a circle around the dot that is as large as the reported accuracy, and with the approximate location at least as large as the area where the phone can be. (question 3; POS-4, INV-1)
- **E06-REQ-21 — Old:** IF no position has come for 30 s, or none since the app returned from the background, THEN the app shall show the dot in grey. (POS-4, LOOK-1)
- **E06-REQ-22 — Standing still:** WHILE the device stands still and still knows its position, the app shall keep the dot fresh. (POS-4)
- **E06-REQ-23 — Part of the map:** The app shall draw the dot over sun and shade and under the crosshair, and move it with the map in the same frame. (OVL-5)
- **E06-REQ-24 — Only while needed:** The app shall receive positions only while the map is visible, at most once per second. (question 3; POS-5)
- **E06-REQ-25 — As exact as possible:** The app shall ask the device for the most exact position it can give, also without internet. (POS-5)
- **E06-REQ-26 — Without Google:** The Android app shall get its positions from the phone itself, without Google Play services. (ANDROID-1, ANDROID-3)

**Start**

- **E06-REQ-27 (OKR-2) — Starts here:** WHEN the app is launched with `Start at` `My location`, the app shall open the last view and wait for the position as after a tap. (questions 1 and 3; VIEW-9)
- **E06-REQ-28 — Quiet start:** IF access is missing or no position can come at such a launch, THEN the app shall stay at the last view, without a dialog or a notice. (VIEW-9, POS-2)
- **E06-REQ-29 — Choice:** WHEN the user chooses `My location` for `Start at`, the app shall ask for access if it is missing, and keep the choice whatever the answer is. (CFG-1, POS-2)
- **E06-REQ-30 — Note:** WHILE `My location` is chosen and access is missing, the settings shall say `Location access is off: the map opens at the last view.` (POS-2)

**Privacy, look and speed**

- **E06-REQ-31 — Stays on the device:** The app shall send the position to no server and keep it only as the last view. (PRIVACY-2, INV-5)
- **E06-REQ-32 — Not in a backup:** The phone apps shall keep the last view out of the phone's backup and of a transfer to a new phone. (question 3; PRIVACY-3, AD-10)
- **E06-REQ-33 — Look:** The app shall show the button, the notices, the dot and the note as DESIGN.md gives them, clear of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5, VIEW-11)
- **E06-REQ-34 — No pauses:** WHILE positions arrive, no two frames shall be more than 100 ms apart. (BUDGET-3)

## Story Coverage Matrix

| Story | What Q can try afterwards | Requirements | Invariants |
| --- | --- | --- | --- |
| **1** The map shows where I am | Tap the button outside, and read the sun times of the place where Q stands; walk a few steps and see the red dot follow | E06-REQ-01 to E06-REQ-26, E06-REQ-31, E06-REQ-33, E06-REQ-34 | INV-1, INV-3, INV-5, INV-6, INV-7, INV-8 |
| **2** Sunshine starts where I am | Choose `Start at` `My location`, close the app, open it somewhere else | E06-REQ-05 to E06-REQ-08, E06-REQ-27 to E06-REQ-30, E06-REQ-32, E06-REQ-33 | INV-1, INV-5, INV-6, INV-7, INV-8 |

## Done when

- On Q's phone, one tap centres the map on the place where Q stands (the plan's check for CAP-6), and the panel's sun times match what Q sees there.
- On Q's phone in flight mode, the same tap works outside, in an area that was seen before.
- No request of the app carries the position. Requests tell only which tiles the view needs and, in a search, the map centre rounded to 0.1° (PRIVACY-2). No backup of the phone holds the position.
- Q has tried the whole epic on Android and in the browser, and has decided to go on, to change something or to stop.

## Boundaries

- Non-goal: a direction or a compass at the dot. The spec leaves the heading out (POS-4).
- Non-goal: a map that follows the user while they walk. The dot moves, the map stays.
- Non-goal: a recorded track, and positions in the background (1.2 of the spec, POS-2).
- Non-goal: Android's own location button (new in Android 17). It gives access for one session only, so it fits neither a dot that is there without a tap nor `Start at`.
- Touch point: the setting `Start at` gets its third value; owner: epic-settings-and-debug.
- Touch point: the last view moves out of the box for settings (AD-10); owner: epic-map-and-height.
- Touch point: the notices under the line of sources get one with an action; owner: epic-map-and-height.
- Touch point: the port gets an entry for the position (AD-3).

## References

- parent — _bmad-output/initiative-sunshine/initiative-sunshine.md, section Capabilities
- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- spec — spec/SPEC.md, sections 3.2, 3.6, 3.9 to 3.11, 5.4 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/6-settings.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/13-my-location.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-3, AD-8 to AD-11)

## Notes

- Decision: 2026-12-29 — No separate product or architecture document for this epic. Spec section 3.6 has the behaviour, and AD-3 and AD-10 have the frame.
- Decision: 2026-12-29 — Two stories. The first shows the position, the second starts there. They are built together and tried as one version, 0.13.0, as Q chose for the last three epics.
- Source conflict: The plan checks that "one tap centres the map". POS-1 of the spec lets the first tap only wait: the map moves when the user taps a second time, after the position is there. A start with `My location` moves the map once (VIEW-9).
  - Open question: **1.** Recommended (1a): the map goes there by itself as soon as the position arrives, unless the user has moved it meanwhile. The first position is often rough, up to a few hundred metres off until the satellites are found, and the sun times would belong to another slope. So the map corrects itself once a better one arrives within 30 s, after a tap and after a start with `My location`. Else (1b): as in the spec, a second tap and no correction.
- Source conflict: POS-1 and VIEW-9 keep the zoom. From the Alps overview (zoom 10), the map would go to the user and show neither sun nor shade, because these start at zoom 11 (OVL-2).
  - Open question: **2.** Recommended (2a): the zoom stays as it is where sun and shade can show, and becomes 13 further out. Else (2b): it always stays.
- Source conflict: Six small places of the spec and the design don't fit any more.
  - Open question: **3.** Recommended (3a): change all six. Else (3b): Q names those that stay.
  - The last view goes into the phone's backup with the settings (PRIVACY-3). After a tap on the button it is the user's position, which then lies on a server of Google or Apple (INV-5). Change: the last view stays out of the backup. A new phone starts at the Alps overview, with all settings.
  - POS-5 stops the positions "on every page". On a wide window the map stays visible beside the settings and the search (VIEW-1), and the dot would turn grey there. Change: they stop only when a page covers the map.
  - `Location is switched off.` would often be wrong on the website. A browser says only that it has no position, for example on a laptop without a network. Change: the website says `Your browser gives no position right now.`
  - With the approximate location, POS-2 expects the phone to be up to 0.04° off, about 5 km, while Android may report 2 km. Change to POS-4: the circle then covers the whole area where the phone can be.
  - At a start with `My location`, POS-1 shows the button idle although the map will move by itself. Change: the button pulses, and a tap on it calls the move off.
  - On a phone on its side, picture 8 has the button under the switch. With the details open, the ridge and the time of the sun can reach up to it (calculated from the layout of 0.12.0). Change to the design: there the button stands at the left of the switch.
- Assumption: A position counts as fresh for 30 s (POS-4 allows 20 to 60 s).
- Assumption: A position is rough while its accuracy is above 100 m. The map corrects itself only from a rough one, and only to one that is at least twice as exact. The 30 s run from the first move. A tap while the position is known goes to the latest one and lets the map correct itself anew.
- Assumption: The waiting has no limit in time. The pulse says that the map will move.
- Assumption: Where access is refused in the dialog that a tap has opened, nothing more shows. The notice comes with the next tap.
- Assumption: After the way to the phone's settings and back, the notice is gone and the dot shows with the next position (POS-4). The map moves with the next tap.
- Assumption: Access that is withdrawn while the map is visible removes the dot as soon as the app learns of it. A tap after that acts like any tap without access.
- Assumption: The notice of the location stands before the ones of the overlay and after the one for `offline`. Where there is room for one only, these two show together all the same, because a tap needs an answer and the offline notice never gives way (VIEW-11).
- Assumption: A browser has no question for access apart from the one for a position. After the choice of `My location` in the settings the website asks for one position and drops it while the page covers the map.
- Assumption: While the app may use the approximate location only, the map goes to the place that the phone gives, up to about 5 km off (POS-2), and the circle shows it.
- Assumption: On Android 10 and 11 the phone's dialog has no choice between precise and approximate. It exists from Android 12 on ([Android's documentation](https://developer.android.com/develop/sensors-and-location/location/permissions/runtime), read on 29 December 2026).
- Assumption: The look, as in the picture `13-my-location.png`: the button is round, 48 pt, under the switch, with the symbols that POS-1 names, the ready one filled. The dot is 14 pt in `{colors.here}` with a white edge, so that it fills the ring of the crosshair when the map is centred on it. The circle is filled at 8 % with a thin edge, so that sun and shade can still be told apart. DESIGN.md gets these rules with Q's approval.
- Risk: A device that stands still. A browser may leave out positions that say nothing new ([the standard](https://www.w3.org/TR/geolocation/) leaves it open), and Chrome on a computer looks for one less and less often. The app therefore asks by itself before a position gets old. How iPhones behave is seen in the simulator only.
- Risk: Safari forgets at every page load that access was allowed, until the page asks again ([WebKit bug 275950](https://bugs.webkit.org/show_bug.cgi?id=275950); not confirmed for the Safari of iOS 26). There the dot comes with the first tap, and `Start at` `My location` opens the last view. Asking at the start would break POS-2. Firefox does the same unless the user lets it remember the answer. Chrome remembers it.
- Risk: Android 17 makes the approximate location coarser where few people live ([Android's blog](https://developer.android.com/blog/posts/redefining-location-privacy-new-tools-and-improvements-for-android-17)), but may still report 2 km. The simulated phone will show how large the area is, and the circle gets that size.
- Risk: The words "the platform's own location service" (ANDROID-3) mean Android's own interface here. On a phone with Google Play services, Android itself gets many positions from them, and the app can't tell. On a phone without them the app works, too.
- Risk: Google Play. An app for Android 17 that needs the location for a moment only must use Android's own button ([the policy](https://support.google.com/googleplay/android-developer/answer/16909972)). Sunshine needs it for longer. That has to be declared if Sunshine ever goes to Google Play. The APK isn't affected.
