# time-selection Specification

## Purpose

The selected date and time, the date and clock dialogs, the time tape and its strip (spec/SPEC.md 3.2).

## Requirements

### Requirement: TIME-2 Date and time chips: date chip
The panel MUST show the selected date (DOM-16) in the date chip as `<weekday> <day> <month>[ <year>]`: the weekday's full English name, the day of the month without a leading zero, the month's English three-letter name, and the four-digit year only when it differs from the current year in the device's time zone.

#### Scenario: The date chip of 21 December in the current year
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the text of "date-button" is "Sunday 21 Dec"

#### Scenario: A day of the month without a leading zero
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-01-06 12:00"
- **WHEN** the app is launched
- **THEN** the text of "date-button" is "Monday 6 Jan"

#### Scenario: Another year is shown with the year
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2026-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Sunday 21 Jun 2026"

#### Scenario: The current year is that of the device's time zone
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Pacific/Auckland"
- **AND** the current time is "2026-01-01 10:00"
- **AND** the app is launched
- **THEN** the text of "date-button" is "Thursday 1 Jan"
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-12-31" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Wednesday 31 Dec 2025"

### Requirement: TIME-2 Date and time chips: time chip
The time chip MUST read `<HH:mm>[ <offset>]`: the selected time as `HH:mm` (DOM-32), followed by a space and the UTC offset valid at the selected instant (DOM-18) only on a day whose UTC offset changes, i.e. when the offset at the day's start differs from the offset at the next day's start.

#### Scenario: An ordinary day shows no offset
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00"

#### Scenario: On the spring-forward day the offset is shown before and after the change
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 01:30"
- **AND** the app is launched
- **THEN** the text of "selected-time" is "01:30 UTC+1"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "12:00"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "12:00 UTC+2"

#### Scenario: On the fall-back day the offset is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00 UTC+1"

#### Scenario: A negative offset on a transition day
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "America/New_York"
- **AND** the current time is "2025-03-09 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00 UTC-4"

### Requirement: TIME-3 The date/time row
The panel's first row MUST hold the date chip, the time chip and the button `Now` (UI-18). A tap on the date chip MUST open the date dialog (TIME-5); a tap on the time chip MUST open the clock dialog (TIME-7). There SHALL be no separate `Date` button.

#### Scenario: The row holds the two chips and Now
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "date-button" is shown
- **AND** "selected-time" is shown
- **AND** the text of "now-button" is "Now"

#### Scenario: A tap on the date chip opens the date dialog
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "date-button"
- **THEN** "date-dialog" is shown

#### Scenario: A tap on the time chip opens the clock dialog
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "selected-time"
- **THEN** "time-dialog" is shown

### Requirement: TIME-4 Initial selected time
When the app starts, the selected time MUST be the current time, truncated to the minute. It MUST NOT follow the clock afterwards. While the app runs it MUST be kept as UI-3, UI-6 and UI-7 specify; it MUST NOT be kept across launches (UI-8).

#### Scenario: The current time is truncated to the minute
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:34:59"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:34"

#### Scenario: The selected time does not follow the clock
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:34:59"
- **AND** the app is launched
- **WHEN** the clock advances by 300 s
- **AND** the app settles
- **THEN** the text of "selected-time" is "12:34"

#### Scenario: The selected time is kept across a page visit
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the user taps "settings-button"
- **AND** the user goes back
- **THEN** the text of "selected-time" is "15:30"

#### Scenario: The selected time is not kept across launches
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **AND** the user closes the app
- **AND** the current time is "2025-12-22 08:45"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "08:45"
- **AND** the text of "date-button" is "Monday 22 Dec"

### Requirement: TIME-5 Choose the date: the dialog
A tap on the date chip MUST open a date picker with the selected date selected, offering exactly the dates from 1 January 1900 to 31 December 2100. `OK` MUST select exactly the date picked, whatever the device's time zone, keeping the selected wall-clock time of day; `Cancel`, back or a tap outside MUST leave the selected time unchanged.

#### Scenario: Confirming the dialog unchanged keeps the selected date
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Sunday 21 Dec"
- **AND** the text of "selected-time" is "12:00"

#### Scenario: A picked date keeps the wall-clock time
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Saturday 21 Jun"
- **AND** the text of "selected-time" is "12:00"

#### Scenario: The first and the last date offered
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "1900-01-01" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Monday 1 Jan 1900"
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2100-12-31" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Friday 31 Dec 2100"

