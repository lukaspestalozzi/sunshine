# time-and-sun-information Specification

## Purpose

The information panel of the map screen: the date and time chips with their pickers and `Now`, the time tape with its strip and progress, the state badge, the headline of the day's sun periods, the details, and the sun line on the map. Implements section 3.4 of spec/SPEC.md (INFO-3 to INFO-11).

## Requirements

### Requirement: INFO-3 Information panel
The information panel MUST always be shown.
Top to bottom it MUST hold: the date chip, the time chip and `Now`, a row; the state badge and the headline; the time tape; a footer with the `Details` toggle and the progress; and, when expanded, the details.

#### Scenario: The panel shows its parts from top to bottom
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sun-panel` is shown
- AND `#date-button` lies left of `#selected-time`
- AND `#selected-time` lies left of `#now-button`
- AND `#date-button` lies above `#sun-state`
- AND `#now-button` lies above `#sunshine-headline`
- AND `#sun-state` lies above `#time-tape`
- AND `#sunshine-headline` lies above `#time-tape`
- AND `#time-tape` lies above `#details-toggle`
- AND `#time-tape` lies above `#tape-progress`
- AND `#details` is not shown

#### Scenario: The expanded details stand below the footer
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#details-toggle`
- THEN `#details` is shown
- AND `#details-toggle` lies above `#details`
- AND `#tape-progress` lies above `#details`

#### Scenario: The panel is shown offline and with Sun & shade selected
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#sun-panel` is shown
- AND `#selected-time` is shown
- AND `#time-tape` is shown

#### Scenario: The panel is shown in the wide layout with the same order
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND `#sun-panel` is shown
- AND `#date-button` lies above `#sunshine-headline`
- AND `#sunshine-headline` lies above `#time-tape`

### Requirement: INFO-3 Information panel – scrolling and fit
The row of the date chip, the time chip and `Now` MUST stay in place while the rest scrolls.
On a typical phone with the details collapsed, the panel MUST fit without scrolling, even with a headline of two lines.

#### Scenario: The row of date, time and Now stays in place while the rest scrolls
@android @ios @web
- GIVEN the text size is 200 %
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- AND the bounds of `#date-button` are noted as `date chip`
- AND the bounds of `#selected-time` are noted as `time chip`
- AND the bounds of `#now-button` are noted as `now`
- THEN the content of `#sun-panel` does scroll
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` is fully visible
- AND `#date-button` is fully visible
- AND `#date-button` has the bounds noted as `date chip`
- AND `#selected-time` has the bounds noted as `time chip`
- AND `#now-button` has the bounds noted as `now`

#### Scenario: The collapsed panel fits without scrolling with a headline of two periods
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   |       |
  | 170°–190°  | 80°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <a>–<b>, <c>–<d>` where:
  | placeholder | value    |
  | a           | any time |
  | b           | any time |
  | c           | any time |
  | d           | any time |
- AND the content of `#sun-panel` does not scroll
- AND `#date-button` is fully visible
- AND `#sun-state` is fully visible
- AND `#sunshine-headline` is fully visible
- AND `#time-tape` is fully visible
- AND `#details-toggle` is fully visible
- AND `#tape-progress` is fully visible

### Requirement: INFO-4 Date and time
The date chip MUST show `<Weekday> <d> <Mon>`, with the full English weekday and the three-letter English month, and the year only if it is not the current year: `Sunday 21 Dec`, `Sunday 21 Dec 2025`.

#### Scenario: The date chip shows a date of the current year without the year
@android @ios @web
- GIVEN the app is launched
- THEN `#date-button` shows `Sunday 21 Dec`

#### Scenario: The date chip shows the year of a date in another year
@android @ios @web
- GIVEN the current time is 2026-01-10 12:00
- AND the app is launched
- WHEN the user selects the date 2025-12-21
- THEN `#date-button` shows `Sunday 21 Dec 2025`
- WHEN the user selects the date 2026-06-21
- THEN `#date-button` shows `Sunday 21 Jun`

#### Scenario: The date chip writes the full weekday and the day without a leading zero
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the date 2025-12-07
- THEN `#date-button` shows `Sunday 7 Dec`
- WHEN the user selects the date 2025-12-24
- THEN `#date-button` shows `Wednesday 24 Dec`
- WHEN the user selects the date 2025-06-21
- THEN `#date-button` shows `Saturday 21 Jun`

#### Scenario: The date chip is English whatever the device's language
@android @ios @web
- GIVEN the device's language is `German (Switzerland)`
- AND the app is launched
- THEN `#date-button` shows `Sunday 21 Dec`

#### Scenario: The date chip writes the months January to May with three letters
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the date 2025-01-13
- THEN `#date-button` shows `Monday 13 Jan`
- WHEN the user selects the date 2025-02-11
- THEN `#date-button` shows `Tuesday 11 Feb`
- WHEN the user selects the date 2025-03-13
- THEN `#date-button` shows `Thursday 13 Mar`
- WHEN the user selects the date 2025-04-15
- THEN `#date-button` shows `Tuesday 15 Apr`
- WHEN the user selects the date 2025-05-02
- THEN `#date-button` shows `Friday 2 May`

#### Scenario: The date chip writes the months July to November with three letters
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the date 2025-07-03
- THEN `#date-button` shows `Thursday 3 Jul`
- WHEN the user selects the date 2025-08-04
- THEN `#date-button` shows `Monday 4 Aug`
- WHEN the user selects the date 2025-09-09
- THEN `#date-button` shows `Tuesday 9 Sep`
- WHEN the user selects the date 2025-10-10
- THEN `#date-button` shows `Friday 10 Oct`
- WHEN the user selects the date 2025-11-13
- THEN `#date-button` shows `Thursday 13 Nov`

