# The self-test of the steps of taps, typing, keys and controls (openspec/STEPS.md 6.9): 80 to 82, 84
# to 99 and 221. Written by hand, in the generator's format; it runs against the stub page, staged by
# the scripts of stage/controls-*.js. Package 10.
Feature: controls

@web @stage-controls-drag
Scenario: A drag of an element starts at its centre and moves in steps of at most 20 pt
Given the app is launched
When the user drags `#sun-panel` 100 pt left
Then `#sun-state` shows `sun-panel: a touch from (0, 0) of the centre, 5 moves, by (-100, 0)`
And `#sunshine-headline` shows `one second after the drag of sun-panel`
When the user drags `#details` 30 pt down
Then `#sun-state` shows `details: a touch from (0, 0) of the centre, 2 moves, by (0, 30)`

@web @stage-controls-drag @fails-at-2
Scenario: A drag of an element that is not shown fails
Given the app is launched
When the user drags `#date-button` 10 pt up

@web @stage-controls-drag @fails-at-2
Scenario: A drag of an element whose centre lies outside the window fails
Given the app is launched
When the user drags `#tape-progress` 10 pt right

@web @stage-controls-back
Scenario: Back is the browser's back button
Given the app is launched
When the user taps `#settings-button`
Then `#sun-state` shows `Settings`
When the user goes back
Then `#sun-state` shows `the map, after back`

@web @stage-controls-back @fails-at-3
Scenario: Back on the map leaves the page, and the app no longer runs
Given the app is launched
When the user goes back
Then `#map-screen` is shown

@web @stage-controls-dialog
Scenario: A tap outside the dialog lands on its backdrop
Given the app is launched
Then `#choice-dialog` is shown
When the user taps outside the dialog
Then `#sun-state` shows `closed by a tap at (4, 4)`
And `#choice-dialog` is not shown

@web @stage-controls-no-dialog @fails-at-2
Scenario: A tap outside the dialog needs an open dialog
Given the app is launched
When the user taps outside the dialog

@web @fails-at-2
Scenario: A tap outside the dialog needs one open dialog
Given the app is launched
When the user taps outside the dialog

@web @stage-controls-fields
Scenario: Typing changes the text once per character
Given the app is launched
When the user types `eig` in `#search-field`
Then `#search-notice` shows `3 changes: eig`
And `#search-none-found` shows `e|ei|eig`
When the user types `er`
Then `#search-notice` shows `5 changes: eiger`
And `#search-attribution` shows `no pause`

@web @stage-controls-fields
Scenario: Typing puts in characters that no key of the keyboard has
Given the app is launched
When the user types `mürt 46°41′` in `#search-field`
Then `#search-notice` shows `11 changes: mürt 46°41′`

@web @stage-controls-fields
Scenario: Typing reaches the field inside a wrapper
Given the app is launched
When the user types `zz` in `#search-page`
Then `#search-results` shows `inner: zz`

@web @stage-controls-fields @fails-at-2
Scenario: Typing needs a field with the keyboard focus
Given the app is launched
When the user types `eig`

@web @stage-controls-fields @fails-at-2
Scenario: Typing into an element that is no field fails
Given the app is launched
When the user types `eig` in `#sun-state`

@web @stage-controls-fields
Scenario: Replacing the text is one change
Given the app is launched
When the user types `eig` in `#search-field`
And the user replaces the text of `#search-field` with `scheidegg`
Then `#search-notice` shows `4 changes: scheidegg`
And `#search-none-found` shows `e|ei|eig|scheidegg`

@web @stage-controls-fields @fails-at-2
Scenario: Replacing the text of an element that is no field fails
Given the app is launched
When the user replaces the text of `#now-button` with `zzz`

@web @stage-controls-fields
Scenario: A search taps the search pill, types the text and lets 1 s pass
Given the app is launched
When the user searches for `eiger`
Then `#search-notice` shows `5 changes: eiger`
And `#search-attribution` shows `paused at eiger`