#### Scenario: The picked date is kept in a zone far east of UTC
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Pacific/Kiritimati"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Saturday 21 Jun"
- **AND** the text of "selected-time" is "12:00"

#### Scenario: The picked date is kept in a zone west of UTC
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "America/Los_Angeles"
- **AND** the current time is "2025-12-21 20:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Saturday 21 Jun"
- **AND** the text of "selected-time" is "20:00"

#### Scenario: Cancel leaves the selected time unchanged
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-cancel"
- **THEN** "date-dialog" is not shown
- **AND** the text of "date-button" is "Sunday 21 Dec"

#### Scenario: Back leaves the selected time unchanged
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user goes back
- **THEN** "date-dialog" is not shown
- **AND** the text of "date-button" is "Sunday 21 Dec"

#### Scenario: A tap outside leaves the selected time unchanged
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps outside the dialog
- **THEN** "date-dialog" is not shown
- **AND** the text of "date-button" is "Sunday 21 Dec"

### Requirement: TIME-5 Choose the date: skipped and repeated times
If the selected wall-clock time does not exist on the chosen date (spring-forward gap), the time MUST move forward by the length of the gap; if it occurs twice (fall-back day), the first occurrence, before the clocks go back, MUST be selected.

#### Scenario: A date with the time in its spring-forward gap moves the time forward by the gap
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-29 02:30"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "selected-time" is "03:30 UTC+2"

#### Scenario: A date with a time that occurs twice selects its first occurrence
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-25 02:30"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "selected-time" is "02:30 UTC+2"

### Requirement: TIME-6 Return to now
`Now` MUST set the selected time to the current time, truncated to the minute, also when another date was selected; while `Sun & shade` is shown it SHALL then be rounded (TIME-13).

#### Scenario: Now returns to the current date and time
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the clock advances by 125 s
- **AND** the user taps "now-button"
- **THEN** the text of "date-button" is "Sunday 21 Dec"
- **AND** the text of "selected-time" is "12:02"

#### Scenario: Under Sun & shade Now truncates and then rounds to a step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Normal"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the clock advances by 460 s
- **AND** the user taps "now-button"
- **THEN** the text of "selected-time" is "12:05"

### Requirement: TIME-7 Exact time
A tap on the time chip MUST open a 24-hour clock dialog showing the selected hour and minute. `OK` MUST set the selected time to that wall-clock time on the selected date, rounded while `Sun & shade` is shown (TIME-13). A skipped or repeated time is resolved as in TIME-5; a repeated time SHALL become its first occurrence also when its second was selected and the dialog is confirmed unchanged. `Cancel`, back or a tap outside MUST leave the selected time unchanged.

#### Scenario: The clock dialog sets the time on the selected date
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "15:30"
- **AND** the text of "date-button" is "Sunday 21 Dec"

#### Scenario: Cancel, back and a tap outside leave the time unchanged
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-cancel"
- **THEN** the text of "selected-time" is "12:00"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user goes back
- **THEN** the text of "selected-time" is "12:00"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps outside the dialog
- **THEN** "time-dialog" is not shown
- **AND** the text of "selected-time" is "12:00"

#### Scenario: Under Sun & shade the clock dialog's time is rounded to a step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Normal"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:32"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "15:30"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:33"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "15:35"

#### Scenario: A clock time in the spring-forward gap moves forward by the gap
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 12:00"
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "02:30"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "03:30 UTC+2"

#### Scenario: A repeated time becomes its first occurrence
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 12:00"
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "02:30"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "02:30 UTC+2"

#### Scenario: The second occurrence confirmed unchanged becomes the first
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 02:30 UTC+1"
- **AND** the app is launched
- **AND** the text of "selected-time" is "02:30 UTC+1"
- **WHEN** the user taps "selected-time"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "02:30 UTC+2"

### Requirement: TIME-8 Time tape steps
The time of day MUST be chosen on a time tape that moves under a fixed needle at its horizontal centre; the selected time is the time under the needle. The tape MUST cover the selected day (DOM-17) in the day's steps (DOM-19, REF-22): while `Sun & shade` is selected, at any zoom, the `Sun & shade` step of the shade resolution (SHADE-15); while `Off` is selected, 5 min. Proven by the cases ref-22-fall-back, ref-22-spring-forward and ref-22-winter.

#### Scenario: Off gives 5-minute steps on an ordinary, a spring-forward and a fall-back day
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **THEN** the time tape strip has 288 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 276 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 300 steps

