# time-selection Specification

## Purpose

Time selection of spec section 3.2 (TIME-2 to TIME-17): the date and time chips with the date and clock dialogs, the initial selected time and `Now`, the time tape with its steps, look, gestures, exact times and accessibility, the rounding while `Sun & shade` is selected, and the strip with its states, source, updates and progress.

## Requirements

### Requirement: TIME-2 Date and time chips
The panel MUST show the selected time (DOM-16) in two chips: the date chip reads `<weekday> <day> <month>[ <year>]` and the time chip reads `<HH:mm>[ <offset>]`.

#### Scenario: The chips show the selected date and time
@android @ios @web
- GIVEN the app is launched
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`

### Requirement: TIME-2 Date and time chips – date chip
The date chip MUST show the weekday's full English name (`Monday` `Tuesday` `Wednesday` `Thursday` `Friday` `Saturday` `Sunday`); the day of the month without a leading zero; the month's English three-letter name (`Jan` `Feb` `Mar` `Apr` `May` `Jun` `Jul` `Aug` `Sep` `Oct` `Nov` `Dec`); the year (four digits) only when it differs from the current year in the device's time zone.

#### Scenario: The day has no leading zero and another year is shown with the date
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the date 2025-03-09
- THEN `#date-button` shows `Sunday 9 Mar`
- WHEN the user selects the date 2024-07-04
- THEN `#date-button` shows `Thursday 4 Jul 2024`

#### Scenario: The year is compared with the current year in the device's time zone
@android @ios @web
- GIVEN the current time is 2026-01-01 00:30
- AND the app is launched
- THEN `#date-button` shows `Thursday 1 Jan`
- WHEN the user selects the date 2025-12-31
- THEN `#date-button` shows `Wednesday 31 Dec 2025`

### Requirement: TIME-2 Date and time chips – time chip
The time chip MUST show the time as `HH:mm` (DOM-32), followed by the UTC offset valid at the selected instant, written as DOM-18 specifies, only on a day whose UTC offset changes, i.e. when the offset at the day's start differs from the offset at the next day's start.

#### Scenario: The offset is shown only on the day whose offset changes, valid at the selected instant
@android @ios @web
- GIVEN the current time is 2025-03-29 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00`
- WHEN the user selects the date 2025-03-30
- THEN `#date-button` shows `Sunday 30 Mar`
- AND `#selected-time` shows `12:00 UTC+2`
- WHEN the user selects the time 01:30
- THEN `#selected-time` shows `01:30 UTC+1`
- WHEN the user selects the date 2025-03-31
- THEN `#selected-time` shows `01:30`

#### Scenario: The offset is shown on the day the clocks go back
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+1`

#### Scenario: New York on the day its clocks go forward
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the app is launched
- THEN `#date-button` shows `Sunday 9 Mar`
- AND `#selected-time` shows `12:00 UTC-4`

### Requirement: TIME-3 The date/time row
The panel's first row MUST hold the date chip, the time chip and the button `Now` (UI-18). A tap on the date chip MUST open the date dialog (TIME-5); a tap on the time chip MUST open the clock dialog (TIME-7). There is no separate `Date` button.

#### Scenario: The first row holds the two chips and Now, and there is no Date button
@android @ios @web
- GIVEN the app is launched
- THEN `#date-button` lies left of `#selected-time`
- AND `#selected-time` lies left of `#now-button`
- AND `#now-button` shows `Now`
- AND `#date-button` lies above `#sun-state`
- AND `Date` is not shown

#### Scenario: A tap on the date chip opens the date dialog
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21

#### Scenario: A tap on the time chip opens the clock dialog
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 12:00

### Requirement: TIME-4 Initial selected time
When the app starts, the selected time MUST be the current time, truncated to the minute. It MUST NOT follow the clock afterwards. While the app runs it MUST be kept as UI-3, UI-6 and UI-7 specify; it MUST NOT be kept across launches (UI-8).

#### Scenario: The selected time starts at the current time truncated to the minute and does not follow the clock
@android @ios @web
- GIVEN the current time is 2025-12-21 08:05:59
- AND the app is launched
- THEN `#selected-time` shows `08:05`
- AND the time under the needle is 08:05
- WHEN 10 min pass
- THEN `#selected-time` shows `08:05`

