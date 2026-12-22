# The self-test of the gestures and controls (STEPS 6.7 to 6.9 but step 79, design D6.7): for each
# step at least one scenario that passes and one that must fail. The commands of the stub are in
# Sources/SunshineAgent/Stub/StubApp.swift and StubGestures.swift. The stub's map is 256 pt wide per
# tile of its zoom, its tape has 60 pt per hour and steps of 5 min; S begins at 12:00.
Feature: gestures and controls

@ios
Scenario: Step 62 drags the map by the stated way in each direction
Given the app is launched showing Interlaken at map zoom 12
When the user drags the map 100 pt left
Then `#coordinates-text` shows `46.6863° N, 7.8975° E`
And `#stub-log` shows `dragged the map left`
When the user drags the map 100 pt right
And the user drags the map 60 pt up
Then `#stub-log` shows `dragged the map up`
When the user drags the map 60 pt down
Then `#coordinates-text` shows `46.6863° N, 7.8632° E`

@ios
Scenario: Step 62 drags further than the window goes
Given the app is launched showing Interlaken at map zoom 12
When the user drags the map 1200 pt left
Then `#coordinates-text` shows `46.6863° N, 8.2752° E`

@ios
@expect-fail: found `46.6863° N, 7.8632° E`
Scenario: Step 62 is seen when the map does not move
Given the app is launched showing Interlaken at map zoom 12
And the stub does `stiff`
When the user drags the map 100 pt left
Then `#coordinates-text` shows `46.6863° N, 7.8975° E`

@ios
@expect-fail: #map is covered by #location-notice
Scenario: Step 62 fails where something lies over the map
Given the app is launched showing Interlaken at map zoom 12
And the stub does `text location-notice No position`
And the stub does `frame location-notice 100 400 200 60`
When the user drags the map 100 pt left

@ios
Scenario: Step 63 drags from point to point
Given the app is launched showing Interlaken at map zoom 12
When the user drags the map from 150 pt right of the crosshair to (50, 0) pt from the crosshair
Then `#coordinates-text` shows `46.6863° N, 7.8975° E`
When the user drags the map from the map position Interlaken to the crosshair
Then `#coordinates-text` shows `46.6863° N, 7.8632° E`

@ios
@expect-fail: #map is covered by #choice-dialog
Scenario: Step 63 fails under a dialog
Given the app is launched
And the stub does `dialog A question`
When the user drags the map from the crosshair to 100 pt above the crosshair

@ios
Scenario: Step 64 pans the map to a place near and far
Given the app is launched showing Interlaken at map zoom 12
When the user pans the map to Grindelwald
Then `#coordinates-text` shows `46.6242° N, 8.0414° E`
When the user pans the map to 46.6243° N, 8.0415° E
Then `#coordinates-text` shows `46.6243° N, 8.0415° E`

@ios
Scenario: Step 64 converges where a drag loses its first pt
Given the app is launched showing Interlaken at map zoom 5
And the stub does `slop 8`
# To the south: a finger that goes down would begin on the stub's list, which takes it.
When the user pans the map to 33.9249° S, 18.4241° E
Then `#coordinates-text` shows `33.9249° S, 18.4241° E`

@ios
@expect-fail: after 6 rounds of drags the map centre is 46.6863°, 7.8632°
Scenario: Step 64 fails when the map does not follow the finger
Given the app is launched showing Interlaken at map zoom 12
And the stub does `stiff`
When the user pans the map to Lauterbrunnen

@ios
Scenario: Step 65 flings the map in each direction
Given the app is launched
When the user flings the map left
Then `#stub-log` shows `flung the map left`
When the user flings the map right
Then `#stub-log` shows `flung the map right`
When the user flings the map up
Then `#stub-log` shows `flung the map up`
When the user flings the map down
Then `#stub-log` shows `flung the map down`