### Requirement: INFO-4 Date and time – time chip
The time chip MUST show `HH:mm`, followed by the UTC offset (`UTC`, `UTC+1`, `UTC+5:30`) on a day whose offset changes.

#### Scenario: The time chip shows the time alone on a day without a clock change
@android @ios @web
- GIVEN the current time is 2025-12-21 08:05
- AND the app is launched
- THEN `#selected-time` shows `08:05`

#### Scenario: The time chip is 24-hour whatever the device's clock setting
@android @ios @web
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- THEN `#selected-time` shows `15:30`

#### Scenario: The time chip carries UTC+2 and UTC+1 on the day the clocks go forward
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+2`
- WHEN the user selects the time 01:30
- THEN `#selected-time` shows `01:30 UTC+1`

#### Scenario: The time chip carries UTC before a clock change in London
@android @ios @web
- GIVEN the device's time zone is `Europe/London`
- AND the current time is 2025-03-30 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+1`
- WHEN the user selects the time 00:30
- THEN `#selected-time` shows `00:30 UTC`

#### Scenario: The time chip carries UTC+5:30 on the day Colombo changed its offset
@android @ios @web
- GIVEN the device's time zone is `Asia/Colombo`
- AND the current time is 2006-04-15 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+5:30`
- AND `#date-button` shows `Saturday 15 Apr`

#### Scenario: The time chip carries a negative offset with a minus sign
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC-4`

#### Scenario: The time chip carries no offset on the day after a clock change
@android @ios @web
- GIVEN the current time is 2025-03-31 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00`

### Requirement: INFO-4 Date and time – date picker
Tapping the date chip MUST open the platform's date picker, which offers at least 2000-01-01 to 2100-12-31; `OK` MUST set that date and keep the wall-clock time.

#### Scenario: Tapping the date chip opens the date picker at the selected date
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- AND the date dialog offers the dates from 2000-01-01 to 2100-12-31

#### Scenario: OK in the date picker sets the date and keeps the wall-clock time
@android @ios @web
- GIVEN the current time is 2025-12-21 08:05
- AND the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2026-06-21 in the date dialog
- AND the user taps `#date-dialog-ok`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Jun 2026`
- AND `#selected-time` shows `08:05`
- AND the time under the needle is 08:05

#### Scenario: The first and the last date of the offered range can be set
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the date 2000-01-01
- THEN `#date-button` shows `Saturday 1 Jan 2000`
- AND `#selected-time` shows `12:00`
- WHEN the user selects the date 2100-12-31
- THEN `#date-button` shows `Friday 31 Dec 2100`
- AND `#selected-time` shows `12:00`

### Requirement: INFO-4 Date and time – clock picker
Tapping the time chip MUST open a 24-hour clock picker; `OK` MUST set that wall-clock time on the selected date, and `OK` on an unchanged time MUST keep the instant, also a second occurrence.

#### Scenario: Tapping the time chip opens a 24-hour clock picker at the selected time
@android @ios @web
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30

#### Scenario: OK in the clock picker sets the time on the selected date
@android @ios @web
- GIVEN the app is launched
- AND the user selects the date 2025-06-21
- WHEN the user taps `#selected-time`
- AND the user picks 15:47 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN no dialog is shown
- AND `#selected-time` shows `15:47`
- AND `#date-button` shows `Saturday 21 Jun`
- AND the time under the needle is 15:47

#### Scenario: OK on an unchanged time keeps the second occurrence of a repeated time
@android @ios @web
- GIVEN the current time is 2025-10-26 02:30 UTC+1
- AND the app is launched
- THEN `#selected-time` shows `02:30 UTC+1`
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 02:30
- WHEN the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `02:30 UTC+1`
- AND the time under the needle is 02:30 UTC+1

#### Scenario: OK on a changed time that occurs twice sets its first occurrence
@android @ios @web
- GIVEN the current time is 2025-10-26 02:30 UTC+1
- AND the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 02:40 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `02:40 UTC+2`

### Requirement: INFO-4 Date and time – closing a picker without OK
Any other way of closing a picker than `OK` MUST change nothing.

#### Scenario: Cancel in the date picker changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2026-06-21 in the date dialog
- AND the user taps `#date-dialog-cancel`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`

#### Scenario: Cancel in the clock picker changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 15:47 in the clock dialog
- AND the user taps `#time-dialog-cancel`
- THEN no dialog is shown
- AND `#selected-time` shows `12:00`
- AND the time under the needle is 12:00
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: A tap outside the date picker changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2026-06-21 in the date dialog
- AND the user taps outside the dialog
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`

#### Scenario: A tap outside the clock picker changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 15:47 in the clock dialog
- AND the user taps outside the dialog
- THEN `#selected-time` shows `12:00`
- AND the time under the needle is 12:00

### Requirement: INFO-4 Date and time – launch and Now
At launch, and after `Now`, the selected time MUST be the current time truncated to the minute; it MUST NOT follow the clock.

#### Scenario: At launch the selected time is the current time truncated to the minute
@android @ios @web
- GIVEN the current time is 2025-12-21 08:05:45
- AND the app is launched
- THEN `#selected-time` shows `08:05`
- AND the time under the needle is 08:05
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: The selected time does not follow the clock until Now is tapped
@android @ios @web
- GIVEN the app is launched
- WHEN 90 s pass
- THEN `#selected-time` shows `12:00`
- AND the time under the needle is 12:00
- WHEN the user taps `#now-button`
- THEN `#selected-time` shows `12:01`
- AND the time under the needle is 12:01

#### Scenario: Now returns from another date and time to the current ones
@android @ios @web
- GIVEN the app is launched
- AND the user selects the date 2025-06-21
- AND the user selects the time 08:30
- WHEN the user taps `#now-button`
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`

#### Scenario: Now after midnight selects the new date
@android @ios @web
- GIVEN the current time is 2025-12-21 23:58:30
- AND the app is launched
- THEN `#selected-time` shows `23:58`
- WHEN 2 min pass
- AND the user taps `#now-button`
- THEN `#date-button` shows `Monday 22 Dec`
- AND `#selected-time` shows `00:00`