#### Scenario: The selected time is kept across a page visit and a rotation
@android @ios @web
- GIVEN the app is launched
- AND the user selects the time 15:30
- WHEN 2 min pass
- AND the user taps `#settings-button`
- AND the user goes back
- THEN `#selected-time` shows `15:30`
- WHEN the device is rotated to landscape
- THEN `#selected-time` shows `15:30`

#### Scenario: The selected time survives the platform ending the app in the background
@android @ios
- GIVEN the app is launched
- AND the user selects the time 15:30
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND 5 min pass
- AND the app returns to the foreground
- THEN `#selected-time` shows `15:30`

#### Scenario: The selected time is not kept across launches
@android @ios @web
- GIVEN the app is launched
- AND the user selects the time 15:30
- WHEN the app is closed
- AND 10 min pass
- AND the app is launched
- THEN `#selected-time` shows `12:10`

### Requirement: TIME-5 Choose the date
The date dialog (TIME-3) MUST be a date picker that follows the platform's conventions, opened with the selected date selected and offering at least the dates from 1 January 2000 to 31 December 2100; it MAY offer more.

#### Scenario: The date dialog opens at the selected date and offers 2000 to 2100
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- AND the date dialog offers the dates from 2000-01-01 to 2100-12-31

### Requirement: TIME-5 Choose the date – confirming and closing
Confirming a date with `OK` MUST select exactly that date, whatever the device's time zone, and keep the selected wall-clock time of day, resolved as DOM-16 says where that date skips or repeats it. `Cancel` and every other way of closing the dialog MUST leave the selected time unchanged.

#### Scenario: Confirming a date keeps the wall-clock time
@android @ios @web
- GIVEN the app is launched
- AND the user selects the time 15:30
- WHEN the user selects the date 2025-06-21
- THEN `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `15:30`

#### Scenario: Confirming a date selects exactly that date west of UTC in the evening
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-12-21 20:00
- AND the app is launched
- WHEN the user selects the date 2025-07-04
- THEN `#date-button` shows `Friday 4 Jul`
- AND `#selected-time` shows `20:00`

#### Scenario: Confirming a date selects exactly that date east of UTC in the early morning
@android @ios @web
- GIVEN the device's time zone is `Asia/Tokyo`
- AND the current time is 2025-12-21 05:00
- AND the app is launched
- WHEN the user selects the date 2025-07-04
- THEN `#date-button` shows `Friday 4 Jul`
- AND `#selected-time` shows `05:00`

#### Scenario: A date that skips the selected time moves it forward by the gap
@android @ios @web
- GIVEN the current time is 2025-03-29 02:30
- AND the app is launched
- WHEN the user selects the date 2025-03-30
- THEN `#date-button` shows `Sunday 30 Mar`
- AND `#selected-time` shows `03:30 UTC+2`

#### Scenario: A date that repeats the selected time takes its first occurrence
@android @ios @web
- GIVEN the current time is 2025-10-25 02:30
- AND the app is launched
- WHEN the user selects the date 2025-10-26
- THEN `#date-button` shows `Sunday 26 Oct`
- AND `#selected-time` shows `02:30 UTC+2`

#### Scenario: Cancel and a tap outside the date dialog leave the selected time unchanged
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2025-06-21 in the date dialog
- AND the user taps `#date-dialog-cancel`
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`
- WHEN the user taps `#date-button`
- AND the user picks 2025-06-21 in the date dialog
- AND the user taps outside the dialog
- THEN `#date-button` shows `Sunday 21 Dec`

#### Scenario: Escape closes the date dialog without a change
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2025-06-21 in the date dialog
- AND the user presses `Escape`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`

### Requirement: TIME-6 Return to now
`Now` MUST set the selected time to the current time, truncated to the minute, also when another date was selected; while `Sun & shade` is shown it is then rounded (TIME-13).

#### Scenario: Now returns from another date to the current time truncated to the minute
@android @ios @web
- GIVEN the current time is 2025-12-21 12:00:30
- AND the app is launched
- AND the user selects the date 2025-06-21
- AND the user selects the time 15:00
- WHEN 10 min pass
- AND the user taps `#now-button`
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:10`
- AND the time under the needle is 12:10

#### Scenario: With Sun & shade, Now truncates first and then rounds to a step
@android @ios @web
- GIVEN the current time is 2025-12-21 12:00:30
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 15 min |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN 7 min pass
- AND the user taps `#now-button`
- THEN `#selected-time` shows `12:00`
- AND the time under the needle is 12:00