@web @stage-controls-keys @fails-at-2
Scenario: A search fails when the search pill puts no field into focus
Given the app is launched
When the user searches for `eiger`

@web @stage-controls-keys
Scenario: A key goes to the target, focused first
Given the app is launched
When the user presses `Escape` on `#now-button`
Then `#sun-state` shows `Escape on now-button`
When the user presses `Space`
Then `#sun-state` shows `Space on now-button`
When the user presses `Shift+Tab` on `#settings-button`
Then `#sun-state` shows `Shift+Tab on settings-button`
When the user presses `Enter` on `#search-field`
Then `#sun-state` shows `Enter on search-field`
When the user presses `Backspace`
Then `#sun-state` shows `Backspace on search-field`
When the user presses `=` on `#now-button`
Then `#sun-state` shows `= on now-button`

@web @stage-controls-keys
Scenario: A key on the map is followed by the settle second
Given the app is launched
When the user presses `+` on `#map`
Then `#sun-state` shows `+ on map`
And `#sunshine-headline` shows `one second after a key on map`

@web @stage-controls-keys
Scenario: A key on the focused map is followed by the settle second
Given the app is launched
When the user presses `ArrowUp` on `#map`
And 2 s pass
Then `#sunshine-headline` shows `one second after a key on map`
When the user presses `-`
Then `#sun-state` shows `- on map`
And `#sunshine-headline` shows `one second after a key on map`

@web @stage-controls-keys
Scenario: A key elsewhere is followed by no settle second
Given the app is launched
When the user presses `ArrowLeft` on `#time-tape`
Then `#sun-state` shows `ArrowLeft on time-tape`
And `#sunshine-headline` shows `waiting`
When 1 s passes
Then `#sunshine-headline` shows `one second after a key on time-tape`

@web @stage-controls-keys @fails-at-2
Scenario: A key that the step does not list fails
Given the app is launched
When the user presses `Delete` on `#now-button`

@web @stage-controls-keys @fails-at-2
Scenario: A key on an element that is not there fails
Given the app is launched
When the user presses `Tab` on `#first-run-hint`

@web @stage-controls-keys
Scenario: An accessibility action is the key that the element's description names
Given the app is launched
When the user performs the accessibility action `Zoom in` on `#map`
Then `#sun-state` shows `+ on map`
And `#sunshine-headline` shows `one second after a key on map`
When the user performs the accessibility action `Zoom out` on `#map`
Then `#sun-state` shows `- on map`
When the user performs the accessibility action `Later` on `#time-tape`
Then `#sun-state` shows `ArrowRight on time-tape`
When the user performs the accessibility action `Earlier` on `#time-tape`
Then `#sun-state` shows `ArrowLeft on time-tape`

@web @stage-controls-keys
Scenario: An accessibility action on the tape is followed by no settle second
Given the app is launched
When the user performs the accessibility action `Later` on `#time-tape`
Then `#sunshine-headline` shows `waiting`

@web @stage-controls-keys @fails-at-2
Scenario: An accessibility action that the description does not name fails
Given the app is launched
When the user performs the accessibility action `Rotate` on `#map`

@web @stage-controls-keys @fails-at-2
Scenario: An accessibility action on an element without a description fails
Given the app is launched
When the user performs the accessibility action `Later` on `#now-button`

@web @stage-controls-switch
Scenario: A switch is tapped only when it is not yet in the state
Given the app is launched
When the user turns `#setting-keep-screen-on` on
Then `#clear-saved-message` shows `on after 1 taps`
When the user turns `#setting-keep-screen-on` on
Then `#clear-saved-message` shows `on after 1 taps`
When the user turns `#setting-keep-screen-on` off
Then `#clear-saved-message` shows `off after 2 taps`