### Requirement: INFO-5 Time tape
The time tape MUST show the selected day as a strip that moves under a fixed needle in the middle.
Hour ticks every 60 real minutes from the day's start MUST carry the wall-clock hour, `0` to `23`; a day with a clock change lacks or repeats a label.

#### Scenario: The strip moves under the needle, which stays where it is
@android @ios @web
- GIVEN the current time is 2025-12-21 11:55
- AND the app is launched
- AND the bounds of `#time-tape-needle` are noted as `needle`
- WHEN the user drags the time tape 100 pt left
- THEN `#time-tape-needle` has the bounds noted as `needle`
- AND `#time-tape-strip` is shown
- AND `#selected-time` shows `<h>:<m>` where:
  | placeholder | value            |
  | h           | at least 12      |
  | m           | any whole number |

#### Scenario: An ordinary day carries the hour labels 0 to 23
@android @ios @web
- GIVEN the app is launched
- THEN the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`
- AND the strip has 288 steps of 5 min

#### Scenario: The day the clocks go forward lacks the hour label 2
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN the time tape's hour labels are `0 1 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`
- AND the strip has 276 steps of 5 min

#### Scenario: The day the clocks go back repeats the hour label 2
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- THEN the time tape's hour labels are `0 1 2 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`
- AND the strip has 300 steps of 5 min

### Requirement: INFO-5 Time tape – drag, fling and tap
Dragging left MUST move to later times; during a drag the selected time MUST be the step nearest the needle.
A time between steps MUST be shown at its exact position, a time after the last step at the last step.
A fling MUST slow down like the platform's lists and stop on a step; a tap MUST select the step nearest the tapped point; the needle MUST stop at the day's first and last step.

#### Scenario: Dragging the tape left moves to a later time on a step
@android @ios @web
- GIVEN the current time is 2025-12-21 11:55
- AND the app is launched
- WHEN the user drags the time tape 100 pt left
- THEN `#selected-time` shows `<h>:<m>` where:
  | placeholder | value            |
  | h           | at least 12      |
  | m           | any whole number |
- AND the needle is on a step

#### Scenario: Dragging the tape right moves to an earlier time on a step
@android @ios @web
- GIVEN the app is launched
- WHEN the user drags the time tape 100 pt right
- THEN `#selected-time` shows `<h>:<m>` where:
  | placeholder | value            |
  | h           | at most 11       |
  | m           | any whole number |
- AND the needle is on a step

#### Scenario: A drag that ends with a step under the needle selects that step
@android @ios @web
- GIVEN the app is launched
- WHEN the user drags the time tape until the needle is at 15:20
- THEN `#selected-time` shows `15:20`
- AND the time under the needle is 15:20

#### Scenario: A drag that ends between two steps selects the nearer step
@android @ios @web
- GIVEN the app is launched
- WHEN the user drags the time tape until the needle is at 15:22
- THEN `#selected-time` shows `15:20`
- AND the needle is on a step
- WHEN the user drags the time tape until the needle is at 15:38
- THEN `#selected-time` shows `15:40`
- AND the needle is on a step

#### Scenario: The selected time changes while the finger is still on the tape
@android @web
- GIVEN the current time is 2025-12-21 11:55
- AND the app is launched
- WHEN the user starts dragging the time tape
- AND the user moves the finger 100 pt left
- THEN `#selected-time` shows `<h>:<m>` where:
  | placeholder | value            |
  | h           | at least 12      |
  | m           | any whole number |
- WHEN the user lifts the finger
- THEN the needle is on a step

#### Scenario: A time between steps is shown at its exact position
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 12:02
- THEN `#selected-time` shows `12:02`
- AND the time under the needle is 12:02

#### Scenario: A time after the last step is shown at the last step
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 23:58
- THEN `#selected-time` shows `23:58`
- AND the time under the needle is 23:55

#### Scenario: A fling to the left stops on a later step
@android @ios @web
- GIVEN the current time is 2025-12-21 11:55
- AND the app is launched
- WHEN the user flings the time tape left
- THEN the needle is on a step
- AND `#selected-time` shows `<h>:<m>` where:
  | placeholder | value            |
  | h           | at least 12      |
  | m           | any whole number |

#### Scenario: The needle stops at the day's last step
@android @ios @web
- GIVEN the current time is 2025-12-21 23:50
- AND the app is launched
- WHEN the user drags the time tape 300 pt left
- THEN `#selected-time` shows `23:55`
- AND the time under the needle is 23:55
- WHEN the user flings the time tape left
- THEN `#selected-time` shows `23:55`
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: The needle stops at the day's first step
@android @ios @web
- GIVEN the current time is 2025-12-21 00:05
- AND the app is launched
- WHEN the user drags the time tape 300 pt right
- THEN `#selected-time` shows `00:00`
- AND the time under the needle is 00:00
- WHEN the user flings the time tape right
- THEN `#selected-time` shows `00:00`
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: A tap selects the step nearest the tapped point
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps the time tape at 12:11
- THEN `#selected-time` shows `12:10`
- AND the time under the needle is 12:10
- WHEN the user taps the time tape at 12:14
- THEN `#selected-time` shows `12:15`
- AND the time under the needle is 12:15

#### Scenario: Manual check: a fling of the time tape slows down like the platform's lists
@android @ios @web
- GIVEN the app on a device, showing the map screen
- WHEN the user flings the time tape left and right, slowly and fast, and then flings the list of the `Settings` page in the same ways
- THEN the tape glides on and slows down as the list does, without an abrupt stop and without a longer glide, and it comes to rest with a step under the needle