### Requirement: TIME-7 Exact time
The clock dialog (TIME-3) MUST be a 24-hour time picker that follows the platform's conventions, opened with the selected hour and minute. Confirming a changed time with `OK` MUST set the selected time to that wall-clock time on the selected date, resolved as DOM-16 says, and rounded while `Sun & shade` is shown (TIME-13).

#### Scenario: The clock dialog opens at the selected time and OK sets the new time on the selected date
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 12:00
- WHEN the user picks 15:30 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `15:30`
- AND `#date-button` shows `Sunday 21 Dec`
- AND the time under the needle is 15:30

#### Scenario: The clock dialog opens at the selected hour and minute on a device with a 12-hour clock
@android @ios @web
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- THEN `#selected-time` shows `15:30`
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30

#### Scenario: A time from the clock dialog is rounded to a step while Sun & shade is selected
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 15:34
- THEN `#selected-time` shows `15:30`
- AND the time under the needle is 15:30

#### Scenario: A clock time that the zone skips moves forward by the length of the gap
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 02:30 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `03:30 UTC+2`
- AND `#date-button` shows `Sunday 30 Mar`

#### Scenario: A clock time that occurs twice is set to its first occurrence
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- WHEN the user selects the time 02:30
- THEN `#selected-time` shows `02:30 UTC+2`
- AND `#date-button` shows `Sunday 26 Oct`

### Requirement: TIME-7 Exact time – unchanged time and closing
Confirming the time unchanged with `OK` MUST keep the selected instant, also when it is the second occurrence of a repeated time. `Cancel` and every other way of closing the dialog MUST leave the selected time unchanged.

#### Scenario: OK without a change keeps the second occurrence of a repeated time
@android @ios @web
- GIVEN the current time is 2025-10-26 02:30 UTC+1
- AND the app is launched
- THEN `#selected-time` shows `02:30 UTC+1`
- WHEN the user taps `#selected-time`
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `02:30 UTC+1`
- AND the time under the needle is 02:30 UTC+1

#### Scenario: Cancel and a tap outside the clock dialog leave the selected time unchanged
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 15:30 in the clock dialog
- AND the user taps `#time-dialog-cancel`
- THEN `#selected-time` shows `12:00`
- WHEN the user taps `#selected-time`
- AND the user picks 15:30 in the clock dialog
- AND the user taps outside the dialog
- THEN `#selected-time` shows `12:00`

#### Scenario: Picking the shown repeated time again keeps its second occurrence
@android @ios @web
- GIVEN the current time is 2025-10-26 02:30 UTC+1
- AND the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 02:30
- WHEN the user picks 02:30 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `02:30 UTC+1`

### Requirement: TIME-8 Time tape steps
The time of day MUST be chosen on a time tape: a horizontal scale of the selected day that moves under a fixed needle at its horizontal centre; the selected time is the time under the needle, except during a drag (TIME-10) and after the day's last step (TIME-11). The tape MUST cover the selected day (DOM-17) in the day's steps (DOM-19, REF-22) of size s: while `Sun & shade` is selected, at any zoom, the `Sun & shade` step of the shade resolution (SHADE-15); while `Off` is selected, 5 min.

#### Scenario: With Off the tape has 5-minute steps over the selected day
@android @ios @web
- GIVEN the app is launched
- THEN the strip has 288 steps of 5 min
- AND the time under the needle is 12:00
- WHEN the user selects the date 2025-03-30
- THEN the strip has 276 steps of 5 min
- WHEN the user selects the date 2025-10-26
- THEN the strip has 300 steps of 5 min

#### Scenario: With Sun & shade the tape has the step of the shade resolution, also below zoom 11
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- WHEN the user selects the date 2025-10-26
- THEN the strip has 150 steps of 10 min
- WHEN the user taps `#overlay-option-off`
- THEN the strip has 300 steps of 5 min