#### Scenario: Sun & shade with Fast gives 10-minute steps, also below zoom 11
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 10
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 144 steps
- **WHEN** the user taps "overlay-option-off"
- **THEN** the time tape strip has 288 steps

#### Scenario: Sun & shade with a custom step of 15 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade step" is "15 min"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 96 steps

#### Scenario: The selected time is the time under the needle
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the time under the needle is "12:00"
- **AND** the accessible value of "time-tape" is "12:00"

#### Scenario: Case ref-22-fall-back proves TIME-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-fall-back`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-spring-forward proves TIME-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-spring-forward`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-winter proves TIME-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-winter`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: TIME-9 Time tape appearance
The tape MUST be drawn as UI-19 specifies and show the strip (TIME-14), each step drawn from its own time to the next step's time without gaps; at the start of every hour of the day (every 60 minutes on the real timeline from the day's start) a tick labelled with the wall-clock hour at that instant, `0` … `23` without a leading zero; and the needle.

#### Scenario: An ordinary day labels the hours 0 to 23
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the time tape labels its hour ticks "0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23"
- **AND** "time-tape-needle" is shown
- **AND** "time-tape-strip" is shown

#### Scenario: On the spring-forward day the label 2 is missing
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 12:00"
- **WHEN** the app is launched
- **THEN** the time tape labels its hour ticks "0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23"

#### Scenario: On the fall-back day the label 2 appears twice
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 12:00"
- **WHEN** the app is launched
- **THEN** the time tape labels its hour ticks "0, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23"

#### Scenario: Manual check: the strip, the ticks and the needle are drawn without gaps
- **PLATFORMS** @android @ios @web
- **GIVEN** the app freshly installed on the reference device (web: the reference browser), the device's time zone Europe/Zurich, the date 2025-12-21, the map at Interlaken 46.6863° N, 7.8632° E at zoom 12, `Off`
- **WHEN** the person waits until the progress reads `100 %` and drags the time tape slowly from 07:00 to 17:00
- **THEN** every step of the strip is coloured from its own time to the next step's time, with no gap between steps other than the 1 pt Paper line where two runs of different states meet; a tick is drawn at the start of every hour with its label `7` … `17` centred under it; the needle stays at the tape's horizontal centre, drawn above the strip and the ticks

### Requirement: TIME-10 Time tape gestures: drag and tap
Dragging MUST move the scale with the finger, dragging to the left moving to later times, the selected time always being the step nearest to the needle (halfway: the later one). A tap MUST select the step nearest to the time under the tapped point, the scale moving there.

#### Scenario: Dragging one hour to the left selects one hour later
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user drags "time-tape" by -70 pt right
- **THEN** the text of "selected-time" is "13:00"
- **AND** the time under the needle is "13:00"

#### Scenario: Dragging half an hour to the right selects half an hour earlier
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user drags "time-tape" by 35 pt right
- **THEN** the text of "selected-time" is "11:30"

#### Scenario: A tap selects the step under the tapped point
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "time-tape" at 70 pt right of its centre
- **AND** the app settles
- **THEN** the text of "selected-time" is "13:00"
- **AND** the time under the needle is "13:00"

### Requirement: TIME-10 Time tape gestures: fling, edges and changes from elsewhere
A fling MUST keep the scale moving and slowing down like the platform's lists and stop with the needle on a step. The needle MUST reach the day's first and last step and stop there, whatever the drag or fling. Changes from elsewhere (`Now`, the date, the clock dialog, rounding) MUST move the scale to the new selected time.

#### Scenario: A long drag to the right stops at the day's first step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user drags "time-tape" by 2000 pt right
- **THEN** the text of "selected-time" is "00:00"
- **AND** the time under the needle is "00:00"

#### Scenario: A fast fling to the left stops at the day's last step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user flings "time-tape" at -20000 pt per s right
- **AND** the app settles
- **THEN** the text of "selected-time" is "23:55"
- **AND** the time under the needle is "23:55"

#### Scenario: The clock dialog and Now move the scale
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **AND** the app settles
- **THEN** the time under the needle is "15:30"
- **WHEN** the user taps "now-button"
- **AND** the app settles
- **THEN** the time under the needle is "12:00"

### Requirement: TIME-11 Exact times on the tape
A selected time between two steps (from `Now`, a date change or the clock dialog) MUST be shown at its exact position on the tape; the next drag SHALL move it onto the steps. A selected time after the day's last step MUST be shown at the last step's position.