### Requirement: INFO-5 Time tape – assistive technology
For assistive technology the tape MUST be one adjustable control, `Timeline`, with the value `HH:mm` and the actions `Earlier` and `Later`, one step each.

#### Scenario: The tape is the adjustable control Timeline with the selected time as its value
@android @ios @web
- GIVEN the app is launched
- THEN `#time-tape` is announced as an adjustable control
- AND the accessible name of `#time-tape` is `Timeline`
- AND the accessible value of `#time-tape` is `12:00`
- AND `#time-tape` offers the accessibility actions `Earlier` and `Later`

#### Scenario: Later and Earlier move the selected time by one step each
@android @ios @web
- GIVEN the app is launched
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:05`
- AND `#selected-time` shows `12:05`
- WHEN the user performs the accessibility action `Earlier` on `#time-tape`
- AND the user performs the accessibility action `Earlier` on `#time-tape`
- THEN the accessible value of `#time-tape` is `11:55`
- AND `#selected-time` shows `11:55`
- AND the time under the needle is 11:55

### Requirement: INFO-5 Time tape – step size
The step MUST be 5 min with the overlay `Off`, and the resolution's step (OVL-9) with `Sun & shade`.
While `Sun & shade` is selected, the selected time MUST always be on a step.

#### Scenario: The step is 5 min with the overlay Off and the resolution's step with Sun & shade
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `12:10`
- WHEN the user taps `#overlay-option-off`
- THEN the strip has 288 steps of 5 min

#### Scenario: A custom step of 30 min is the tape's step with Sun & shade
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 48 steps of 30 min
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `12:30`

#### Scenario: Selecting Sun & shade moves a time between steps to the nearest step
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user selects the time 12:02
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `12:00`
- AND the needle is on a step
- WHEN the user taps `#overlay-option-off`
- AND the user selects the time 12:03
- AND the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `12:05`
- AND the needle is on a step

#### Scenario: A time halfway between two steps goes to the later step
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user selects the time 12:05
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `12:10`
- AND the time under the needle is 12:10

#### Scenario: A time after the last step goes to the last step when Sun & shade is selected
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user selects the time 23:58
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#selected-time` shows `23:50`
- AND the time under the needle is 23:50

#### Scenario: A time picked while Sun & shade is selected lands on a step
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 12:07
- THEN `#selected-time` shows `12:05`
- AND the needle is on a step

#### Scenario: Now with Sun & shade selects the step nearest the current time
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN 7 min pass
- AND the user taps `#now-button`
- THEN `#selected-time` shows `12:05`
- AND the needle is on a step

#### Scenario: A coarser resolution keeps the selected time on a step
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the time 12:05
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 144 steps of 10 min
- AND `#selected-time` shows `12:10`
- AND the needle is on a step

### Requirement: INFO-6 Strip and progress
The strip MUST show one state per step for the crosshair at rest: night, sun, shade, unknown, or not computed yet.
Night (upper edge at or below 0°) MUST be known at once and win over the rest.

#### Scenario: On a plain the steps of the day are night or sun
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 02:00 is night
- AND the strip step at 12:00 is sun
- AND no strip step is shade
- AND no strip step is unknown
- AND no strip step is not computed

#### Scenario: Behind a high horizon the steps of the day are night or shade
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is shade
- AND the strip step at 02:00 is night
- AND no strip step is sun
- AND no strip step is unknown

#### Scenario: Between the bounds of an incomplete horizon the steps of the day are unknown
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   | 80°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is unknown
- AND the strip step at 02:00 is night
- AND no strip step is sun
- AND no strip step is shade

#### Scenario: Without terrain the night steps are night and the others unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 02:00 is night
- AND the strip step at 12:00 is unknown
- AND no strip step is sun
- AND no strip step is not computed

#### Scenario: Night steps are known at once while the horizon is awaited
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 02:00 is night
- AND the strip step at 12:00 is not computed
- AND no strip step is sun
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the strip step at 12:00 is sun
- AND no strip step is not computed

#### Scenario: In the polar night every step is night at once
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND every elevation tile is not answered
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN every strip step is night

### Requirement: INFO-6 Strip and progress – overlay cell or crosshair
Otherwise, with `Sun & shade` at zoom 11 or more, a step's state MUST be that of the overlay cell under the crosshair in the overlay's day (OVL-3, OVL-7); else it MUST be the crosshair's own sunshine state.

#### Scenario: With Sun & shade at zoom 11 the strip shows the overlay cell under the crosshair
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 11
- THEN the strip step at 12:00 is shade
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip step at 12:00 is sun
- AND the strip step at 02:00 is night
- WHEN the user taps `#overlay-option-off`
- THEN the strip step at 12:00 is shade

#### Scenario: With Sun & shade below zoom 11 the strip shows the crosshair's own state
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip step at 12:00 is shade
- AND the strip step at 02:00 is night
- AND no strip step is sun

### Requirement: INFO-6 Strip and progress – while the camera moves
The strip MUST keep its states while the camera moves and change to the new location at rest.

#### Scenario: The strip keeps its states while the map is dragged and changes when the finger lifts
@android @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is shade
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt left
- THEN the strip step at 12:00 is shade
- AND no strip step is sun
- WHEN the user lifts the finger
- THEN the strip step at 12:00 is sun

#### Scenario: At rest the strip shows the states of the new location
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is shade
- WHEN the user drags the map 100 pt left
- THEN the strip step at 12:00 is sun
- AND no strip step is shade
- WHEN the user pans the map to Interlaken
- THEN the strip step at 12:00 is shade
- AND no strip step is sun

### Requirement: INFO-6 Strip and progress – progress
The footer MUST show the progress, `<p> %`, rounded down: the share of the day's steps that are ready to show.

#### Scenario: The progress is 100 % when every step is ready
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#tape-progress` shows `100 %`