#### Scenario: Day window and its steps on an ordinary winter day
@android @ios @web
- GIVEN the case `ref-22-winter`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day window and its steps on the day the clocks go forward
@android @ios @web
- GIVEN the case `ref-22-spring-forward`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day window and its steps on the day the clocks go back
@android @ios @web
- GIVEN the case `ref-22-fall-back`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TIME-9 Time tape appearance
The tape MUST be drawn as UI-19 specifies and show the strip (TIME-14), each step drawn from its own time to the next step's time, without gaps; at the start of every hour of the day (every 60 minutes on the real timeline from the day's start), a tick labelled with the wall-clock hour at that instant, `0` … `23` without a leading zero, so that on a spring-forward day one hour label is missing, and on a fall-back day one appears twice; and the needle.

#### Scenario: The tape shows the strip, the needle and a label for every hour of an ordinary day
@android @ios @web
- GIVEN the app is launched
- THEN `#time-tape-strip` is shown
- AND `#time-tape-needle` is shown
- AND the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

#### Scenario: On the spring-forward day the hour label 2 is missing
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN the time tape's hour labels are `0 1 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

#### Scenario: On the fall-back day the hour label 2 appears twice
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- THEN the time tape's hour labels are `0 1 2 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

### Requirement: TIME-10 Time tape gestures
The tape MUST be operated like this. Drag: the scale follows the finger; dragging to the left moves to later times. During the drag the selected time MUST always be the step nearest to the needle (a needle exactly halfway between two steps selects the later one), so it changes at every step the needle passes.

#### Scenario: Dragging the tape to the left moves to later times and to the right to earlier times
@android @ios @web
- GIVEN the app is launched
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:00`
- WHEN the user drags the time tape 140 pt right
- THEN `#selected-time` shows `11:00`

#### Scenario: During a drag the selected time is the step nearest to the needle
@android @web
- GIVEN the app is launched
- WHEN the user starts dragging the time tape
- THEN `#selected-time` shows `12:10`
- WHEN the user moves the finger 25 pt left
- THEN `#selected-time` shows `12:30`
- WHEN the user moves the finger 12 pt right
- THEN `#selected-time` shows `12:20`
- WHEN the user lifts the finger
- THEN `#selected-time` shows `12:20`

### Requirement: TIME-10 Time tape gestures – fling and tap
Fling: the scale MUST keep moving and slow down like the platform's scrolling lists, and stop with the needle on a step; the selected time follows every step passed. Tap: a tap MUST select the step nearest to the time under the tapped point; the scale moves there.

#### Scenario: A tap selects the step nearest to the tapped time and moves the scale there
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps the time tape at 13:04
- THEN `#selected-time` shows `13:05`
- AND the time under the needle is 13:05
- WHEN the user taps the time tape at 12:01
- THEN `#selected-time` shows `12:00`
- AND the time under the needle is 12:00

#### Scenario: A fling to earlier times stops with the needle on the first step
@android @ios @web
- GIVEN the current time is 2025-12-21 00:20
- AND the app is launched
- WHEN the user flings the time tape right
- THEN the time under the needle is 00:00
- AND `#selected-time` shows `00:00`

#### Scenario: A fling stops with the needle on a step
@android @ios @web
- GIVEN the current time is 2025-12-21 12:02
- AND the app is launched
- WHEN the user flings the time tape left
- THEN the needle is on a step

#### Scenario: A fling selects every step that it passes
@android @ios @web
- GIVEN the app is launched
- WHEN the user flings the time tape left
- THEN the selected time took every step that the last fling passed
- AND the needle is on a step

### Requirement: TIME-10 Time tape gestures – edges
Edges: the needle MUST reach the day's first and last step and stop there, whatever the drag or fling.

#### Scenario: A drag stops at the day's first step
@android @ios @web
- GIVEN the current time is 2025-12-21 01:00
- AND the app is launched
- WHEN the user drags the time tape 140 pt right
- THEN `#selected-time` shows `00:00`
- AND the time under the needle is 00:00

#### Scenario: A drag stops at the day's last step
@android @ios @web
- GIVEN the current time is 2025-12-21 23:00
- AND the app is launched
- WHEN the user drags the time tape 140 pt left
- THEN `#selected-time` shows `23:55`
- AND the time under the needle is 23:55