#### Scenario: A time between steps is shown at its exact position
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:02"
- **AND** the app is launched
- **THEN** the text of "selected-time" is "12:02"
- **AND** the time under the needle is "12:02"
- **WHEN** the user drags "time-tape" by -70 pt right
- **THEN** the text of "selected-time" is "13:00"

#### Scenario: A time after the last step is shown at the last step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 23:57"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "23:57"
- **AND** the time under the needle is "23:55"

### Requirement: TIME-12 Time tape accessibility
The tape MUST have the accessible name `Timeline`, state the selected time as `HH:mm`, and offer the actions `Earlier` and `Later`. `Earlier` MUST select the latest step before the selected time, and `Later` the earliest step after it, both within the day: `Earlier` at the first step selects the first step, `Later` at or after the last step the last step.

#### Scenario: The tape's name, value and actions
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the accessible name of "time-tape" is "Timeline"
- **AND** the accessible value of "time-tape" is "12:00"
- **AND** "time-tape" offers the accessible action "Earlier"
- **AND** "time-tape" offers the accessible action "Later"

#### Scenario: Earlier and Later move by one step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** a screen reader is on
- **AND** the app is launched
- **WHEN** the screen reader performs the action "Earlier" on "time-tape"
- **THEN** the text of "selected-time" is "11:55"
- **AND** the accessible value of "time-tape" is "11:55"
- **WHEN** the screen reader performs the action "Later" on "time-tape"
- **AND** the screen reader performs the action "Later" on "time-tape"
- **THEN** the text of "selected-time" is "12:05"

#### Scenario: From a time between steps Earlier and Later go to the neighbouring steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:02"
- **AND** the app is launched
- **WHEN** the screen reader performs the action "Earlier" on "time-tape"
- **THEN** the text of "selected-time" is "12:00"
- **WHEN** the user taps "now-button"
- **AND** the screen reader performs the action "Later" on "time-tape"
- **THEN** the text of "selected-time" is "12:05"

#### Scenario: Earlier and Later stay within the day
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 00:00"
- **AND** the app is launched
- **WHEN** the screen reader performs the action "Earlier" on "time-tape"
- **THEN** the text of "selected-time" is "00:00"
- **AND** the text of "date-button" is "Sunday 21 Dec"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "23:57"
- **AND** the user taps "time-dialog-ok"
- **AND** the screen reader performs the action "Later" on "time-tape"
- **THEN** the text of "selected-time" is "23:55"
- **AND** the text of "date-button" is "Sunday 21 Dec"

### Requirement: TIME-13 Selected time on a step while Sun & shade is shown
While the overlay toggle is set to `Sun & shade` (at any zoom), the selected time MUST always be one of the tape's steps, rounded as DOM-19 specifies whenever `Sun & shade` becomes selected, its step changes while selected, or the time is set by `Now`, a date change or the clock dialog while selected. Leaving `Sun & shade` MUST keep the rounded time.

#### Scenario: Selecting Sun & shade rounds to the nearest step
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Normal"
- **AND** the current time is "2025-12-21 12:02"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the text of "selected-time" is "12:00"
- **AND** the time under the needle is "12:00"

#### Scenario: A time halfway between steps rounds to the later step, also below zoom 11
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the current time is "2025-12-21 12:05"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 9
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the text of "selected-time" is "12:10"

#### Scenario: Leaving Sun & shade keeps the rounded time
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Normal"
- **AND** the current time is "2025-12-21 12:03"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the text of "selected-time" is "12:05"
- **WHEN** the user taps "overlay-option-off"
- **THEN** the text of "selected-time" is "12:05"

#### Scenario: A change of the shade resolution's step rounds again
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Normal"
- **AND** the current time is "2025-12-21 12:05"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-fast"
- **AND** the user goes back
- **THEN** the text of "selected-time" is "12:10"
- **AND** the time tape strip has 144 steps

### Requirement: TIME-14 Strip states
The strip MUST show one state per step of the tape, for the rested crosshair on the selected date (UI-34, UI-35). A step MUST be night when it is night at the crosshair (DOM-23), known at once whatever the source and overriding it; every other step SHALL take the source's state (TIME-15): sun, shade, unknown, or not computed yet while the source has none.

#### Scenario: Interlaken on 21 December: the first and last steps that are not night
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the first strip step that is not "night" is between "08:05" and "08:15"
- **AND** the last strip step that is not "night" is between "16:35" and "16:45"

#### Scenario: Sun and terrain shade under a complete 10° horizon
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip state at "09:00" is "shade"
- **AND** the strip state at "12:00" is "sun"
- **AND** the strip state at "16:00" is "shade"
- **AND** the strip states from "00:00" to "07:55" are "night"