#### Scenario: The progress counts only the night steps while the horizon is awaited
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#tape-progress` shows `<p> %` where:
  | placeholder | value      |
  | p           | at least 1 |
- AND `#tape-progress` shows `<p> %` where:
  | placeholder | value      |
  | p           | at most 99 |
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#tape-progress` shows `100 %`

#### Scenario: The progress is 0 % in the midnight sun while the horizon is awaited
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND every elevation tile is not answered
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN every strip step is not computed
- AND `#tape-progress` shows `0 %`

#### Scenario: The progress is 100 % in the midnight sun once every step is sun
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the horizon at 78.2232° N, 15.6267° E is complete at 0° in every direction
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN every strip step is sun
- AND `#tape-progress` shows `100 %`

#### Scenario: The progress is rounded down to whole percent
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 48 steps of 30 min
- AND the strip steps from 00:00 to 08:00 are night
- AND the strip steps from 08:30 to 16:30 are not computed
- AND the strip steps from 17:00 to 23:30 are night
- AND `#tape-progress` shows `64 %`

#### Scenario: The progress is 100 % at once in the polar night
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND every elevation tile is not answered
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#tape-progress` shows `100 %`

### Requirement: INFO-7 State badge
Beside the headline, a badge of fixed width MUST show the sunshine state at the selected time: `Sun` for sun; `Night` for shade with the upper edge at or below 0°; `Shade` for shade with the upper edge above 0°; `Unknown` for unknown; `…` for not computed yet.

#### Scenario: The badge reads Sun in sun
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the state badge is sun

#### Scenario: The badge reads Shade behind a horizon above the sun
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the state badge is shade

#### Scenario: The badge reads Night at night, also without terrain
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the state badge is night

#### Scenario: The badge reads Unknown between the bounds of an incomplete horizon
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   | 80°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the state badge is unknown

#### Scenario: The badge reads Unknown by day where there is no horizon
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`

#### Scenario: The badge reads … until the state is computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the state badge is not computed
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`

#### Scenario: The badge reads Night with the upper edge just below 0°
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 180° and the geometric elevation -0.3°
- AND the horizon at Interlaken is complete at -1° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`

#### Scenario: The badge reads Shade with the upper edge just above 0° behind a horizon
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 180° and the geometric elevation -0.2°
- AND the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`

#### Scenario: The badge follows the selected time and keeps its bounds from Sun to Night
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the bounds of `#sun-state` are noted as `badge`
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- AND `#sun-state` has the bounds noted as `badge`
- WHEN the user selects the time 12:00
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` has the bounds noted as `badge`

#### Scenario: The badge keeps its bounds from Unknown to Night
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   | 80°   |
- AND the app is launched showing Interlaken at map zoom 12
- AND the bounds of `#sun-state` are noted as `badge`
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- AND `#sun-state` has the bounds noted as `badge`

#### Scenario: The badge keeps its bounds from Shade to Night
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- AND the bounds of `#sun-state` are noted as `badge`
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- AND `#sun-state` has the bounds noted as `badge`

#### Scenario: The badge keeps its bounds from … to Sun
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- AND the bounds of `#sun-state` are noted as `badge`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` has the bounds noted as `badge`

### Requirement: INFO-8 Headline
The headline MUST give the day's sun periods at the crosshair: `Sunshine 10:09–14:51, 15:11–15:52`, `Sunshine none this day`, `Sunshine …` while computing, or `Sunshine unknown`.
A period that runs to the end of the day MUST end at `00:00`.

#### Scenario: The headline gives Interlaken's two sun periods of 21 December
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min

#### Scenario: The headline gives Interlaken's one sun period of 21 June
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the current time is 2025-06-21 12:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 06:04–20:09` with each time ±5 min

#### Scenario: The headline reads none this day behind a horizon above the sun
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`

#### Scenario: The headline reads none this day in the polar night
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the horizon at 78.2232° N, 15.6267° E is complete at -30° in every direction
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`

#### Scenario: The headline reads … while the horizon is computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: The headline reads unknown where terrain is missing
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: A period that runs to the end of the day ends at 00:00
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the horizon at 78.2232° N, 15.6267° E is complete at 0° in every direction
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:00–00:00`

### Requirement: INFO-8 Headline – UTC offsets
A time of the headline MUST carry its UTC offset when that differs from the selected time's.

#### Scenario: The headline gives each time with its own offset on a clock-change day
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min

#### Scenario: The offsets of the headline follow the selected time
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 01:00
- THEN `#selected-time` shows `01:00 UTC-5`
- AND `#sunshine-headline` shows `Sunshine 00:56–13:23 UTC-4` with each time ±1 min

#### Scenario: Times with the selected time's offset carry none, and times with another carry theirs
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- WHEN the user selects the time 01:00
- THEN `#sunshine-headline` shows `Sunshine <from> UTC+2–<to> UTC+2` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

### Requirement: INFO-8 Headline – when it updates
The headline MUST show `Sunshine …` as soon as the crosshair moves, and update at rest, on a change of date, and when the network returns after an unknown or incomplete result.
A change of date or time alone MUST never show `…`.

#### Scenario: The headline reads … as soon as the crosshair moves
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- WHEN the user starts dragging the map at the crosshair
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN the user moves the finger 100 pt left
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN the user lifts the finger
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: At a new location the headline reads … until the horizon there is ready
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND every elevation tile is not answered
- WHEN the user pans the map to 46.8863° N, 7.8632° E
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: At rest the headline gives the periods of the new location
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`
- WHEN the user drags the map 100 pt left
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- WHEN the user pans the map to Interlaken
- THEN `#sunshine-headline` shows `Sunshine none this day`