@ios
@expect-fail: found `flung the map left`
Scenario: Step 65 is seen in the wrong direction
Given the app is launched
When the user flings the map left
Then `#stub-log` shows `flung the map right`

@ios
Scenario: Step 66 pinches about the crosshair and about a point
Given the app is launched showing Interlaken at map zoom 12
When the user pinches the map to zoom in by 1 level
Then `#stub-log` shows `pinched to zoom 13.0`
And `#coordinates-text` shows `46.6863° N, 7.8632° E`
When the user pinches the map to zoom out by 3 levels
Then `#stub-log` shows `pinched to zoom 10.0`
When the user pinches the map to zoom in by 2 levels about 100 pt right of the crosshair
Then `#stub-log` shows `pinched to zoom 12.0`
And `#coordinates-text` shows `46.6863° N, 7.9662° E`

@ios
@expect-fail: found `pinched to zoom 11.0`
Scenario: Step 66 is seen in the wrong direction
Given the app is launched showing Interlaken at map zoom 12
When the user pinches the map to zoom out by 1 level
Then `#stub-log` shows `pinched to zoom 13.0`

@ios
Scenario: Step 67 double-taps the map once
Given the app is launched showing Interlaken at map zoom 12
When the user double-taps the map at the crosshair
Then `#stub-log` shows `double-tapped to zoom 13.0`
And `#coordinates-text` shows `46.6863° N, 7.8632° E`
When the user double-taps the map at 100 pt right of the crosshair
Then `#stub-log` shows `double-tapped to zoom 14.0`
And `#coordinates-text` shows `46.6863° N, 7.8718° E`

@ios
@expect-fail: found `double-tapped to zoom 13.0`
Scenario: Step 67 is no single tap
Given the app is launched showing Interlaken at map zoom 12
When the user double-taps the map at the crosshair
Then `#stub-log` shows `tapped the map`

@ios
Scenario: Step 68 taps the map at a point
Given the app is launched showing Interlaken at map zoom 12
When the user taps the map at 100 pt right of the crosshair
Then `#stub-log` shows `tapped the map`
And `#coordinates-text` shows `46.6863° N, 7.8975° E`
When the user taps the map at the map position Interlaken
Then `#coordinates-text` shows `46.6863° N, 7.8632° E`

@ios
@expect-fail: found `46.6863° N, 7.8975° E`
Scenario: Step 68 is seen at another point
Given the app is launched showing Interlaken at map zoom 12
When the user taps the map at 100 pt right of the crosshair
Then `#coordinates-text` shows `46.6863° N, 7.8632° E`

@ios
Scenario: Step 69 turns and tilts with two fingers
Given the app is launched
When the user tries to rotate the map with two fingers
Then `#stub-log` shows `two fingers turned by 45.0`
When the user tries to tilt the map with two fingers
Then `#stub-log` shows `two fingers moved by -100.0`

@ios
@expect-fail: found `two fingers moved by -100.0`
Scenario: Step 69 is seen when it tilts in place of turning
Given the app is launched
When the user tries to tilt the map with two fingers
Then `#stub-log` shows `two fingers turned by 45.0`

@ios
Scenario: Step 74 drags the tape
Given the app is launched
When the user drags the time tape 100 pt left
Then `#stub-log` shows `dragged the tape -100 pt`
And `#stub-needle` shows `13:40`
When the user drags the time tape 60 pt right
Then `#stub-needle` shows `12:40`

@ios
@expect-fail: #stub-needle is not on the screen
Scenario: Step 74 is seen when the tape does not move
Given the app is launched
And the stub does `stiff`
When the user drags the time tape 100 pt left
Then `#stub-needle` shows `13:40`

@ios
Scenario: Step 75 drags the tape until a time is under the needle
Given the app is launched
When the user drags the time tape until the needle is at 02:00
Then `#stub-needle` shows `02:00`
When the user drags the time tape until the needle is at 23:55
Then `#stub-needle` shows `23:55`
When the user drags the time tape until the needle is at 23:50
Then `#stub-needle` shows `23:50`

