# time Specification

## Purpose

The time zone of every time, the selected time, the selected day and the steps of a day: the rules CLOCK-1 to CLOCK-4 of section 2.5 of spec/SPEC.md.

## Requirements

### Requirement: CLOCK-1 Time zone
Times MUST never be converted to the zone of the location.
A change of zone MUST take effect when the app next returns to the front, or at the next launch; the selected time MUST stay the same instant.

#### Scenario: The sun events of a place are not converted to the zone of the place
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `12:00`
- AND `#details-sunrise` shows `Sunrise 02:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 10:43` with each time ±2 min
- AND `#details-time-zone` shows `Time zone America/New_York`

#### Scenario: A change of time zone takes effect when the app returns to the front
@android @ios @web
- GIVEN the app is launched
- WHEN the device's time zone is `America/New_York`
- THEN `#selected-time` shows `12:00`
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN `#selected-time` shows `06:00`

#### Scenario: A change of time zone takes effect at the next launch
@android @ios @web
- GIVEN the app is launched
- WHEN the device's time zone is `America/New_York`
- AND the app is closed
- AND the app is launched
- THEN `#selected-time` shows `06:00`

#### Scenario: Sunrise and sunset in Tokyo are times of the device zone Asia/Tokyo
@android @ios @web
- GIVEN the case `ref-14`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: CLOCK-1 Time zone – the device's zone
Apps: every time shown or entered MUST be wall-clock time in the device's time zone as it was when the app started or last returned to the front.

#### Scenario: Times are shown and entered as wall-clock time of the device's zone
@android @ios
- GIVEN the device's time zone is `Asia/Tokyo`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `12:00`
- AND `#details-time-zone` shows `Time zone Asia/Tokyo`
- AND the state badge is night
- WHEN the user selects the time 20:00
- THEN `#selected-time` shows `20:00`
- AND the state badge is sun

### Requirement: CLOCK-1 Time zone – the browser's zone
Web: every time shown or entered MUST be wall-clock time in the browser's zone as it was when the app started or last returned to the front.

#### Scenario: Times are shown and entered as wall-clock time of the browser's zone
@web
- GIVEN the device's time zone is `Asia/Tokyo`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `12:00`
- AND `#details-time-zone` shows `Time zone Asia/Tokyo`
- AND the state badge is night
- WHEN the user selects the time 20:00
- THEN `#selected-time` shows `20:00`
- AND the state badge is sun

### Requirement: CLOCK-2 Selected time
The selected time MUST be one instant, to the minute.
A wall-clock time that a clock change skips MUST move forward by the gap; a time that occurs twice MUST mean its first occurrence.

#### Scenario: The selected time at launch is an instant to the minute
@android @ios @web
- GIVEN the current time is 2025-12-21 12:03:40
- AND the app is launched
- THEN the time under the needle is 12:03:00
- AND `#selected-time` shows `12:03`

#### Scenario: A time entered in the hour that the clocks skip moves forward by the gap
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- WHEN the user selects the time 02:30
- THEN the time under the needle is 03:30 UTC+2

#### Scenario: A time entered in the hour that occurs twice means its first occurrence
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- WHEN the user selects the time 02:30
- THEN the time under the needle is 02:30 UTC+2

#### Scenario: A date on which the kept wall-clock time is skipped moves the time forward by the gap
@android @ios @web
- GIVEN the current time is 2025-03-29 02:30
- AND the app is launched
- WHEN the user selects the date 2025-03-30
- THEN the time under the needle is 03:30 UTC+2

#### Scenario: A date on which the kept wall-clock time occurs twice takes its first occurrence
@android @ios @web
- GIVEN the current time is 2025-10-25 02:30
- AND the app is launched
- WHEN the user selects the date 2025-10-26
- THEN the time under the needle is 02:30 UTC+2

### Requirement: CLOCK-3 Selected day
The selected day MUST run from 00:00 of the selected date up to 00:00 of the next date, on the real timeline: 24 hours, or 23 or 25 on a day with a clock change.
Where a clock change skips 00:00, the day MUST start at the first instant after the gap (CLOCK-2).
Every result "of the day" MUST use exactly this window.

#### Scenario: An ordinary day is 24 hours long
@android @ios @web
- GIVEN the app is launched
- THEN the strip has 288 steps of 5 min
- AND the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