#### Scenario: A change of date updates the headline without new terrain
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- AND every elevation tile is not answered
- WHEN the user selects the date 2025-06-21
- THEN `#sunshine-headline` shows `Sunshine 06:04–20:09` with each time ±5 min
- WHEN the user selects the date 2025-12-21
- THEN `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min

#### Scenario: A change of time alone keeps the headline
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the text of `#sunshine-headline` is noted as `periods`
- AND every elevation tile is not answered
- WHEN the user selects the time 08:30
- THEN `#sunshine-headline` shows the text noted as `periods`
- WHEN the user drags the time tape 100 pt left
- THEN `#sunshine-headline` shows the text noted as `periods`
- WHEN the user taps `#now-button`
- THEN `#sunshine-headline` shows the text noted as `periods`

#### Scenario: The headline never reads … while the tape is dragged
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the text of `#sunshine-headline` is noted as `periods`
- WHEN the user starts dragging the time tape
- AND the user moves the finger 100 pt left
- THEN `#sunshine-headline` shows the text noted as `periods`
- WHEN the user lifts the finger
- THEN `#sunshine-headline` shows the text noted as `periods`

#### Scenario: The headline updates when the network returns after an unknown result
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN the device goes online
- AND 10 s pass
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: The headline updates when the network returns after an incomplete result
@android @ios @web
- GIVEN every elevation tile of zoom 11 is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN every elevation tile of zoom 11 is answered normally again
- AND the device goes offline
- AND 1 s passes
- AND the device goes online
- AND 5 s pass
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

### Requirement: INFO-8 Headline – wrapping
The headline MUST wrap, never inside a period, and MUST never be cut off.

#### Scenario: A headline of two periods is shown whole at twice the text size
@android @ios @web
- GIVEN the text size is 200 %
- AND the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   |       |
  | 170°–190°  | 80°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <a>–<b>, <c>–<d>` where:
  | placeholder | value    |
  | a           | any time |
  | b           | any time |
  | c           | any time |
  | d           | any time |
- AND `#sunshine-headline` is fully visible

#### Scenario: A headline with UTC offsets is not cut off at twice the text size
@android @web
- GIVEN the text size is 200 %
- AND the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 01:00
- AND the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   |       |
  | 170°–190°  | 80°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` is fully visible
- AND no text on the screen is truncated or cut off

#### Scenario: Manual check: the headline wraps between periods and is not cut off on iOS
@ios
- GIVEN an iPhone with the largest text size, and the app showing Interlaken (46.6863° N, 7.8632° E) on 21 December 2025
- WHEN the user reads the headline, which gives two sun periods
- THEN every line of the headline ends before or after a period such as `10:09–14:51`, never inside one, and the whole headline can be read without an ellipsis or a clipped line

### Requirement: INFO-9 Details
The details MUST show, as label and value: `Altitude`, `Day length`, `Azimuth`, `Elevation`, `Sunrise`, `Sunset`, `Civil dawn` and `Civil dusk`, then `Sun above the horizon all day` or `Sun below the horizon all day` where neither sunrise nor sunset occurs, then `Time zone` with the zone's IANA id.
All of them MUST be astronomical (SKY-3), for the crosshair and the selected day and time.

#### Scenario: The details list their entries in order for Interlaken on 21 December
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details` shows `Altitude 500 m Day length <h> h <m> min Azimuth <azimuth>° <direction> Elevation <elevation>° Sunrise <sunrise> Sunset <sunset> Civil dawn <dawn> Civil dusk <dusk> Time zone Europe/Zurich` where:
  | placeholder | value            | tolerance |
  | h           | 8                |           |
  | m           | 33               | ±2        |
  | azimuth     | any whole number |           |
  | direction   | any text         |           |
  | elevation   | any number       |           |
  | sunrise     | 08:10            | ±2 min    |
  | sunset      | 16:43            | ±2 min    |
  | dawn        | 07:35            | ±2 min    |
  | dusk        | 17:19            | ±2 min    |
- AND `#details-whole-day` is not shown

#### Scenario: The details are those of the selected day
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the date 2025-06-21
- THEN `#details-sunrise` shows `Sunrise 05:34` with each time ±2 min
- AND `#details-sunset` shows `Sunset 21:25` with each time ±2 min
- AND `#details-civil-dawn` shows `Civil dawn 04:55` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 22:06` with each time ±2 min
- AND `#details-day-length` shows `Day length <h> h <m> min` where:
  | placeholder | value | tolerance |
  | h           | 15    |           |
  | m           | 51    | ±2        |

#### Scenario: The sun's details are astronomical whatever the terrain
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`
- AND `#details-altitude` shows `Altitude unknown`
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#details-day-length` shows `Day length <h> h <m> min` where:
  | placeholder | value | tolerance |
  | h           | 8     |           |
  | m           | 33    | ±2        |

#### Scenario: The details give the device's time zone and its times, not the location's
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-time-zone` shows `Time zone America/New_York`
- AND `#details-sunrise` shows `Sunrise 02:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 10:43` with each time ±2 min

#### Scenario: In the midnight sun the details say that the sun is above the horizon all day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the horizon at 78.2232° N, 15.6267° E is complete at 0° in every direction
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#details-whole-day` shows `Sun above the horizon all day`
- AND `#details` shows `Altitude 500 m Day length <h> h <m> min Azimuth <azimuth>° <direction> Elevation <elevation>° Sunrise none this day Sunset none this day Civil dawn none this day Civil dusk none this day Sun above the horizon all day Time zone Europe/Oslo` where:
  | placeholder | value            |
  | h           | at least 23      |
  | m           | any whole number |
  | azimuth     | any whole number |
  | direction   | any text         |
  | elevation   | at least 0       |

#### Scenario: In the polar night the details say that the sun is below the horizon all day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the horizon at 78.2232° N, 15.6267° E is complete at 0° in every direction
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#details-whole-day` shows `Sun below the horizon all day`
- AND `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-day-length` shows `Day length <h> h <m> min` where:
  | placeholder | value | tolerance |
  | h           | 0     |           |
  | m           | 0     | ±2        |