@ios
Scenario: Step 75 ends between two steps, and the app takes the nearer one
Given the app is launched
When the user drags the time tape until the needle is at 15:22
Then `#stub-needle` shows `15:20`
When the user drags the time tape until the needle is at 15:38
Then `#stub-needle` shows `15:40`

@ios
Scenario: Step 75 converges where a drag loses its first pt
Given the app is launched
And the stub does `slop 8`
When the user drags the time tape until the needle is at 05:35
Then `#stub-needle` shows `05:35`

@ios
@expect-fail: after 6 rounds of drags the needle is at 2025-12-21 12:00:00.000
Scenario: Step 75 fails when the tape does not follow the finger
Given the app is launched
And the stub does `stiff`
When the user drags the time tape until the needle is at 13:00

@ios
Scenario: Step 77 flings the tape
Given the app is launched
When the user flings the time tape left
Then `#stub-log` shows `flung the tape left`
When the user flings the time tape right
Then `#stub-log` shows `flung the tape right`

@ios
@expect-fail: found `flung the tape right`
Scenario: Step 77 is seen in the wrong direction
Given the app is launched
When the user flings the time tape right
Then `#stub-log` shows `flung the tape left`

@ios
Scenario: Step 78 taps the tape at a time
Given the app is launched
When the user taps the time tape at 13:15
Then `#stub-log` shows `tapped the tape`
And `#stub-needle` shows `13:15`
When the user taps the time tape at 12:50
Then `#stub-needle` shows `12:50`

@ios
@expect-fail: that time is not within the tape's visible span
Scenario: Step 78 fails for a time that is not to be seen
Given the app is launched
When the user taps the time tape at 20:00

@ios
Scenario: Step 80 drags an element from its centre
Given the app is launched
When the user drags `#time-tape` 60 pt left
Then `#stub-needle` shows `13:00`
When the user drags `#now-button` 100 pt up
Then `#stub-log` shows `dragged the tape -60 pt`

@ios
@expect-fail: #nowhere is not on the screen
Scenario: Step 80 fails without its element
Given the app is launched
When the user drags `#nowhere` 60 pt left

@ios
Scenario: Step 81 leaves a page, and does nothing on the map screen
Given the app is launched
When the user goes back
Then `#stub-log` is not shown
When the stub does `page settings-page`
Then `#settings-page` is shown
When the user goes back
Then `#settings-page` is not shown
And `#stub-log` shows `back`

@ios
@expect-fail: #settings-page is shown
Scenario: Step 81 leaves an open dialog first
Given the app is launched
And the stub does `page settings-page`
And the stub does `dialog A question`
When the user goes back
Then `#choice-dialog` is not shown
And `#settings-page` is not shown

@ios
Scenario: Step 82 closes a dialog by a tap beside it
Given the app is launched
And the stub does `dialog A question`
When the user taps outside the dialog
Then `#choice-dialog` is not shown

@ios
@expect-fail: no dialog is open
Scenario: Step 82 fails without a dialog
Given the app is launched
When the user taps outside the dialog

@ios
Scenario: Step 83 swipes a notice away
Given the app is launched
And the stub does `text location-notice No position`
When the user dismisses `#location-notice`
Then `#location-notice` is not shown
And `#stub-log` shows `dismissed location-notice`

@ios
@expect-fail: #now-button is shown
Scenario: Step 83 takes nothing away but a notice
Given the app is launched
When the user dismisses `#now-button`
Then `#now-button` is not shown

@ios
Scenario: Step 84 types one character at a time
Given the app is launched
And the stub does `controls`
When the user types `eig` in `#search-field`
Then `#search-field` shows `eig`
And `#stub-changes` shows `3 changes`
When the user types `er`
Then `#search-field` shows `eiger`
And `#stub-changes` shows `5 changes`

@ios
@expect-fail: no text field has the focus
Scenario: Step 84 fails without a field that has the focus
Given the app is launched
When the user types `eig`