@web @stage-controls-switch
Scenario: A switch inside a wrapper is turned
Given the app is launched
When the user turns `#debug-switch-tiles` on
Then `#setting-start-at-note` shows `on after 0 taps`
When the user turns `#debug-switch-tiles` off
Then `#setting-start-at-note` shows `off after 1 taps`

@web @stage-controls-switch @fails-at-2
Scenario: Turning an element that is no switch fails
Given the app is launched
When the user turns `#now-button` on

@web @stage-controls-switch @fails-at-2
Scenario: Turning a switch that is neither on nor off fails
Given the app is launched
When the user turns `#debug-switch-timings` on

@web @stage-controls-slider
Scenario: A slider is moved to a value text above its value and let go
Given the app is launched
When the user moves the slider `#setting-overlay-opacity` to `80 %`
Then `#setting-overlay-opacity-value` shows `80 %`
And `#setting-start-at-note` shows `let go at 80 %`

@web @stage-controls-slider
Scenario: A slider is moved to a value text below its value
Given the app is launched
When the user moves the slider `#setting-overlay-opacity` to `20 %`
Then `#setting-overlay-opacity-value` shows `20 %`
And `#setting-start-at-note` shows `let go at 20 %`
When the user moves the slider `#setting-overlay-opacity` to `90 %`
Then `#setting-overlay-opacity-value` shows `90 %`

@web @stage-controls-slider
Scenario: A slider inside a wrapper is moved
Given the app is launched
When the user moves the slider `#custom-sun-shade-step` to `45 min`
Then `#custom-sun-shade-step-value` shows `45 min`

@web @stage-controls-slider
Scenario: A slider is held at a value text and then let go
Given the app is launched
When the user moves the slider `#setting-overlay-opacity` to `30 %` without letting go
Then `#setting-overlay-opacity-value` shows `30 %`
And `#setting-start-at-note` shows `held`
When the user lets go of the slider
Then `#setting-start-at-note` shows `let go at 30 %`

@web @stage-controls-slider @fails-at-2
Scenario: A value text that no stop of the slider has fails
Given the app is launched
When the user moves the slider `#setting-overlay-opacity` to `95 %`

@web @stage-controls-slider @fails-at-2
Scenario: Letting go of a slider needs one that is held
Given the app is launched
When the user lets go of the slider

@web @stage-controls-slider @fails-at-3
Scenario: A slider cannot be moved while another one is held
Given the app is launched
When the user moves the slider `#setting-overlay-opacity` to `30 %` without letting go
And the user moves the slider `#custom-sun-shade-step` to `45 min`

@web @stage-controls-slider @fails-at-2
Scenario: Moving an element that is no slider fails
Given the app is launched
When the user moves the slider `#now-button` to `80 %`

@web @stage-controls-dates
Scenario: A date is picked in the date dialog with its own month buttons
Given the app is launched
When the user taps `#date-button`
And the user picks 2026-02-14 in the date dialog
Then `#sun-state` shows `picked 2026-02-14`
And `#sunshine-headline` shows `2 turns`
And `#date-button` shows `2025-12-21`
When the user taps `#date-dialog-ok`
Then `#date-button` shows `2026-02-14`

@web @stage-controls-dates
Scenario: A date of the month shown is picked without turning
Given the app is launched
When the user taps `#date-button`
And the user picks 2025-12-01 in the date dialog
Then `#sun-state` shows `picked 2025-12-01`
And `#sunshine-headline` shows `0 turns`

@web @stage-controls-dates
Scenario: A date is selected with the date chip, the dialog and OK
Given the app is launched
When the user selects the date 2025-11-30
Then `#date-button` shows `2025-11-30`
And `#sunshine-headline` shows `1 turns`
When the user selects the date 2000-01-01
Then `#date-button` shows `2000-01-01`
When the user selects the date 2100-12-31
Then `#date-button` shows `2100-12-31`