#### Scenario: A day with a sunrise and no sunset has no line about the whole day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-05-16 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the horizon at 69.6492° N, 18.9553° E is complete at 0° in every direction
- AND the app is launched showing 69.6492° N, 18.9553° E at map zoom 12
- THEN `#details-sunrise` shows `Sunrise <time>` where:
  | placeholder | value    |
  | time        | any time |
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` is not shown

### Requirement: INFO-9 Details – day length, azimuth and elevation
`Day length` MUST read `<h> h <m> min`.
`Azimuth` MUST read whole degrees, 360 shown as 0, and the 8-point compass direction: `127° SE`.
`Elevation` MUST read the apparent elevation with one decimal: `23.4°`.

#### Scenario: The azimuth reads 127° SE and the apparent elevation 23.4°
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 126.6° and the geometric elevation 23.33°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 127° SE`
- AND `#details-elevation` shows `Elevation 23.4°`

#### Scenario: The azimuth and the elevation are those of the sun at the selected time
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth <azimuth>° S` where:
  | placeholder | value | tolerance |
  | azimuth     | 173.5 | ±0.5      |
- AND `#details-elevation` shows `Elevation <elevation>°` where:
  | placeholder | value | tolerance |
  | elevation   | 19.7  | ±0.1      |
- WHEN the user selects the time 02:00
- THEN `#details-azimuth` shows `Azimuth 47° NE`
- AND `#details-elevation` shows `Elevation <elevation>°` where:
  | placeholder | value | tolerance |
  | elevation   | -60.1 | ±0.1      |

#### Scenario: An azimuth that rounds to 360 reads 0, and a negative elevation has a minus sign
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 359.6° and the geometric elevation -12.34°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 0° N`
- AND `#details-elevation` shows `Elevation -12.3°`

#### Scenario: The four main compass directions
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 20°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 90° E`
- WHEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the user selects the time 12:05
- THEN `#details-azimuth` shows `Azimuth 180° S`
- WHEN the sun at the crosshair is at the azimuth 270° and the geometric elevation 20°
- AND the user selects the time 12:10
- THEN `#details-azimuth` shows `Azimuth 270° W`
- WHEN the sun at the crosshair is at the azimuth 2° and the geometric elevation 20°
- AND the user selects the time 12:15
- THEN `#details-azimuth` shows `Azimuth 2° N`

#### Scenario: The four compass directions in between
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 45° and the geometric elevation 20°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 45° NE`
- WHEN the sun at the crosshair is at the azimuth 113° and the geometric elevation 20°
- AND the user selects the time 12:05
- THEN `#details-azimuth` shows `Azimuth 113° SE`
- WHEN the sun at the crosshair is at the azimuth 225° and the geometric elevation 20°
- AND the user selects the time 12:10
- THEN `#details-azimuth` shows `Azimuth 225° SW`
- WHEN the sun at the crosshair is at the azimuth 315° and the geometric elevation 20°
- AND the user selects the time 12:15
- THEN `#details-azimuth` shows `Azimuth 315° NW`

#### Scenario: The day length reads hours and minutes
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-day-length` shows `Day length <h> h <m> min` where:
  | placeholder | value | tolerance |
  | h           | 8     |           |
  | m           | 33    | ±2        |

### Requirement: INFO-9 Details – sun events
`Sunrise`, `Sunset`, `Civil dawn` and `Civil dusk` MUST read `HH:mm`, with the UTC offset where it differs from the selected time's, or `none this day`.

#### Scenario: The sun events read HH:mm without an offset on an ordinary day
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-civil-dawn` shows `Civil dawn 07:35` with each time ±2 min
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 17:19` with each time ±2 min

#### Scenario: The sun events carry their offset where it differs from the selected time's
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-sunrise` shows `Sunrise 07:12` with each time ±2 min
- AND `#details-sunset` shows `Sunset 19:55` with each time ±2 min
- WHEN the user selects the time 01:00
- THEN `#details-sunrise` shows `Sunrise 07:12 UTC+2` with each time ±2 min
- AND `#details-sunset` shows `Sunset 19:55 UTC+2` with each time ±2 min
- AND `#details-civil-dawn` shows `Civil dawn <time> UTC+2` where:
  | placeholder | value    |
  | time        | any time |
- AND `#details-civil-dusk` shows `Civil dusk <time> UTC+2` where:
  | placeholder | value    |
  | time        | any time |

#### Scenario: An event that does not occur reads none this day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the horizon at 78.2232° N, 15.6267° E is complete at 0° in every direction
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`

### Requirement: INFO-9 Details – toggle
The details toggle MUST be collapsed at the first launch and MUST remember its state.

#### Scenario: The details are collapsed at the first launch and expand on a tap
@android @ios @web
- GIVEN the app is launched
- THEN `#details` is not shown
- AND `#details-toggle` is shown
- WHEN the user taps `#details-toggle`
- THEN `#details` is shown
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: The toggle remembers its state across launches
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#details-toggle`
- WHEN the app is closed
- AND the app is launched
- THEN `#details` is shown
- WHEN the user taps `#details-toggle`
- THEN `#details` is not shown
- WHEN the app is closed
- AND the app is launched
- THEN `#details` is not shown

### Requirement: INFO-10 Sun line
A line from the crosshair MUST point towards the sun's azimuth, north up, about two ninths of the map's shorter side long, stopping before any control.

#### Scenario: The sun line points to the sun's azimuth
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 127° and the geometric elevation 20°
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-line` is shown
- AND the sun line points to the azimuth 127°

#### Scenario: The sun line is drawn north up
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 20°
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-symbol` lies right of `#crosshair`
- WHEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the user selects the time 12:05
- THEN `#sun-symbol` lies below `#crosshair`
- WHEN the sun at the crosshair is at the azimuth 270° and the geometric elevation 20°
- AND the user selects the time 12:10
- THEN `#sun-symbol` lies left of `#crosshair`
- WHEN the sun at the crosshair is at the azimuth 0° and the geometric elevation 20°
- AND the user selects the time 12:15
- THEN `#sun-symbol` lies above `#crosshair`

