# Notes: j09-every-screen

Two requirements, six scenarios, one launch each: five `@android @ios` in `VIEW-11 Layout – journey`, one `@android` in `VIEW-11 Layout – journey on Android`. No emulator-only step.

## Set-up (all six)
- Offline, four debug switches, hint dismissed, Interlaken at map zoom 10, then `Sun & shade`: map-screen, "The crosshair stays clear with the status card, the offline notice and the debug box shown". Below map zoom 11 the overlay only shows its notice, so no day is computed.
- Region at map zoom 17: look-and-accessibility, "The controls of the Offline maps page are at least 48 × 48 pt to touch".
- `Shade resolution` `Custom`: screens-and-navigation, "The Custom resolution page replaces the map and fills the window". Its default step is 5 min (settings, "The custom resolution starts at the values of Normal").
- 667 × 375 pt: map-screen, "The search pill, the overlay toggle and the offline notice stay whole on a small phone in landscape". 375 × 667 pt: platform-ios, "The app runs on the smallest iPhone". 820 × 1180 pt: map-screen, "A wide portrait window shows two columns, one on each side of the crosshair". 200 %: look-and-accessibility, "At a text size of 200 % the floating elements keep apart and clear of the crosshair". Screen reader: platform-ios, "The time tape is adjustable with VoiceOver and names its actions".

## Expected values
- Layout, three elements that never give way, crosshair clear, no overlap: the scenarios above. Landscape on the tablet: platform-ios, "The app runs on an iPad in portrait and in landscape".
- Dialogs open and their buttons exist: platform-ios "The date picker has Cancel and OK" and "The clock picker has Cancel and OK ..."; settings (choice dialog, CFG-1); offline-regions "Deleting asks first, Cancel keeps the region and Delete removes it".
- Keyboard: place-search, "The on-screen keyboard is shown when Search opens".
- Touch targets, link size, contrast, names, glyphs: the look-and-accessibility scenarios of LOOK-5 and LOOK-2.
- `Settings`, `Back` (`Offline maps`, `Search`), `Clear`, `Delete region`: look-and-accessibility, the three scenarios of LOOK-5 on accessible names. No scenario names `#custom-resolution-back`, so it is not checked.
- Contrast of `#offline-notice`: common-states, "at least 7:1" on its Paper background (STATE-2).
- Status card and debug box in the wide window: read after 6 s, when the attribution card has collapsed (VIEW-13).
- Android, 200 %: look-and-accessibility, "At a text size of 200 % the text is twice as large and nothing on the map screen is cut" and "... nothing on the pages is cut"; platform-android, "The map screen holds at the largest font scale" and "The Settings page holds at the largest font scale". `No places found` offline: place-search, "No places found stands offline when no saved place matches".
- Attribution card opened by its button in a low window: map-screen, "A card that the button opened does not hide in a low window" (850 × 320 pt there; Android and web).
- `#details-time-zone` and `#date-button` after scrolling at 200 %: time-and-sun-information, "The row of date, time and Now stays in place while the rest scrolls".
- `#about-version` after scrolling: platform-android and platform-ios, the Settings page at the largest size.
- Tape: time-and-sun-information, "The tape is the adjustable control Timeline ..." and "Later and Earlier move the selected time by one step each" (12:00 to 12:05).
- Controls on the map: map-screen, "The map screen holds no control besides its floating elements"; on `Offline maps`: offline-regions, "The page offers no control to rename a region". These two stand for "hidden elements are not in the tree".

## Not anchored in an existing scenario (no number was invented)
1. Date, clock, choice and deletion dialog buttons `fully visible`, in every shape. The brief asks for it; existing scenarios only show them. Most likely to fail in 667 × 375 pt and at 200 %.
2. `#search-field` `fully visible` with the keyboard shown. Android may replace a field by a full-screen editor in landscape.
3. `#download-button` and `#custom-resolution-title` `fully visible`; `#custom-sun-shade-step` after scrolling.
4. The full set of floating elements at 375 × 667 pt, 820 × 1180 pt and 200 %. VIEW-11 requires it, but existing scenarios have the full set only at the default size, its rotation and low windows.
5. `#overlay-status-card` and `#debug-box` `fully visible` at 820 × 1180 pt: assumes that this window has room for all once the attribution card has collapsed.
6. The attribution card opened at 667 × 375 pt, and on iOS in a low window at all.
7. The two "no control other than" checks with the debug box, offline notice and status card shown and the screen reader on: these three are not controls.

8. Android, 200 %: no text cut on the map with the offline notice, status card and debug box shown (the sources are online, `Off`), nor on `Offline maps` and `Custom resolution`. VIEW-11 and LOOK-5 require it.

## To watch at the first run
- The buttons of the date, clock, choice and deletion dialogs `is fully visible`, in every shape; likeliest to fail at 667 × 375 pt and at 200 %. No rule states it in these words: LOOK-5 (layouts grow, wrap or scroll and never cut text) and VIEW-11 (text is never cut off) are the basis.
- At 200 %, the offline notice whole beside the pill, the toggle and the crosshair's box: no scenario shows that the room is there.
- `#overlay-status-card` and `#debug-box` whole at 820 × 1180 pt: VIEW-11 lets both give way.
- The open attribution card at 667 × 375 pt on iOS: its source runs on Android and the web only.
- Android, 200 %: the truncation check with every floating element shown and on `Offline maps` and `Custom resolution`.

## Left out
- `no text on the screen is truncated or cut off`, the typeface and size of text, and `every icon on the screen is a ... symbol`: not on iOS. The Android scenario at 200 % and j09-android-windows carry them for Android. **Gap:** no journey checks truncation on iOS.
- The Android scenario checks no dialog's text for truncation; the shared one at 200 % checks the dialogs' buttons.
- The largest sizes of the platforms differ: 200 % is Android's largest, iOS goes to 310 %. The shared scenario uses 200 %, so the largest Dynamic Type size is not on a device here. An iOS copy at 310 % would close it.
- `is announced politely when it changes`: not on iOS.
- The first-run hint: it hides while `Sun & shade` is selected, so it cannot stand beside the status card.
- Status card and debug box are checked by name only in the wide window: elsewhere VIEW-11 lets them give way.
- `#overlay-status-card` texts, menus of other settings: other journeys.
- Whether TalkBack or VoiceOver really speaks: the steps read what the platform's accessibility exposes.

## Device steps (STEPS 4.8)
Window, rotation, text size, `fully visible`, all layout and drawing checks, the keyboard, screen reader setting, accessibility action and all accessibility checks.

## Length
46 to 59 steps, over the aim of 45: the common tour alone takes about 42. The Android scenario has 27.

## Corrected at the first run

- `#custom-sun-shade-step` is read by its value `#custom-sun-shade-step-value`: Material gives a slider accessibility bounds 10 pt wider than what it draws on each side, which the page's edge cuts (JVM, at 667 × 375 pt and at 200 % text; nothing drawn is cut).
