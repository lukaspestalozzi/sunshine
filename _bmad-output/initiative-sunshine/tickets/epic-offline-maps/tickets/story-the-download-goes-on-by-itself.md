---
id: 2
type: story
title: "The download goes on by itself"
parent: epic-offline-maps
covers: [E07-REQ-17, E07-REQ-19, E07-REQ-20, E07-REQ-21, E07-REQ-22, E07-REQ-23, E07-REQ-24, E07-REQ-28, E07-REQ-31]
okrs: [OKR-4]
invariants: [INV-1, INV-3, INV-4, INV-6, INV-7, INV-8]
context:
  - spec/SPEC.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
after: [1]
refined: false
hitl: false
risk: high
---

# The download goes on by itself

## Description

A large region takes several minutes. With this story nobody has to wait for it with the app open.

**What the user sees.** On Android, a quiet notification shows how far the download is. The phone can be put away, and the download ends by itself, also after the network was gone or the phone was restarted. An iPhone goes on for as long as iOS lets it. After that the region says `Paused · open Sunshine to continue`.

**What Q does.** Start the download of a large area, allow the notification, go to the home screen and switch the screen off. Switch flight mode on and off in between. Look at the region after ten minutes.

## Requirements

Word for word from the epic. The rule in brackets holds the details and binds with them.

- **E07-REQ-17 — Spares the servers:** The app shall send each server at most 2 requests at once and 5 in any second for downloads, and wait longer after each failure. (NETW-4, NETW-6, NETW-8, NETW-9, INV-4)
- **E07-REQ-19 (OKR-4) — Goes on:** WHEN the network or enough storage is there again, or the app starts again, the app shall go on with the download by itself. (REG-5, KEEP-3, APPLE-3)
- **E07-REQ-20 — What it waits for:** WHILE a download can't go on, the region shall say what it waits for. (REG-6, INV-1)
- **E07-REQ-21 (OKR-4) — In the background:** The Android app shall go on with a download in the background and with the screen off, also after a restart of the phone. (REG-5, ANDROID-2, ANDROID-3)
- **E07-REQ-22 — Notification:** WHILE a region downloads, the Android app shall show a silent notification with the progress. (REG-5, ANDROID-3)
- **E07-REQ-23 — Asks:** WHEN a download starts and Android still lets the app ask, the Android app shall ask whether it may show notifications, and download whatever the answer is. (REG-5, ANDROID-2)
- **E07-REQ-24 — iPhone:** The iPhone app shall go on in the background for as long as iOS allows, and then say `Paused · open Sunshine to continue`. (REG-5, REG-6, APPLE-3)
- **E07-REQ-28 — Whole tiles:** The app shall never use a tile that was stored in part, and go on working when nothing can be stored. (KEEP-2, REG-1)
- **E07-REQ-31 — Look:** The app shall show the page, its buttons and its question as DESIGN.md gives them, clear of the phone's own bars, at every text size and without cutting text off. (LOOK-1 to LOOK-5)

## Invariants & Boundaries

- Binding invariants: INV-1 (honest results), INV-3 (never in the way), INV-4 (free servers), INV-6 (usable by everyone), INV-7 (one product), INV-8 (spec wins).
- Must not change: the limits for the servers. They hold in the background, too.
- Must not change: what the app may do otherwise. It gets the permissions that ANDROID-2 names and no others, and it does nothing in the background without a download.

## Verification

"Phones" are simulated Android phones: 10, 15 and 17 as always, and 13, because it is the only one with both the older kind of job and the question for notifications. The iPhone simulator has no background work, so only the way back is tested there.

| ID | Input or condition | Expected | Check |
| --- | --- | --- | --- |
| E07-REQ-21 | A download starts, then the home screen and the screen off | It ends by itself; the region is complete at the return | Phones |
| E07-REQ-21, E07-REQ-19 | Android stops the job; the app's process is ended; the phone restarts; each at about 30 % | It goes on without the app being opened, and asks for no stored tile again | Phones (`restarts.sh`) |
| E07-REQ-21, E07-REQ-22 | Android refuses the notification's job, as it may on 12 and 13 while the app isn't visible | The download goes on without the notification | The phone with Android 13 |
| E07-REQ-19, E07-REQ-20, E07-REQ-28 | In the background: the network goes and comes back; the storage gets low and is free again | It waits and then goes on; the region says what it waits for | Phones |
| E07-REQ-19 | The app is stopped with Android's own stop button, and by force; then opened | It goes on after the app is opened | Phones |
| E07-REQ-22 | The notification from the start to the end, with two regions in a row; a tap on it | Silent, with per cent and bar, never two; gone at the end and while it waits; the tap opens Sunshine | Phones; pictures |
| E07-REQ-23 | Android 13 and newer: a download with the question allowed, refused once and refused twice; another download after each; Android 10 | The question comes until it is allowed or Android stops it, which is after two refusals; the download runs in every case; no question on Android 10 | Phones |
| E07-REQ-21 | The app's permissions and its work without a download | Those of ANDROID-2; nothing runs | A phone; the check of the published APK |
| E07-REQ-24 | iPhone: the app goes to the background during a download and comes back; it is ended and opened | `Paused · open Sunshine to continue` until the app is open again; then it goes on without asking for stored tiles | The simulator; tests of the app with a made-up scheduler |
| E07-REQ-31, INV-6 | The page during a download in the background, at 100 % and at the largest text, on the iPhone with `Paused`; a screen reader on the notification | As in the picture; the notification is read with its per cent | Phones, the simulator; pictures |
| E07-REQ-17, INV-4 | A download in the background for one minute | At most 5 requests in any second for each server | A phone |

Verify: on Q's phone, a download that was started and left alone is complete after a while, with the screen off.

Tests never send a request to the real servers.

## References

- parent — _bmad-output/initiative-sunshine/tickets/epic-offline-maps/epic-offline-maps.md, section Requirements
- spec — spec/SPEC.md, sections 3.8, 5.1, 5.3 and 6
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
- design — _bmad-output/initiative-sunshine/ux-system-sunshine/mockups/14-offline-maps.png
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md (AD-3, AD-4)

## Notes

- The download itself is the one of story 1. The jobs of the system only keep the app alive for it, so that there is one way to download and not three.
- A job of the kind for downloads that the user has started may begin only while the app is visible. The tap on the button is such a moment, and so is every later start with an unfinished region. Android itself keeps the job over a restart of the phone and begins it again without the app.
- Android's job scheduler learns of low storage from a message of the system. The app reads the same message for its status (KEEP-3).
- On the iPhone the work is a `BGContinuedProcessingTask`. iOS shows its progress and lets the user stop it. It ends a task whose progress stands still, so waiting for a network ends it, too.
