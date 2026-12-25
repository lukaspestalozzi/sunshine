# Notes: j09-android-windows

Requirement text copied from platform-android. Three scenarios, `@android`, one launch each.

## Sources
- Split screen: platform-android, "The app runs in split screen on a phone in portrait" (half, then one-third with the wide layout) and "... in landscape" (half, with the safe area). All their checks are carried.
- Free windows: "The app runs in free windows on a tablet" (1280 × 800 pt; 600 × 500 pt wide; 360 × 640 pt compact). All its checks are carried.
- The set-up of the replaced scenarios was online, `Off`, map zoom 12. Here it is offline, `Sun & shade`, map zoom 10 with all debug switches, from map-screen "The search pill, the overlay toggle and the offline notice stay whole in a very low window" (850 × 320 pt), so every floating element is there.
- Typeface, Mono cut, 12 pt, icons: look-and-accessibility, LOOK-2 scenarios.
- Truncation on pages: look-and-accessibility, "At a text size of 200 % nothing on the pages is cut".
- Tour of pages and dialogs: as j09-every-screen.

## Not anchored in an existing scenario (no number was invented)
1. Dialog buttons `fully visible` in one-third of a phone's height and at 600 × 500 pt. No rule states it outright, and the platform's own date picker may not fit. This is the check most likely to need a decision.
2. The offline notice whole, and no overlap, in one-third of the screen, with every floating element requested. VIEW-11 requires it.
3. The same set in the two free windows, with the crosshair clear at 360 × 640 pt.
4. `#search-field` `fully visible` with the keyboard shown, in one-third and at 360 × 640 pt.
5. No truncation on `Offline maps`, `Custom resolution` and `Search`, in one-third and at 360 × 640 pt.
6. `#debug-box` in Mono at 1280 × 800 pt with the overlay on; the source uses the default window.
7. Page titles and `#download-button` `fully visible`.

## Choices and what was left out
- In one-third the crosshair's box is not checked: VIEW-11 lets elements come close to it in a very low window.
- The free window's tour is split: dialogs at 600 × 500 pt, pages with their dialogs at 360 × 640 pt.
- The landscape split has a scenario and a launch of its own, which rotates before the split, as its source does: step 45 swaps width and height, which a split window does not do. It has no tour of the pages, so it stores no region and no `Custom` resolution.
- Touch targets, contrast and accessible names are in j09-every-screen.

## To watch at the first run
- One-third (about 400 × 283.5 pt): the pill, the toggle and the offline notice whole and without overlap, with every floating element requested. VIEW-11 requires it; the source is online with `Off`.
- The date and clock dialogs' buttons `is fully visible` in one-third and at 600 × 500 pt, and the other dialogs' buttons. No rule states it in these words; LOOK-5 and VIEW-11 are the basis.
- `#search-field` whole with the keyboard shown in one-third: it depends on how the platform moves the split for the keyboard.
- The free window step (253) has failed now and then on the emulator (`docs/generation/android-emulator-rounds.md`, AU).
- Steps 252 and 253 need the emulator, so a run on the JVM cannot confirm these three scenarios.

## Emulator-only and device steps
Emulator only: the split screen step and the free window step. Device steps: window size, rotation, the keyboard and every layout and drawing check.

## Length
50, 12 and 58 steps. The two tours are over the aim of 45.