#### Scenario: The day on which the clocks go forward is 23 hours long
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN the strip has 276 steps of 5 min
- AND the time tape's hour labels are `0 1 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

#### Scenario: The day on which the clocks go back is 25 hours long
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- THEN the strip has 300 steps of 5 min
- AND the time tape's hour labels are `0 1 2 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

#### Scenario: A day whose 00:00 is skipped starts at the first instant after the gap
@android @ios @web
- GIVEN the device's time zone is `Asia/Beirut`
- AND the current time is 2025-03-30 12:00
- AND the app is launched
- THEN the strip has 276 steps of 5 min
- AND the time tape's hour labels are `1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`
- WHEN the user selects the time 00:00
- THEN the time under the needle is 01:00

#### Scenario: A sunset just after the next midnight is not an event of the selected day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-05-16 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 69.6492° N, 18.9553° E at map zoom 10
- THEN `#details-sunset` shows `Sunset none this day`
- WHEN the user selects the date 2025-05-17
- THEN `#details-sunset` shows `Sunset <t>` where:
  | placeholder | value    |
  | t           | any time |

#### Scenario: The events of 21 June at Interlaken are those within the selected day
@android @ios @web
- GIVEN the case `ref-8`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The events of 21 December at Interlaken are those within the selected day
@android @ios @web
- GIVEN the case `ref-9`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The events of the March equinox are those within the selected day
@android @ios @web
- GIVEN the case `ref-10`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The events of the September equinox are those within the selected day
@android @ios @web
- GIVEN the case `ref-11`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The events of the 23-hour day on which the clocks go forward
@android @ios @web
- GIVEN the case `ref-12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The events of the 25-hour day on which the clocks go back
@android @ios @web
- GIVEN the case `ref-13`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The selected day in Tokyo is a day of the device zone, not of UTC
@android @ios @web
- GIVEN the case `ref-14`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day window on the day the clocks go back is 25 hours
@android @ios @web
- GIVEN the case `ref-22-fall-back`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day window on the day the clocks go forward is 23 hours
@android @ios @web
- GIVEN the case `ref-22-spring-forward`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day window on an ordinary winter day is 24 hours
@android @ios @web
- GIVEN the case `ref-22-winter`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: CLOCK-4 Steps
A step size s MUST be 5, 10, 15, 20 or 30 min.
The steps of a day MUST be its start plus k·s, for every k·s shorter than the day.
A time MUST round to the nearest step by real time; an exact half MUST go to the later step, and a time after the last step MUST go to the last step.

#### Scenario: A step of 5 min gives 288 steps on a day of 24 hours
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- THEN the strip has 288 steps of 5 min

#### Scenario: A step of 10 min gives 144 steps on a day of 24 hours
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min

#### Scenario: A custom step of 15 min gives 96 steps on a day of 24 hours
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade step | 15 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 96 steps of 15 min

#### Scenario: A custom step of 20 min gives 72 steps on a day of 24 hours
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade step | 20 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 72 steps of 20 min

#### Scenario: A custom step of 30 min gives 48 steps on a day of 24 hours
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 48 steps of 30 min

#### Scenario: A time rounds to the nearest step when Sun & shade is selected
@android @ios @web
- GIVEN the current time is 2025-12-21 12:03
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the time under the needle is 12:05
- AND the needle is on a step

#### Scenario: An exact half goes to the later step, and a time after the last step to the last step
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 12:04
- THEN the time under the needle is 12:00
- WHEN the user selects the time 12:05
- THEN the time under the needle is 12:10
- WHEN the user selects the time 23:57
- THEN the time under the needle is 23:50

#### Scenario: Steps and rounding go by real time on a day with a clock change of 30 min
@android @ios @web
- GIVEN the device's time zone is `Australia/Lord_Howe`
- AND the current time is 2025-10-05 12:00
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade step | 20 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 71 steps of 20 min
- AND the time under the needle is 12:10

#### Scenario: A 25-hour day has 300 steps of 5 min and 150 steps of 10 min
@android @ios @web
- GIVEN the case `ref-22-fall-back`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A 23-hour day has 276 steps of 5 min and 138 steps of 10 min
@android @ios @web
- GIVEN the case `ref-22-spring-forward`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A 24-hour day has 288 steps of 5 min and 144 steps of 10 min
@android @ios @web
- GIVEN the case `ref-22-winter`
- WHEN the case runs
- THEN the result of the case is as expected
