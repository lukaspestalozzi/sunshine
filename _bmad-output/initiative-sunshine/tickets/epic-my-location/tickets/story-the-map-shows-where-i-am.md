---
id: 1
type: story
title: "The map shows where I am"
parent: epic-my-location
covers: [E06-REQ-01, E06-REQ-02, E06-REQ-03, E06-REQ-04, E06-REQ-05, E06-REQ-06, E06-REQ-07, E06-REQ-08, E06-REQ-09, E06-REQ-10, E06-REQ-11, E06-REQ-12, E06-REQ-13, E06-REQ-14, E06-REQ-15, E06-REQ-16, E06-REQ-17, E06-REQ-18, E06-REQ-19, E06-REQ-20, E06-REQ-21, E06-REQ-22, E06-REQ-23, E06-REQ-24, E06-REQ-25, E06-REQ-26, E06-REQ-31, E06-REQ-33, E06-REQ-34]
okrs: [OKR-2, OKR-4]
invariants: [INV-1, INV-3, INV-5, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: ["2.2"]
refined: true
hitl: false
risk: medium
---

# The map shows where I am

## Description

Under the switch for sun and shade stands a new round button. It brings the place where the user stands under the crosshair, so that the panel gives its sun times.

**What the user sees.** The first tap opens the phone's own dialog for the location. After the user allows it, the button pulses until the phone knows where it is, and the map goes there. A red dot stays on the map, with a circle that shows how exact it is. It turns grey when the phone has lost the position. If the location is off, a short notice says so and leads to the settings.

**What Q does.** Stand outside, tap the button, allow the precise location, and compare the sun times with the sky. Walk a few steps and look at the dot. Drag the map away and tap again. Do the same in flight mode, and once in Chrome.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E06-REQ-01 (OKR-4) — Always there:** The app shall show the location button on the map, online and offline. (POS-1, VIEW-10, VIEW-11)
- **E06-REQ-02 — Says what it does:** The location button shall show whether it is idle, waits for a position or knows a fresh one. (POS-1, LOOK-4, LOOK-5)
- **E06-REQ-03 (OKR-2) — Go there:** WHEN the user taps the button while a fresh position is known, the app shall bring that position under the crosshair at once. (POS-1, VIEW-7, BUDGET-3)
- **E06-REQ-04 (OKR-2) — One tap is enough:** WHEN a fresh position arrives while the button waits, the app shall bring it under the crosshair. (POS-1)
- **E06-REQ-05 (OKR-2) — More exact:** WHEN a clearly more exact position comes within 30 s after the app has gone to a rough one, the app shall bring it under the crosshair. (POS-6)
- **E06-REQ-06 — Never against the user:** WHEN the user moves the map or chooses a search result, the app shall neither go to the position any more nor correct the place. (POS-1, POS-6, FIND-7)
- **E06-REQ-07 — End of waiting:** WHEN the user taps the waiting button, a page covers the map, the app leaves the screen or no position can come, the app shall end the waiting. (POS-1)
- **E06-REQ-08 (OKR-2) — Zoom:** IF the map is too far out for sun and shade when it goes to the position, THEN the app shall zoom in to 13. (POS-6, OVL-2)
- **E06-REQ-09 — Time stays:** WHEN the map goes to the position, the app shall leave the time and the switch for sun and shade as they were. (POS-6)
- **E06-REQ-10 — Asks only when needed:** The app shall ask for the location only after a tap on the button or the choice of `My location` for `Start at`. (POS-2)
- **E06-REQ-11 — While in use:** The phone apps shall ask for access while the app is in use, precise or approximate, and for nothing more. (POS-2, ANDROID-2, APPLE-2)
- **E06-REQ-12 — The tap goes on:** WHEN the user allows access in the dialog that a tap has opened, the app shall go on as if the access had been there before. (POS-2)
- **E06-REQ-13 — Refused:** IF access is refused for good, THEN a tap shall show `Location access is off for Sunshine.`, in the phone apps with a way to the settings of the app. (POS-2, SITE-5)
- **E06-REQ-14 — Switched off:** IF the location of the phone is switched off, THEN a tap shall show `Location is switched off.` with a way to the settings. (POS-2, APPLE-2)
- **E06-REQ-15 — No position in the browser:** IF the browser says that it has no position, THEN the website shall say so after a tap. (SITE-5)
- **E06-REQ-16 — Approximate:** WHILE a phone app may use the approximate location only, a tap shall also show `Approximate location only. Allow precise location for your exact position.` (POS-2)
- **E06-REQ-17 — Withdrawn:** IF the user has withdrawn the access, THEN the app shall remove the dot without a notice. (POS-2)
- **E06-REQ-18 — Notices:** The app shall show one notice of the location at a time, for at least 8 s and without blocking anything. (POS-3, VIEW-10, LOOK-5)
- **E06-REQ-19 (OKR-2) — Dot:** WHILE access is allowed and the map is visible, the app shall show the latest position as a red dot, without a tap. (POS-4, SITE-5)
- **E06-REQ-20 — How exact:** The app shall draw a circle around the dot that is as large as the reported accuracy, and with the approximate location at least as large as the area where the phone can be. (POS-4, INV-1)
- **E06-REQ-21 — Old:** IF no position has come for 30 s, or none since the app returned from the background, THEN the app shall show the dot in grey. (POS-4, LOOK-1)
- **E06-REQ-22 — Standing still:** WHILE the device stands still and still knows its position, the app shall keep the dot fresh. (POS-4)
- **E06-REQ-23 — Part of the map:** The app shall draw the dot over sun and shade and under the crosshair, and move it with the map in the same frame. (OVL-5)
- **E06-REQ-24 — Only while needed:** The app shall receive positions only while the map is visible, at most once per second. (POS-5)
- **E06-REQ-25 — As exact as possible:** The app shall ask the device for the most exact position it can give, also without internet. (POS-5)
- **E06-REQ-26 — Without Google:** The Android app shall get its positions from the phone itself, without Google Play services. (ANDROID-1, ANDROID-3)
- **E06-REQ-31 — Stays on the device:** The app shall send the position to no server and keep it only as the last view. (PRIVACY-2, INV-5)
- **E06-REQ-33 — Look:** The app shall show the button, the notices, the dot and the note as DESIGN.md gives them, clear of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5, VIEW-11)
- **E06-REQ-34 — No pauses:** WHILE positions arrive, no two frames shall be more than 100 ms apart. (BUDGET-3)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-5 (private position), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the pill, the switch and the crosshair keep their places at every size of the window. A notice of the location never hides the one that says that the phone is offline. On a phone on its side the switch keeps its place, and the new button stands at its left.
- Must not change: what the app asks of the phone apart from the location. It uses no library of Google.
- Not in this story: `Start at` `My location` and the backup (story 2).