@web @stage-controls-dates @stage-controls-dates-moving
Scenario: A date is picked while the month buttons move from month to month
Given the app is launched
When the user selects the date 2026-04-10
Then `#date-button` shows `2026-04-10`
And `#sunshine-headline` shows `4 turns`
When the user selects the date 2025-01-31
Then `#date-button` shows `2025-01-31`
And `#sunshine-headline` shows `19 turns`

@web @stage-controls-dates @fails-at-3
Scenario: A date outside the dialog's range fails
Given the app is launched
When the user taps `#date-button`
And the user picks 2101-01-01 in the date dialog

@web @stage-controls-dates @fails-at-3
Scenario: A disabled day fails
Given the app is launched
When the user taps `#date-button`
And the user picks 2025-12-25 in the date dialog

@web @stage-controls-dates @fails-at-2
Scenario: Picking a date needs the open date dialog
Given the app is launched
When the user picks 2025-12-24 in the date dialog

@web @stage-controls-dates
Scenario: A time is picked in the clock dialog with its hour and minute
Given the app is launched
When the user taps `#selected-time`
And the user picks 02:30 in the clock dialog
Then `#sun-state` shows `minute 30`
And `#selected-time` shows `12:00`
When the user taps `#time-dialog-ok`
Then `#selected-time` shows `02:30`

@web @stage-controls-dates
Scenario: A time is selected with the time chip, the dialog and OK
Given the app is launched
When the user selects the time 21:45
Then `#selected-time` shows `21:45`
When the user selects the time 00:00
Then `#selected-time` shows `00:00`

@web @stage-controls-dates @fails-at-2
Scenario: Picking a time needs the open clock dialog
Given the app is launched
When the user picks 02:30 in the clock dialog

@web @stage-controls-choice
Scenario: A choice is made for an entry of the Settings page
Given the app is launched
When the user chooses `Fast` for `Shade resolution`
Then `#setting-shade-resolution` shows `Shade resolution Fast`
And `#choice-dialog` is not shown
When the user chooses `Degrees, minutes, seconds` for `Coordinates`
Then `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`

@web @stage-controls-choice @fails-at-2
Scenario: A choice for an entry that the Settings page does not have fails
Given the app is launched
When the user chooses `Fast` for `Resolution`

@web @stage-controls-choice @fails-at-2
Scenario: A choice for a label that is no entry fails
Given the app is launched
When the user chooses `Fast` for `Map`

@web @stage-controls-choice @fails-at-2
Scenario: A choice of an option that the dialog does not offer fails
Given the app is launched
When the user chooses `Slow` for `Shade resolution`

@web @stage-controls-scroll
Scenario: An element is scrolled down and up
Given the app is launched
When the user scrolls `#settings-page` down by 100 pt
Then `#sun-state` shows `scrolled to 100`
When the user scrolls `#settings-page` up by 40 pt
Then `#sun-state` shows `scrolled to 60`

@web @stage-controls-scroll @fails-at-2
Scenario: Scrolling an element that is not there fails
Given the app is launched
When the user scrolls `#first-run-hint` down by 100 pt

@web @stage-controls-scroll
Scenario: An element is scrolled until a target inside it is in view
Given the app is launched
When the user scrolls `#settings-page` until `#about-version` is in view
Then `#sun-state` shows `scrolled to 1320`

@web @stage-controls-scroll @fails-at-2
Scenario: Scrolling until an element is in view needs it inside the element
Given the app is launched
When the user scrolls `#settings-page` until `#now-button` is in view

@web
Scenario: A text is noted
Given the app is launched
When the text of `#now-button` is noted as `now`
And the text of `#sun-state` is noted as `now`

@web @stage-controls-switch @fails-at-2
Scenario: A text that is not shown cannot be noted
Given the app is launched
When the text of `#first-run-hint` is noted as `hint`

@web
Scenario: Bounds are noted
Given the app is launched
When the bounds of `#now-button` are noted as `now`