#### Scenario: A fling to later times stops at the last step of a 25-hour day
@android @ios @web
- GIVEN the current time is 2025-10-26 23:40
- AND the app is launched
- WHEN the user flings the time tape left
- THEN the time under the needle is 23:55
- AND `#selected-time` shows `23:55 UTC+1`

### Requirement: TIME-10 Time tape gestures – changes from elsewhere
Changes from elsewhere (`Now`, the date, the clock dialog, rounding in TIME-13) MUST move the scale to the new selected time while no gesture is running.

#### Scenario: Now, the clock dialog and rounding move the scale to the new selected time
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user drags the time tape until the needle is at 15:00
- AND the user taps `#now-button`
- THEN the time under the needle is 12:00
- WHEN the user selects the time 08:35
- THEN the time under the needle is 08:35
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the time under the needle is 08:40
- WHEN the user taps `#overlay-option-off`
- AND the user selects the date 2025-03-29
- AND the user selects the time 02:30
- AND the user selects the date 2025-03-30
- THEN the time under the needle is 03:30 UTC+2

### Requirement: TIME-10 Time tape gestures – overlay during drags and flings
During drags and flings the overlay SHOULD follow each step passed (budgets: PERF-2); this MUST be checked on the reference device (PERF-1).

#### Scenario: Manual check: the overlay follows the steps while the tape is dragged and flung
@android @ios @web
- GIVEN the reference device of PERF-1, `Sun & shade` with `Normal` selected at map zoom 12 over Interlaken on 2025-12-21, and the day complete (progress `100 %`)
- WHEN the user drags the time tape slowly across two hours, then flings it
- THEN the overlay changes with each step the needle passes, and no interval between two frames exceeds 100 ms (PERF-2)

### Requirement: TIME-11 Exact times on the tape
A selected time between two steps (from `Now`, a date change or the clock dialog) MUST be shown at its exact position on the tape; the next drag moves it onto the steps. A selected time after the day's last step MUST be shown at the last step's position.

#### Scenario: A time between two steps is shown at its exact place and the next drag moves it onto a step
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 12:04
- THEN the time under the needle is 12:04
- AND `#selected-time` shows `12:04`
- WHEN the user selects the date 2025-06-21
- THEN the time under the needle is 12:04
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:05`

#### Scenario: Now between two steps is shown at its exact place
@android @ios @web
- GIVEN the current time is 2025-12-21 12:03:20
- AND the app is launched
- THEN the time under the needle is 12:03
- WHEN the user drags the time tape until the needle is at 15:00
- AND the user taps `#now-button`
- THEN the time under the needle is 12:03
- AND `#selected-time` shows `12:03`

#### Scenario: A time after the day's last step is shown at the last step's place
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 23:57
- THEN `#selected-time` shows `23:57`
- AND the time under the needle is 23:55

### Requirement: TIME-12 Time tape accessibility
The tape MUST be one adjustable control in the platform's accessibility model, named `Timeline`, whose value is the selected time as `HH:mm` and whose two adjustments are `Earlier` and `Later`, offered the platform's way (UI-46).

#### Scenario: The tape is an adjustable control named Timeline with the selected time as its value
@android @ios @web
- GIVEN the app is launched
- THEN `#time-tape` is announced as an adjustable control
- AND the accessible name of `#time-tape` is `Timeline`
- AND the accessible value of `#time-tape` is `12:00`
- AND `#time-tape` offers the accessibility actions `Earlier` and `Later`
- WHEN the user selects the time 15:30
- THEN the accessible value of `#time-tape` is `15:30`

#### Scenario: The tape's value is HH:mm without an offset on a day whose offset changes
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+2`
- AND the accessible value of `#time-tape` is `12:00`

### Requirement: TIME-12 Time tape accessibility – adjustments
`Earlier` MUST select the latest step before the selected time, and `Later` the earliest step after it. Both stay within the day: `Earlier` at the day's first step selects the first step, and `Later` at or after the day's last step selects the last step.

#### Scenario: Earlier and Later select the neighbouring steps, also from a time between steps
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 12:03
- AND the user performs the accessibility action `Earlier` on `#time-tape`
- THEN `#selected-time` shows `12:00`
- AND the accessible value of `#time-tape` is `12:00`
- WHEN the user performs the accessibility action `Earlier` on `#time-tape`
- THEN `#selected-time` shows `11:55`
- WHEN the user selects the time 12:03
- AND the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `12:05`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `12:10`