#### Scenario: Unknown steps between the bounds, night overriding them
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip state at "09:30" is "unknown"
- **AND** the strip state at "12:00" is "sun"
- **AND** the strip state at "08:20" is "shade"
- **AND** the strip state at "02:00" is "night"

#### Scenario: Night is known while the source is not computed yet
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip state at "02:00" is "night"
- **AND** the strip state at "12:00" is "not computed"

### Requirement: TIME-15 Strip source
The strip's source MUST be the `Sun & shade` day of the visible area (the state of the cell under the crosshair at each step; not computed yet for a step not computed) while `Sun & shade` is selected at zoom 11 or more; otherwise the sunshine state at the crosshair (PSUN-2) from its horizon: not computed yet while the horizon is computed, and unknown at every step that is not night when the crosshair's ground height is unknown.

#### Scenario: With Off the strip follows the crosshair's unknown ground height
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 11
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip state at "12:00" is "unknown"
- **AND** the strip state at "02:00" is "night"

#### Scenario: With Sun & shade at zoom 11 the strip follows the cell under the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the stored setting "Shade resolution" is "Normal"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** the strip state at "12:00" is "sun"
- **AND** the strip state at "02:00" is "night"
- **WHEN** the user taps "overlay-option-off"
- **AND** the app settles
- **THEN** the strip state at "12:00" is "unknown"

#### Scenario: With Sun & shade below zoom 11 the strip follows the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 10
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the strip state at "12:00" is "unknown"

#### Scenario: While the horizon is computed every step that is not night is not computed yet
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip states from "09:00" to "15:00" are "not computed"
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 61 s
- **AND** the app settles
- **THEN** the strip state at "12:00" is "sun"

### Requirement: TIME-16 Strip updates
While the camera moves, the strip MUST keep its states. Once the camera has rested (DOM-12) they MUST be those of the new crosshair and its day, a step being not computed yet until the new source has a state for it. A change of the selected date or of the tape's step MUST update the strip at once. Each step MUST take its colour within 100 ms of its state becoming known.

#### Scenario: The strip keeps its states while the map moves and changes once it rests
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **AND** the strip state at "12:00" is "sun"
- **AND** the server "tiles.mapterhorn.com" answers every request after 60 s
- **WHEN** the user drags the map by 150 pt right and 0 pt down and keeps the finger down
- **THEN** the strip state at "12:00" is "sun"
- **WHEN** the user lifts the finger
- **AND** the app settles
- **THEN** the strip state at "12:00" is "not computed"
- **AND** the strip state at "02:00" is "night"

#### Scenario: A change of the date updates the strip at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -1.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the strip state at "06:00" is "night"
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the strip state at "06:00" is "sun"

#### Scenario: A change of the tape's step updates the strip at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the time tape strip has 288 steps
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 144 steps

#### Scenario: Manual check: each strip step takes its colour within 100 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the app on the reference device (web: the reference browser), Europe/Zurich, the date 2025-12-21, the map at Interlaken 46.6863° N, 7.8632° E at zoom 12, `Off`, the elevation tiles of Interlaken already held from an earlier visit in the same run
- **WHEN** the person records the screen at 60 frames per second, pans the map 100 pt and lets it rest, and steps through the recording frame by frame
- **THEN** the strip keeps its colours while the finger moves; after the map rests, no strip step whose state is known (the debug box's `Sun periods` line shows a value) stays in Fog or its old colour for more than 6 frames (100 ms) after that state is known

### Requirement: TIME-17 Strip progress
The panel MUST always show the strip's progress as `<p> %` (UI-18). While the strip comes from a day (TIME-15), p MUST be the share of that day's steps computed, rounded down, so that `100 %` means the whole day. Otherwise it SHALL be `0 %` while the crosshair's horizon is being computed and `100 %` once it is, also when the ground height is unknown.

#### Scenario: 0 % while the horizon is computed, then 100 %
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "tape-progress" is "0 %"
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 61 s
- **AND** the app settles
- **THEN** the text of "tape-progress" is "100 %"

#### Scenario: 100 % when the ground height is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "tape-progress" is "100 %"
- **AND** the strip state at "12:00" is "unknown"

#### Scenario: A complete Sun & shade day reads 100 %
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** the text of "tape-progress" is "100 %"

#### Scenario: The progress is shown while a day is being computed
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "tape-progress" is shown
- **AND** the text of "tape-progress" contains " %"