## Verification

"Engines" are Chromium, WebKit and Firefox. "Phones" are simulated Android phones (10 and 17) and the iPhone simulator. All positions are made up by the test. On the phones they go through the phone's own location service.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E06-REQ-01, E06-REQ-33 | Windows of 360 × 640, 390 × 844, 844 × 390 and 1280 × 800 pt, at 100 %, 200 % and the largest text, online and offline, with the details open and closed and the sun at the evening end | The button under the switch, on a phone on its side at its left; 48 pt; clear of the crosshair, the ridge, the time of the sun and the phone's bars | Engines; pictures from both phones |
| E06-REQ-02, INV-6 | Each state, with and without reduced motion; the website with the keyboard alone; a screen reader | The symbols of POS-1; a pulse while waiting, or a steady dimmed symbol; the name `My location` and the state in words | Engines, both phones |
| E06-REQ-03, E06-REQ-09 | A fresh position, the map elsewhere, a time chosen and the switch on; a tap | The position is under the crosshair in the next frame; the time and the switch as before | Engines, both phones |
| E06-REQ-04 | A tap without a known position; one arrives after 3 s, and once after 3 minutes | The button waits, then the map is there | Engines, both phones |
| E06-REQ-05 | After a tap, with and without a rough position known before: accuracy 800 m, then 300 m and 20 m after 5 s and 10 s, then 8 m; the same with 20 m after 31 s; a second tap at 300 m | The map corrects itself to 300 m and to 20 m and not again; not after 31 s; after the second tap for another 30 s | Engines, one phone |
| E06-REQ-06 | While waiting, and between a rough and an exact position: a drag, a pinch, a double tap, a chosen search result | The map stays with the user; the button is idle, or ready when a position is fresh | Engines |
| E06-REQ-07 | While waiting: a second tap; the settings on a narrow and on a wide window; the background; the location is switched off | Idle each time, and the map stays when a position comes; beside the settings on a wide window it goes on waiting | Engines, both phones |
| E06-REQ-08 | A tap at zoom 6, 10.9, 11, 14 and 17 | Zoom 13, 13, 11, 14 and 17 | Engines |
| E06-REQ-10 | Launch, return from the background and 60 s without a tap, without access | No dialog, no position asked for | Engines, both phones |
| E06-REQ-11 | The app's declarations; the iPhone's dialog | Android: the two permissions for the location and none for the background; the text of APPLE-2 | Tests of both apps |
| E06-REQ-11, E06-REQ-12 | The dialog of each phone: precise, approximate, only this time | The choice of the phone's version is there; the map goes to the position without a second tap | Both phones |
| E06-REQ-13 | Refused once, then for good; `Settings` in the notice; access given there and back | The dialog again where the phone allows it; then the notice, whose action opens the page of the app; after the return the notice is gone, the dot comes, the map stays until the next tap; the website has no action | Engines, both phones |
| E06-REQ-14 | The location of the phone is off, with and without access; then on again | The notice, whose action opens the settings of the location (iPhone: of the app); then the dot | Both phones |
| E06-REQ-15 | The browser says that it has no position, then has one | The notice after a tap and an idle button; then the dot | Engines |
| E06-REQ-16 | Approximate access; three taps | The map goes there; the notice each time | Both phones |
| E06-REQ-20, INV-1 | 20 places in the mountains with approximate access, on Android 10 and 17 | The real place lies in the circle each time | Android phones |
| E06-REQ-17 | Access is taken away while the app is in the background, while the map is visible, and while the button waits; then a tap | No dot, no notice, an idle button; the tap acts as without access | Engines; both phones for the first |
| E06-REQ-18, INV-6 | Two notices in a row; a notice while offline and while sun and shade compute, at 360 × 640 pt and at 200 %; 8 s; a screen reader on a phone | The newer one takes the place of the older; it shows beside the one for `offline` and before the overlay's; nothing is blocked; it stays until the user acts while the screen reader is on; it is read out | Engines, both phones |
| E06-REQ-19, E06-REQ-23 | Access from an earlier visit; the map is dragged, zoomed and thrown, with sun and shade on | The dot without a tap, over the shade, under the crosshair, on its place in every frame | Engines, both phones |
| E06-REQ-20 | An accuracy of 5 m, 200 m, 2 km and 50 km at zoom 13 | A circle of that size on the map; at 5 m the dot covers it, at 50 km the whole window lies in it | Engines, pictures |
| E06-REQ-21 | 29 s and 31 s without a position, also when asked; the background for 5 s | Red, then grey with an idle button; grey after the return until a new one arrives | Engines, both phones |
| E06-REQ-22 | A device that gives a position only when asked, for 2 minutes | The dot stays red | Engines; tests of both apps |
| E06-REQ-24 | The settings open on a narrow and on a wide window; the background; the screen off; ten positions in a second | The device is asked for positions only while the map is visible; at most one a second counts | Engines, both phones |
| E06-REQ-25 | What the app asks for; flight mode | The most exact setting of the platform; a position without a network | Tests of both apps; flight mode on Android phones and on Q's phone |
| E06-REQ-26 | An Android phone without Google Play services | A position | An Android phone |
| E06-REQ-31, INV-5 | All requests, the stored data and the phone's log of a session: once with the dot only, once after a tap | The position is in none of them, apart from the last view after the tap; requests tell the tiles of the view and nothing more | Engines, both phones |
| E06-REQ-34, INV-3 | A drag of the map and of the sun with a position every second | At most 100 ms between two frames | Engines, by themselves; a simulated phone |