#### Scenario: The sun line is about two ninths of the shorter side long in the compact layout
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 20°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND the sun line is 89 pt long (±15 %)

#### Scenario: The sun line is about two ninths of the shorter side long in the wide layout
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND the sun line is 89 pt long (±15 %)

#### Scenario: The sun line stops before the panel and before the controls at the top
@android @ios @web
- GIVEN the text size is 200 %
- AND the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-line` lies above `#sun-panel`
- AND `#sun-symbol` lies above `#sun-panel`
- WHEN the sun at the crosshair is at the azimuth 0° and the geometric elevation 20°
- AND the user selects the time 12:05
- THEN `#sun-line` lies below `#overlay-toggle`
- AND `#sun-symbol` lies below `#overlay-toggle`
- AND `#sun-line` lies below `#coordinates-label`

### Requirement: INFO-10 Sun line – style
The line MUST be solid in sun, dashed in shade, and dotted when unknown or not computed yet.

#### Scenario: The sun line is solid in sun
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the sun line is solid

#### Scenario: The sun line is dashed in shade
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dashed

#### Scenario: The sun line is dashed at night
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dashed

#### Scenario: The sun line is dotted when the state is unknown
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   | 80°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dotted

#### Scenario: The sun line is dotted until the state is computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dotted
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the sun line is solid

### Requirement: INFO-10 Sun line – sun symbol
The line MUST end in a sun symbol, a disc with an Ink edge, so that the line explains itself.
The disc MUST be filled Sun where the badge (INFO-7) reads `Sun`, empty for `Shade`, filled Night for `Night`, hatched (LOOK-3) for `Unknown` and Fog for `…`.

#### Scenario: The sun symbol is filled Sun where the badge reads Sun
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND `#sun-symbol` is shown
- AND the sun symbol's fill is sun

#### Scenario: The sun symbol is empty with an Ink edge where the badge reads Shade
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the sun symbol's fill is empty
- AND the foreground of `#sun-symbol` is #14202B

#### Scenario: The sun symbol is filled Night where the badge reads Night
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the sun symbol's fill is night

#### Scenario: The sun symbol is hatched where the badge reads Unknown
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   | 80°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun symbol's fill is hatched

#### Scenario: The sun symbol is filled Fog where the badge reads …
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the sun symbol's fill is fog
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the sun symbol's fill is sun

### Requirement: INFO-11 Following input
The sun's position, the details and the sun line MUST follow the location and time continuously.
Intermediate inputs MAY be skipped; the final values MUST always belong to the last input.

#### Scenario: After several changes of time the details belong to the last one
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 15:00
- AND the text of `#details-azimuth` is noted as `azimuth at 15:00`
- AND the text of `#details-elevation` is noted as `elevation at 15:00`
- WHEN the user selects the time 08:30
- AND the user drags the time tape 100 pt left
- AND the user flings the time tape right
- AND the user drags the time tape until the needle is at 15:00
- THEN `#selected-time` shows `15:00`
- AND `#details-azimuth` shows the text noted as `azimuth at 15:00`
- AND `#details-elevation` shows the text noted as `elevation at 15:00`

#### Scenario: The elevation, the sun line and its symbol follow the time into the night and back
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 02:00
- THEN the sun line is dashed
- AND the sun symbol's fill is night
- AND `#details-elevation` shows `Elevation <elevation>°` where:
  | placeholder | value     |
  | elevation   | at most 0 |
- WHEN the user selects the time 12:00
- THEN the sun line is solid
- AND the sun symbol's fill is sun
- AND `#details-elevation` shows `Elevation <elevation>°` where:
  | placeholder | value      |
  | elevation   | at least 0 |

#### Scenario: The sun line follows the selected time to the sun's azimuth
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the sun line points to the azimuth 173.5°
- WHEN the user selects the time 02:00
- THEN the sun line points to the azimuth 46.9°

#### Scenario: The details follow the time while the tape is dragged
@android @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 23:55
- AND the text of `#details-azimuth` is noted as `azimuth at 23:55`
- AND the text of `#details-elevation` is noted as `elevation at 23:55`
- AND the user selects the time 23:50
- WHEN the user starts dragging the time tape
- AND the user moves the finger 100 pt left
- THEN `#selected-time` shows `23:55`
- AND `#details-azimuth` shows the text noted as `azimuth at 23:55`
- AND `#details-elevation` shows the text noted as `elevation at 23:55`

#### Scenario: The details follow the crosshair to the midnight sun and back
@android @ios @web
- GIVEN the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the horizon at 78.2232° N, 15.6267° E is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 5
- THEN `#details-sunrise` shows `Sunrise 05:34` with each time ±2 min
- AND `#details-whole-day` is not shown
- WHEN the user pans the map to 78.2232° N, 15.6267° E
- THEN `#details-sunrise` shows `Sunrise none this day`
- AND `#details-whole-day` shows `Sun above the horizon all day`
- WHEN the user pans the map to Interlaken
- THEN `#details-sunrise` shows `Sunrise 05:34` with each time ±2 min
- AND `#details-whole-day` is not shown

#### Scenario: A detail follows the crosshair while the map is dragged
@android @web
- GIVEN the terrain around Interlaken is:
  | part   | from  | to     | azimuths | height |
  | ground |       |        |          | 500 m  |
  | band   | 100 m | 3000 m |          | 800 m  |
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 14
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt down
- THEN `#details-altitude` shows `Altitude 800 m`
- AND `#sun-line` is shown
