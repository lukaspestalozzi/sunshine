# The journeys

This folder holds the journeys of the change `device-journeys` as text for review: one file per
journey in the form of a delta spec that `node tools/spec/lint.mjs <file>` accepts, and beside it
a notes file with the source of every value, what the journey leaves out, and what to watch at its
first run. Task 3.1 moves the journeys into `openspec/specs/`.

None of them has run yet. Writers wrote them from the approved paths, reviewers who had not
written them checked every value against its source scenario, and the corrections are in. Task
4.1 runs each journey on the JVM before a device does.

## What each journey is for

| Journey | What only the device shows |
| --- | --- |
| `j01-first-look` | Map drawing and gestures, the platform's date and clock pickers |
| `j02-sun-and-shade` | Memory and speed over a long session with many computed days, the overlay's pixels |
| `j03-finding-a-place` | The keyboard, the system's back |
| `j04-where-am-i` | The permission dialogs, the location service, a withdrawn permission |
| `j05-packing-a-region` | A download in the background with the screen off, storage |
| `j06-interrupted-and-back` | Rotation, the process ended by the system, an update installed over the app |
| `j07-android-download` | The notification, the foreground job, a device restart, a power loss |
| `j08-bad-connection` | The platform's network state, low and full storage |
| `j09-every-screen`, `j09-android-windows` | Layout on small, low, wide, split and free windows, the largest text, the screen reader |
| `j10-old-and-bare-phones` | Android 10, 12 and 13, a phone without Google Play services, the installed app's facts |
| `j11-backup` | What the device's backup holds |
| `j12-iphone` | The iPhone alone: an iPad turned and halved, German and the 12-hour clock, the location questions, a restart and a power loss, the largest Dynamic Type size |

j07 and j10 also carry the checks of the 30 Android scenarios that ran only on the emulator
(design D4).

## What the device has shown so far

The journeys are built around the faults of the app that only a device showed in the generations'
records. A question mark means that the record does not settle whether the app was at fault or
whether the fault showed only on the device.

| Kind | Faults in the records | Journey |
| --- | --- | --- |
| Layout on unusual windows and text sizes | Android: the chips' row 0.5 pt too low in split screen at one third. iPhone: the date dialog's buttons out of view in a low window, an iPad window's buttons over the search pill, dialogs half off screen at the largest text, attribution links 18 pt high instead of 24 (?), the debug box not drawn when a line wrapped (?). | j09 |
| Speed on the device | Android: a horizon with far tiles missing took 1.57 times the complete one (limit 1.1), the day after a pan hit the 300 s limit, a horizon at 85° S was not idle within 60 s; sun events over budget (?), a 40 MiB tile decoded in full (?), the region estimate (?). | the timing job, j02 |
| Memory | Android: 32 failures at the 192 MiB heap, also seen twice on the JVM. | j02 |
| Background work | Android: under low storage a download stayed at `Downloading 44 %` instead of pausing; the notification's progress read 93 % where 99 % was due (?). | j05, j07, j08 |
| Gestures | iPhone: the edge swipe back lost against the row under the finger. | j03 |
| A platform version | Android 12 gives no position under approximate access, a fault of that Android version. | j10 |
| Accessibility tree | iPhone: hidden elements stayed in the tree (?). | j09 |

No fault of the app is recorded in the permission dialogs, the end and restart of the process,
background and return, rotation, the keyboard or the compass. The later move of Android's runner
out of the app's process found none either.

Three of the iPhone's layout faults were found in the pictures that CI takes and by no scenario
(`ios-report.md` 6.4), so j09 keeps the pictures.

Sources: `docs/generation/android-emulator-rounds.md`, `docs/generation/android-failures-wave-5.md`,
`docs/generation/android-report.md`, and, on the branch of pull request 60,
`docs/generation/ios-simulator-rounds.md` and `docs/generation/ios-report.md`. Against these 9 to
18 faults stand about 110 groups of failures whose cause was the harness, CI or the platform; that
count is this change's own reading of the records, not a figure from them. Two limits: wave 5
lists 111 emulator failures by symptom, some without a recorded cause, and neither app has run on
a real device.
