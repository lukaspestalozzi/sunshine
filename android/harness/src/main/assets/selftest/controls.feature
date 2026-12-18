Feature: selftest-controls

  # The steps of taps, typing, keys and controls of package 10 (STEPS.md 6.9) against the stub's
  # controls, Material 3's own components (stub/StubControls.kt): each step passing and failing.
  # The stages are in stages/controls*.json; each control appends what the user did to it to
  # `#sunshine-headline`.

  @android @stage-controls
  Scenario: Step 80 drags an element from its centre by that many pt
    Given the app is launched
    When the user drags `#sun-panel` 100 pt up
    And the user drags `#sun-panel` 40 pt right
    Then `#sunshine-headline` shows `log launched drag:0,-100 drag:40,0`

  # fails with: no element `#first-run-hint` on the screen
  @android @stage-controls @fails-at-2
  Scenario: Step 80 fails on an element that is not on the screen
    Given the app is launched
    When the user drags `#first-run-hint` 100 pt up

  @android @stage-controls
  Scenario: Step 83 swipes a notice away
    Given the app is launched
    Then `#location-notice` is shown
    When the user dismisses `#location-notice`
    Then `#location-notice` is not shown
    And `#sunshine-headline` shows `log launched notice:dismissed`

  # fails with: `#offline-notice` cannot be swiped away: no part of it is on the screen
  @android @stage-controls @fails-at-2
  Scenario: Step 83 fails on a notice that lies off the screen
    Given the app is launched
    When the user dismisses `#offline-notice`

  @android @stage-controls
  Scenario: Step 84 types into the focused field one character at a time
    Given the app is launched
    When the user types `eig`
    Then `#search-field` shows `eig`
    And `#sunshine-headline` shows `log launched change:e change:ei change:eig`

  @android @stage-controls-unfocused
  Scenario: Step 84 types into a field that it focuses first
    Given the app is launched
    When the user types `ab` in `#search-field`
    Then `#search-field` shows `ab`
    And `#sunshine-headline` shows `log change:a change:ab`

  # fails with: no text field has the keyboard focus, so `eig` cannot be typed
  @android @stage-controls-unfocused @fails-at-2
  Scenario: Step 84 fails without a focused field
    Given the app is launched
    When the user types `eig`

  # fails with: `#map` is no text field and holds none
  @android @stage-controls-unfocused @fails-at-2
  Scenario: Step 84 fails on an element that is no text field
    Given the app is launched
    When the user types `eig` in `#map`

  @android @stage-controls
  Scenario: Step 85 replaces the whole text in one change
    Given the app is launched
    When the user types `ei`
    And the user replaces the text of `#search-field` with `zermatt`
    Then `#search-field` shows `zermatt`
    And `#sunshine-headline` shows `log launched change:e change:ei change:zermatt`

  # fails with: `#setting-keep-screen-on` is no text field and holds none
  @android @stage-controls @fails-at-2
  Scenario: Step 85 fails on an element that is no text field
    Given the app is launched
    When the user replaces the text of `#setting-keep-screen-on` with `zermatt`

  @android @stage-controls
  Scenario: Step 86 presses Backspace in the focused field
    Given the app is launched
    When the user types `ei`
    And the user presses `Backspace`
    Then `#search-field` shows `e`
    And `#sunshine-headline` shows `log launched change:e change:ei change:e`

  @android @stage-controls
  Scenario: Step 86 presses keys on an element that it focuses first
    Given the app is launched
    When the user presses `+` on `#map`
    And the user presses `Shift+Tab` on `#map`
    And the user presses `ArrowLeft` on `#map`
    Then `#sunshine-headline` shows `log launched focus:map key:PLUS key:shift+TAB focus:map key:DPAD_LEFT`

  # fails with: step 86 has no key `F5`
  @android @stage-controls @fails-at-2
  Scenario: Step 86 fails on a key that it does not have
    Given the app is launched
    When the user presses `F5` on `#map`

  @android @stage-controls
  Scenario: Step 87 performs an accessibility action as the screen reader does
    Given the app is launched
    When the user performs the accessibility action `Zoom in` on `#map`
    And the user performs the accessibility action `Zoom out` on `#map`
    Then `#sunshine-headline` shows `log launched action:Zoom in action:Zoom out`

  # fails with: `#map` offers no accessibility action `Rotate`
  @android @stage-controls @fails-at-2
  Scenario: Step 87 fails on an action that the element does not offer
    Given the app is launched
    When the user performs the accessibility action `Rotate` on `#map`

  @android @stage-controls
  Scenario: Step 88 taps a switch only when it is in the other state
    Given the app is launched
    When the user turns `#setting-keep-screen-on` on
    And the user turns `#setting-keep-screen-on` on
    And the user turns `#setting-keep-screen-on` off
    And the user turns `#setting-keep-screen-on` off
    Then `#sunshine-headline` shows `log launched switch:on switch:off`

  # fails with: `#map` is no switch: it has no on/off state
  @android @stage-controls @fails-at-2
  Scenario: Step 88 fails on an element that is no switch
    Given the app is launched
    When the user turns `#map` on

  @android @stage-controls
  Scenario: Step 89 drags a slider to a stop and lets go
    Given the app is launched
    When the user moves the slider `#setting-overlay-opacity` to `80 %`
    Then `#setting-overlay-opacity-value` shows `80 %`
    When the user moves the slider `#setting-overlay-opacity` to `20 %`
    Then `#setting-overlay-opacity-value` shows `20 %`
    And `#sunshine-headline` shows `log launched slider:80 % slider:20 %`

  # fails with: the slider `#setting-overlay-opacity` has no stop whose value text is `85 %`
  @android @stage-controls @fails-at-2
  Scenario: Step 89 fails on a value that the slider has no stop for
    Given the app is launched
    When the user moves the slider `#setting-overlay-opacity` to `85 %`

  @android @stage-controls
  Scenario: Steps 90 and 91 hold a slider at a stop and let go of it later
    Given the app is launched
    When the user moves the slider `#setting-overlay-opacity` to `30 %` without letting go
    Then `#setting-overlay-opacity-value` shows `30 %`
    And `#sunshine-headline` shows `log launched`
    When the user lets go of the slider
    Then `#sunshine-headline` shows `log launched slider:30 %`

  # fails with: `#map` is no slider: it has no range
  @android @stage-controls @fails-at-2
  Scenario: Step 90 fails on an element that is no slider
    Given the app is launched
    When the user moves the slider `#map` to `30 %` without letting go

  # fails with: no slider is held (step 90 holds one)
  @android @stage-controls @fails-at-2
  Scenario: Step 91 fails when no slider is held
    Given the app is launched
    When the user lets go of the slider

  @android @stage-controls-dialogs
  Scenario: Step 92 picks a day of another year in the date dialog without confirming
    Given the app is launched
    When the user taps `#date-button`
    And the user picks 2026-06-21 in the date dialog
    Then `#date-dialog` is shown
    And `#date-button` shows `2025-12-21`
    When the user taps `#date-dialog-ok`
    Then `#date-button` shows `2026-06-21`

  # Emulator round 11: in landscape the dialog shows two rows of its list of years, and the list's
  # entries above and below them are placed but hidden. On the emulator only: on the JVM
  # (Robolectric) the dialog's window lays itself out again at every frame once its list of years
  # is open in landscape, and the wait for idle never ends.
  @android @emulator @stage-controls-dialogs
  Scenario: Step 92 picks a day of another year in the date dialog in landscape
    Given the app is launched
    When the device is rotated to landscape
    And the user taps `#date-button`
    And the user picks 2026-06-21 in the date dialog
    And the user taps `#date-dialog-ok`
    Then `#date-button` shows `2026-06-21`

  @android @stage-controls-dialogs
  Scenario: Step 92 picks a day of the shown month and of an earlier month
    Given the app is launched
    When the user taps `#date-button`
    And the user picks 2025-12-05 in the date dialog
    And the user picks 2025-10-03 in the date dialog
    And the user taps `#date-dialog-ok`
    Then `#date-button` shows `2025-10-03`

  # fails with: the date dialog's list of years has no year 1999
  @android @stage-controls-dialogs @fails-at-3
  Scenario: Step 92 fails on a year that the dialog does not offer
    Given the app is launched
    When the user taps `#date-button`
    And the user picks 1999-06-21 in the date dialog

  # fails with: no date dialog is open
  @android @stage-controls-dialogs @fails-at-2
  Scenario: Step 92 fails without an open date dialog
    Given the app is launched
    When the user picks 2026-06-21 in the date dialog

  @android @stage-controls-dialogs
  Scenario: Step 93 sets the dial to an hour and a minute between its marks
    Given the app is launched
    When the user taps `#selected-time`
    And the user picks 15:47 in the clock dialog
    And the user taps `#time-dialog-ok`
    Then `#selected-time` shows `15:47`

  @android @stage-controls-dialogs
  Scenario: Step 93 sets the dial to a minute on its marks
    Given the app is launched
    When the user taps `#selected-time`
    And the user picks 02:40 in the clock dialog
    And the user picks 21:45 in the clock dialog
    And the user taps `#time-dialog-ok`
    Then `#selected-time` shows `21:45`

  @android @stage-controls-dialogs
  Scenario: Step 93 types the time in the clock dialog's keyboard form
    Given the app is launched
    When the user taps `#selected-time`
    And the user taps `Keyboard`
    And the user picks 02:40 in the clock dialog
    And the user taps `#time-dialog-ok`
    Then `#selected-time` shows `02:40`

  # fails with: no clock dialog is open
  @android @stage-controls-dialogs @fails-at-2
  Scenario: Step 93 fails without an open clock dialog
    Given the app is launched
    When the user picks 15:47 in the clock dialog

  @android @stage-controls-dialogs
  Scenario: Step 82 closes the date dialog without its pick
    Given the app is launched
    When the user taps `#date-button`
    And the user picks 2026-06-21 in the date dialog
    And the user taps outside the dialog
    Then `#date-dialog` is not shown
    And `#date-button` shows `2025-12-21`
    And `#sunshine-headline` shows `log date:dismissed`

  @android @stage-controls-dialogs
  Scenario: Step 82 closes the clock dialog without its pick
    Given the app is launched
    When the user taps `#selected-time`
    And the user picks 15:47 in the clock dialog
    And the user taps outside the dialog
    Then `#time-dialog` is not shown
    And `#selected-time` shows `12:00`
    And `#sunshine-headline` shows `log time:dismissed`

  # fails with: no dialog is open, so there is nothing to tap outside of
  @android @stage-controls-dialogs @fails-at-2
  Scenario: Step 82 fails without an open dialog
    Given the app is launched
    When the user taps outside the dialog

  @android @stage-controls
  Scenario: Step 94 taps the search pill, types and lets 1 s pass
    Given the app is launched
    When the user searches for `eig`
    Then `#sunshine-headline` shows `log launched change:e change:ei change:eig 1s`

  # fails with: no text field has the keyboard focus, so `eig` cannot be typed
  @android @stage-controls-unfocused @fails-at-2
  Scenario: Step 94 fails without a field that takes the text
    Given the app is launched
    When the user searches for `eig`

  @android @stage-controls-dialogs
  Scenario: Step 95 selects a date and confirms it
    Given the app is launched
    When the user selects the date 2026-06-21
    Then `#date-dialog` is not shown
    And `#date-button` shows `2026-06-21`

  # fails with: the date dialog's list of years has no year 2101
  @android @stage-controls-dialogs @fails-at-2
  Scenario: Step 95 fails on a date that the dialog does not offer
    Given the app is launched
    When the user selects the date 2101-01-01

  @android @stage-controls-dialogs
  Scenario: Step 96 selects a time and confirms it
    Given the app is launched
    When the user selects the time 15:47
    Then `#time-dialog` is not shown
    And `#selected-time` shows `15:47`

  # fails with: no clock dialog is open
  @android @stage-controls @fails-at-2
  Scenario: Step 96 fails when the time button opens no clock dialog
    Given the app is launched
    When the user selects the time 15:47

  @android @stage-controls
  Scenario: Step 97 chooses an option for a choice entry
    Given the app is launched
    When the user chooses `Swiss grid LV95` for `Coordinates`
    Then `#choice-dialog` is not shown
    And `#setting-coordinates` shows `Coordinates Swiss grid LV95`
    And `#sunshine-headline` shows `log launched choice:Coordinates=Swiss grid LV95`

  # fails with: the choice dialog of `Coordinates` has no option `Mercator`
  @android @stage-controls @fails-at-2
  Scenario: Step 97 fails on an option that the entry does not offer
    Given the app is launched
    When the user chooses `Mercator` for `Coordinates`

  # fails with: the Settings page has no choice entry `Units`
  @android @stage-controls @fails-at-2
  Scenario: Step 97 fails on an entry that the page does not have
    Given the app is launched
    When the user chooses `Metric` for `Units`

  @android @stage-controls-scroll
  Scenario: Step 98 scrolls the scrolling element by that many pt
    Given the app is launched
    When the user scrolls `#settings-page` down by 100 pt
    Then `#sunshine-headline` shows `offset:100`
    When the user scrolls `#settings-page` up by 40 pt
    Then `#sunshine-headline` shows `offset:60`

  # fails with: no element `#first-run-hint` on the screen
  @android @stage-controls-scroll @fails-at-2
  Scenario: Step 98 fails on an element that is not on the screen
    Given the app is launched
    When the user scrolls `#first-run-hint` down by 100 pt

  @android @stage-controls-scroll
  Scenario: Step 99 scrolls until an element is wholly in view
    Given the app is launched
    When the user scrolls `#settings-page` until `#setting-shade-resolution` is in view
    Then `#sunshine-headline` shows `offset:376`
    When the user scrolls `#settings-page` until `#settings-title` is in view
    Then `#sunshine-headline` shows `offset:48`

  @android @stage-controls-scroll
  Scenario: Step 99 pages through a lazy list until an element is composed and in view
    Given the app is launched
    When the user scrolls `#search-results` until `#search-result-25` is in view
    Then `#search-result-25` is shown
    When the user scrolls `#search-results` until `#search-result-1` is in view
    Then `#search-result-1` is shown

  # fails with: `#search-result-31` did not come into view in `#search-results`
  @android @stage-controls-scroll @fails-at-2
  Scenario: Step 99 fails on an element that never comes into view
    Given the app is launched
    When the user scrolls `#search-results` until `#search-result-31` is in view

  @android @stage-controls
  Scenario: Step 221 notes a text and bounds
    Given the app is launched
    When the text of `#sunshine-headline` is noted as `log`
    And the bounds of `#sun-panel` are noted as `panel`
    Then `#sunshine-headline` shows `log launched`

  # fails with: no element `#first-run-hint` on the screen
  @android @stage-controls @fails-at-2
  Scenario: Step 221 fails on an element that is not on the screen
    Given the app is launched
    When the bounds of `#first-run-hint` are noted as `hint`

  @android @stage-controls-back
  Scenario: Step 81 with the keyboard shown first hides it, then goes back in the app
    Given the app is launched
    When the user goes back
    Then `#sunshine-headline` shows `log launched`
    When the user goes back
    Then `#sunshine-headline` shows `log launched back`

  @android @stage-controls
  Scenario: Step 81 closes an open dialog
    Given the app is launched
    When the user taps `#setting-coordinates`
    Then `#choice-dialog` is shown
    When the user goes back
    Then `#choice-dialog` is not shown

  @android @stage-controls-back-early
  Scenario: Step 81 with predictive back hides the keyboard before the app's pre-IME key handling
    Given the app is launched
    When the user goes back
    Then the on-screen keyboard is not shown
    And `#sunshine-headline` shows `log`

  @android @stage-controls-back-overlay
  Scenario: Step 81 goes to the app's back callback of overlay priority before the keyboard
    Given the app is launched
    When the user goes back
    Then `#sunshine-headline` shows `log overlay-back`

  @android @stage-controls-back-finish
  Scenario: Step 81 on an app that finishes its activity makes the next start a launch
    Given the app is launched
    When the user goes back
    And the app is launched
    Then `#sunshine-headline` shows `log launched back launched`

  @android @stage-controls-back-none
  Scenario: Step 81 without a back of the app ends its activity as the platform does
    Given the app is launched
    When the user goes back
    And the app is launched
    Then `#sunshine-headline` shows `log launched launched`

  # fails with: the app is not in the foreground, so the user cannot go back in it
  @android @stage-controls-back-none @fails-at-3
  Scenario: Step 81 fails when the app is not in the foreground
    Given the app is launched
    When the user goes back
    And the user goes back