@ios
Scenario: Step 85 replaces the text in one change
Given the app is launched
And the stub does `controls`
When the user types `eig` in `#search-field`
And the user replaces the text of `#search-field` with `46.7, 7.8`
Then `#search-field` shows `46.7, 7.8`
And `#stub-changes` shows `4 changes`

@ios
@expect-fail: found `4 changes`
Scenario: Step 85 is no typing
Given the app is launched
And the stub does `controls`
When the user types `eig` in `#search-field`
And the user replaces the text of `#search-field` with `mur`
Then `#stub-changes` shows `6 changes`

@ios
Scenario: Step 86 presses keys in a field and outside
Given the app is launched
When the user types `eig` in `#search-field`
And the user presses `Backspace`
Then `#search-field` shows `ei`
When the user presses `-` on `#search-field`
Then `#search-field` shows `ei-`
When the user presses `Escape`
Then `#stub-log` shows `key Escape`

@ios
@expect-fail: no key of step 86: F1
Scenario: Step 86 fails for a key that it does not have
Given the app is launched
When the user presses `F1`

@ios
@expect-fail: Tab does not give #now-button the focus
Scenario: Step 86 fails when no key brings the focus
Given the app is launched
When the user presses `Enter` on `#now-button`

@ios
Scenario: Step 87 performs a named action
Given the app is launched
When the user performs the accessibility action `Later` on `#time-tape`
Then `#stub-log` shows `action Later`

@ios
@expect-fail: #time-tape offers no action Sideways
Scenario: Step 87 fails for an action that is not offered
Given the app is launched
When the user performs the accessibility action `Sideways` on `#time-tape`

@ios
Scenario: Step 88 taps a switch only where it must
Given the app is launched
And the stub does `controls`
When the user turns `#stub-switch` on
And the user turns `#stub-switch` on
And the user turns `#stub-switch` off
And the user turns `#stub-switch` off
Then `#stub-switch` is shown

@ios
@expect-fail: #now-button is no switch
Scenario: Step 88 fails for a button
Given the app is launched
When the user turns `#now-button` on

@ios
Scenario: Step 89 moves a slider to its stops
Given the app is launched
When the user moves the slider `#stub-slider` to `50 %`
And the user moves the slider `#stub-slider` to `10 %`
And the user moves the slider `#stub-slider` to `20 %`
Then `#stub-slider` is shown

@ios
@expect-fail: after 6 drags #stub-slider stands at `30 %`, not at `40 %`
Scenario: Step 89 fails when the slider does not move
Given the app is launched
And the stub does `stiff`
When the user moves the slider `#stub-slider` to `40 %`

@ios
@expect-fail: #stub-slider has no stop `45 %`
Scenario: Step 89 fails for a value between the stops
Given the app is launched
When the user moves the slider `#stub-slider` to `45 %`

@ios
Scenario: Step 92 sets the date dialog and confirms nothing
Given the app is launched
And the stub does `controls`
When the user taps `#date-button`
And the user picks 2025-12-24 in the date dialog
Then `#date-dialog` is shown
When the user taps `OK`
Then `#stub-log` shows `picked 2025-12-24`

@ios
@expect-fail: #date-dialog is not open
Scenario: Step 92 fails without the dialog
Given the app is launched
When the user picks 2025-12-24 in the date dialog

@ios
Scenario: Step 93 sets the clock dialog and confirms nothing
Given the app is launched
And the stub does `controls`
When the user taps `#selected-time`
And the user picks 09:05 in the clock dialog
Then `#time-dialog` is shown
When the user taps `OK`
Then `#stub-log` shows `picked 09:05`

@ios
@expect-fail: #time-dialog is not open
Scenario: Step 93 fails in the other dialog
Given the app is launched
And the stub does `controls`
When the user taps `#date-button`
And the user picks 09:05 in the clock dialog