Verify: on Q's phone, one tap outside brings the place where Q stands under the crosshair, and its sun times match the sky. In flight mode the same tap works.

Tests never send a request to the real servers. The pictures for Q may load a few real tiles.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-my-location/epic-my-location.md, section Requirements
- spec — spec/SPEC.md, sections 3.2, 3.6, 3.10, 3.11, 5.4 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/2-night-details-loading-offline.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/5-web.png
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/13-my-location.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-1 to AD-3, AD-8, AD-9, AD-11)

## Notes

- Android gives positions through `LocationManager`: its combined source from Android 12 on, satellites and network before. Google's own library isn't needed (ANDROID-3).
- A position that the phone still has from earlier counts only if it is younger than 30 s. Else a tap would lead to the place of this morning. With approximate access it counts for 10 minutes on Android and 15 on the iPhone, because these phones give a new one only that often.
- Tests on Android use the phone's own test positions (`addTestProvider`). On the iPhone the simulator gives them (`simctl location`). Its tests go through the dialog and the Settings app for the approximate location and for the location switched off, because `simctl privacy` only gives or takes access. The simulator has no flight mode, so there only the request for the most exact position is tested.
- A test of an Android phone can take away access only while the app isn't running: Android ends the app when that happens.
- The page in the phone apps never uses the web view's own geolocation. It gets the position through the port, as everything else (AD-3).