#### Scenario: Earlier and Later stay within the day
@android @ios @web
- GIVEN the current time is 2025-12-21 00:00
- AND the app is launched
- WHEN the user performs the accessibility action `Earlier` on `#time-tape`
- THEN `#selected-time` shows `00:00`
- AND `#date-button` shows `Sunday 21 Dec`
- WHEN the user selects the time 23:57
- AND the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `23:55`
- AND `#date-button` shows `Sunday 21 Dec`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `23:55`

### Requirement: TIME-13 Selected time on a step while `Sun & shade` is shown
While the overlay toggle is set to `Sun & shade` (at any zoom), the selected time MUST always be one of the tape's steps. It MUST be rounded to a step of its day as DOM-19 specifies whenever `Sun & shade` becomes selected, the shade resolution's `Sun & shade` step changes while it is selected, or the time is set by `Now`, a date change or the clock dialog while it is selected. Leaving `Sun & shade` MUST keep the rounded time.

#### Scenario: Selecting Sun & shade rounds to the nearest step and leaving it keeps the rounded time
@android @ios @web
- GIVEN the current time is 2025-12-21 12:03
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `12:05`
- AND the time under the needle is 12:05
- WHEN the user taps `#overlay-option-off`
- THEN `#selected-time` shows `12:05`

#### Scenario: A time halfway between two steps rounds to the later step
@android @ios @web
- GIVEN the current time is 2025-12-21 12:05
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `12:10`

#### Scenario: A time after the day's last step rounds to the last step of the same day
@android @ios @web
- GIVEN the current time is 2025-12-21 23:57
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `23:50`
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: A change of the step while Sun & shade is selected rounds the selected time again
@android @ios @web
- GIVEN the current time is 2025-12-21 12:05
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user goes back
- THEN `#selected-time` shows `12:10`
- AND the strip has 144 steps of 10 min

#### Scenario: Times from the clock dialog are rounded while Sun & shade is selected
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 15:32
- THEN `#selected-time` shows `15:30`
- WHEN the user selects the time 15:33
- THEN `#selected-time` shows `15:35`

#### Scenario: A date change rounds the kept time to a step of the new date
@android @ios @web
- GIVEN the device's time zone is `Australia/Lord_Howe`
- AND the current time is 2025-10-04 03:00
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 20 min |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `03:00`
- WHEN the user selects the date 2025-10-05
- THEN `#selected-time` shows `03:10 UTC+11`

### Requirement: TIME-14 Strip states
The strip MUST show one state per step of the tape, for the rested crosshair (TIME-16) on the selected date, drawn as UI-34 and UI-35 specify. A step is night when it is night at the crosshair (DOM-23); night is known at once, whatever the source, and overrides the source. Every other step takes the state of the source (TIME-15): sun, shade, unknown, or not computed yet while the source has no state for the step.

#### Scenario: At Interlaken on 21 December night ends between 08:05 and 08:15 and begins between 16:35 and 16:45
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the strip has 288 steps of 5 min
- AND the first strip step that is not night is between 08:05 and 08:15
- AND the last strip step that is not night is between 16:35 and 16:45

#### Scenario: Night overrides a source that has sun
@android @ios @web
- GIVEN the horizon at Interlaken is complete at -5.0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip steps from 00:00 to 08:00 are night
- AND the strip steps from 16:50 to 23:55 are night
- AND the strip step at 12:00 is sun

#### Scenario: Night is known at once while the other steps are not computed yet
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip steps from 00:00 to 08:00 are night
- AND the strip steps from 08:15 to 16:35 are not computed
- AND the strip steps from 16:50 to 23:55 are night

#### Scenario: Steps that are not night take sun and shade from the source
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 09:25 is shade
- AND the strip steps from 09:40 to 15:15 are sun
- AND the strip step at 15:25 is shade
- AND the strip steps from 16:50 to 23:55 are night

#### Scenario: Steps that are not night take unknown from the source
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    | 30°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip steps from 00:00 to 08:00 are night
- AND the strip steps from 08:15 to 16:35 are unknown
- AND the strip steps from 16:50 to 23:55 are night