@ios
Scenario: Step 94 types into the field that the search opens, and 1 s passes
Given the app is launched
And the stub does `controls`
When the user searches for `eiger`
Then `#search-field` shows `eiger`
When the clock reaches 2 s
Then `#stub-changes` shows `5 changes`

@ios
@expect-fail: the clock is past that
Scenario: Step 94 takes 1 s
Given the app is launched
And the stub does `controls`
When the user searches for `eiger`
And the clock reaches 1.9 s

@ios
Scenario: Step 95 selects a date
Given the app is launched
And the stub does `controls`
When the user selects the date 2025-06-21
Then `#stub-log` shows `picked 2025-06-21`
And `#date-dialog` is not shown

@ios
@expect-fail: #date-button is not on the screen
Scenario: Step 95 fails without the date chip
Given the app is launched
When the user selects the date 2025-06-21

@ios
Scenario: Step 96 selects a time
Given the app is launched
And the stub does `controls`
When the user selects the time 02:30
Then `#stub-log` shows `picked 02:30`
And `#time-dialog` is not shown

@ios
@expect-fail: found `picked 02:30`
Scenario: Step 96 is seen at another time
Given the app is launched
And the stub does `controls`
When the user selects the time 02:30
Then `#stub-log` shows `picked 02:35`

@ios
Scenario: Step 97 chooses an option of an entry by its label
Given the app is launched
And the stub does `page settings-page`
And the stub does `entry setting-coordinates Coordinates`
And the stub does `entry setting-start-at Start at`
When the user chooses `High` for `Start at`
Then `#setting-start-at` shows `Start at High`
And `#setting-coordinates` shows `Coordinates Low`
And `#choice-dialog` is not shown

@ios
@expect-fail: the Settings page has no entry `Colour`
Scenario: Step 97 fails without the entry
Given the app is launched
And the stub does `page settings-page`
And the stub does `entry setting-coordinates Coordinates`
When the user chooses `High` for `Colour`

@ios
@expect-fail: `Highest` is not on the screen
Scenario: Step 97 fails without the option
Given the app is launched
And the stub does `page settings-page`
And the stub does `entry setting-coordinates Coordinates`
When the user chooses `Highest` for `Coordinates`

@ios
Scenario: Steps 98 and 99 scroll a list there and back
Given the app is launched
And the stub does `text far-1 1`
And the stub does `text far-2 2`
And the stub does `text far-3 3`
And the stub does `text far-4 4`
And the stub does `text far-5 5`
And the stub does `text far-6 6`
And the stub does `text far-7 7`
And the stub does `text far-8 8`
When the user scrolls `#map-screen` down by 88 pt
And the user scrolls `#map-screen` up by 40 pt
And the user scrolls `#map-screen` until `#far-8` is in view
And the user scrolls `#map-screen` until `#coordinates-text` is in view
Then `#far-8` is shown

@ios
@expect-fail: #offline-page does not scroll
Scenario: Step 98 fails for a list that has room
Given the app is launched
And the stub does `page offline-page`
When the user scrolls `#offline-page` down by 100 pt

@ios
@expect-fail: #nowhere is not in the list
Scenario: Step 99 fails for an element that the list does not have
Given the app is launched
And the stub does `text far-1 1`
And the stub does `text far-2 2`
And the stub does `text far-3 3`
And the stub does `text far-4 4`
And the stub does `text far-5 5`
And the stub does `text far-6 6`
And the stub does `text far-7 7`
And the stub does `text far-8 8`
When the user scrolls `#map-screen` until `#nowhere` is in view

@ios
Scenario: Step 221 notes a text and bounds
Given the app is launched
When the text of `#now-button` is noted as `before`
And the bounds of `#now-button` are noted as `place`
Then `#now-button` shows `Now`

@ios
@expect-fail: #nowhere is not on the screen
Scenario: Step 221 fails without its element
Given the app is launched
When the text of `#nowhere` is noted as `before`