### Requirement: TIME-15 Strip source
With `Sun & shade` selected at map zoom 11 or more, the source of the strip's states MUST be the `Sun & shade` day of the visible area (SHADE-12): at each step, the state of the cell under the crosshair; a step the day has not computed yet is not computed yet.

#### Scenario: With Sun & shade at zoom 11 the strip comes from the cell under the crosshair
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- THEN the strip step at 12:00 is shade
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip step at 12:00 is sun
- AND the strip steps from 00:00 to 08:00 are night
- WHEN the user taps `#overlay-option-off`
- THEN the strip step at 12:00 is shade

#### Scenario: Steps the day has not computed yet are not computed yet
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip step at 12:00 is not computed
- AND the strip steps from 00:00 to 08:00 are night

### Requirement: TIME-15 Strip source – sunshine at the crosshair
Otherwise (`Off`, or zoom below 11) the source MUST be the sunshine state at an instant (PSUN-2) at the crosshair, from its horizon (REF-58 to REF-60): every step is not computed yet while the horizon is being computed, and every step that is not night is unknown when the ground height at the crosshair is unknown.

#### Scenario: With Sun & shade below zoom 11 the strip comes from the crosshair's horizon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip step at 12:00 is shade
- AND the strip steps from 00:00 to 08:00 are night

#### Scenario: On real terrain at Interlaken the strip has sun at 12:00 and shade at 15:00
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is sun
- AND the strip step at 15:00 is shade

#### Scenario: The steps are not computed while the horizon is being computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is not computed
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the strip step at 12:00 is sun

#### Scenario: With the ground height unknown every step that is not night is unknown
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip steps from 08:15 to 16:35 are unknown
- AND the strip steps from 00:00 to 08:00 are night
- AND the strip steps from 16:50 to 23:55 are night

### Requirement: TIME-16 Strip updates
While the camera moves, the strip MUST keep its states. Once the camera has rested (DOM-12), they MUST be those of the new crosshair and its day; until the new source has a state for a step, the step is not computed yet. A change of the selected date or of the tape's step MUST update the strip at once; each step takes its colour within PERF-8's budget.

#### Scenario: The strip keeps its states while the map moves and follows the new crosshair once it rests
@android @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is shade
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 50 pt left
- THEN the strip step at 12:00 is shade
- WHEN the user lifts the finger
- THEN the strip step at 12:00 is sun

#### Scenario: After a move the new crosshair's steps are not computed until its source has them
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is shade
- WHEN every elevation tile is not answered
- AND the user drags the map 100 pt left
- THEN the strip step at 12:00 is not computed
- AND the strip steps from 00:00 to 08:00 are night
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the strip step at 12:00 is sun

#### Scenario: A change of the selected date updates the strip at once
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 17:00 is night
- WHEN the user selects the date 2025-06-21
- THEN the strip step at 17:00 is unknown
- AND the strip steps from 00:00 to 05:30 are night
- AND the strip steps from 21:30 to 23:55 are night

#### Scenario: A change of the tape's step updates the strip at once
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- AND the strip steps from 00:00 to 08:00 are night
- AND the strip steps from 08:20 to 16:30 are unknown
- AND the strip steps from 16:50 to 23:50 are night

### Requirement: TIME-17 Strip progress
The panel MUST always show the strip's progress as `<p> %` (UI-18). While the strip comes from a day (TIME-15), p is the share of that day's steps that are ready to be shown, the step of the selected time and the night steps (SHADE-12) included, rounded down, so that `100 %` means the whole day. Otherwise it is `0 %` while the crosshair's horizon is being computed and `100 %` once it is, also when the ground height is unknown.

#### Scenario: Off: 0 % while the horizon is being computed and 100 % once it is
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#tape-progress` shows `0 %`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#tape-progress` shows `100 %`

#### Scenario: Off: 100 % when the ground height is unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#tape-progress` shows `100 %`

#### Scenario: Sun & shade below zoom 11: the progress follows the crosshair's horizon
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#tape-progress` shows `0 %`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#tape-progress` shows `100 %`

#### Scenario: Sun & shade: 100 % once the whole day is ready
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#tape-progress` shows `100 %`
- AND the strip steps from 00:00 to 08:00 are night
