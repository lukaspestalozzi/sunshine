# sun-position Specification

## Purpose

The sun position, the sun events and day length, the information panel's sun values and the sun line (spec/SPEC.md 3.3).

## Requirements

### Requirement: SUN-1 Sun position
For the selected location and the selected instant the app MUST compute the sun position of DOM-20 (azimuth within ±0.2°, elevation within ±0.1° of the NOAA solar position algorithm), offline, for any location, at once. Proven by the cases ref-1, ref-2, ref-3 and ref-5.

#### Scenario: Azimuth and elevation at Interlaken at noon on 21 December
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the number in "details-azimuth" is 173.5 within 0.7
- **AND** the number in "details-elevation" is 19.7 within 0.15
- **AND** the sun line points to 173.5° within 1.2°

#### Scenario: The sun position is computed offline
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-06-21 15:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the number in "details-azimuth" is 225.4 within 0.7
- **AND** the number in "details-elevation" is 60.6 within 0.15

#### Scenario: The sun position is computed far from the Alps
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 12
- **WHEN** the app is launched
- **THEN** "details-azimuth" is shown
- **AND** the number in "details-elevation" is -11.7 within 0.15

#### Scenario: Case ref-1 proves SUN-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-1`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-2 proves SUN-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-2`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-3 proves SUN-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-3`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-5 proves SUN-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-5`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: SUN-4 Sun events of the selected day
For the selected location and date the app MUST determine the first occurrence within the selected day (DOM-17) of civil dawn (the centre rising through −6° geometric), sunrise (rising through −0.833°), sunset (setting through −0.833°) and civil dusk (setting through −6°), astronomically (DOM-23), within ±2 minutes. Proven by the cases ref-8, ref-9, ref-10, ref-11, ref-12, ref-13 and ref-14.

#### Scenario: The events at Interlaken on 21 December
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-civil-dawn" shows the time "07:35" within 2 min
- **AND** the text of "details-sunrise" shows the time "08:10" within 2 min
- **AND** the text of "details-sunset" shows the time "16:43" within 2 min
- **AND** the text of "details-civil-dusk" shows the time "17:19" within 2 min

#### Scenario: The events ignore the terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-sunrise" shows the time "08:10" within 2 min
- **AND** the text of "details-sunset" shows the time "16:43" within 2 min

#### Scenario: Case ref-8 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-8`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-9 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-9`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-10 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-10`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-11 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-11`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-12 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-12`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-13 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-13`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-14 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-14`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: SUN-4 Sun events of the selected day: absent events and whole-day class
An event that does not occur within the selected day MUST be reported as absent, never replaced by an event of another day or by an estimate. When neither sunrise nor sunset occurs, the day MUST be classed as above the horizon all day or below the horizon all day (REF-17 to REF-20). Proven by the cases ref-17, ref-18, ref-19 and ref-20.

#### Scenario: Midnight sun at Longyearbyen has no events
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-06-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-civil-dawn" is "Civil dawn none this day"
- **AND** the text of "details-sunrise" is "Sunrise none this day"
- **AND** the text of "details-sunset" is "Sunset none this day"
- **AND** the text of "details-civil-dusk" is "Civil dusk none this day"
- **AND** the text of "details-whole-day" is "Sun above the horizon all day"

#### Scenario: Polar night at Longyearbyen is below the horizon all day
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-sunrise" is "Sunrise none this day"
- **AND** the text of "details-sunset" is "Sunset none this day"
- **AND** the text of "details-whole-day" is "Sun below the horizon all day"

#### Scenario: Tromsø on 16 May has a sunrise and no sunset
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-05-16 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 69.6492, 18.9553 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-sunset" is "Sunset none this day"
- **AND** the text of "details-civil-dawn" is "Civil dawn none this day"
- **AND** the text of "details-civil-dusk" is "Civil dusk none this day"
- **AND** the text of "details-sunrise" is not "Sunrise none this day"
- **AND** "details-whole-day" is not shown

#### Scenario: Tromsø on 17 May shows the sunset before the sunrise
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-05-17 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 69.6492, 18.9553 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-sunset" shows the time "00:07" within 2 min
- **AND** the text of "details-sunrise" shows the time "01:13" within 2 min

#### Scenario: An ordinary day has no whole-day text
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** "details-whole-day" is not shown

#### Scenario: Case ref-17 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-17`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-18 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-18`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-19 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-19`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-20 proves SUN-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-20`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: SUN-5 Day length
The day length MUST be the total time within the selected day during which the sun is above the horizon (DOM-23), counting every interval, also on a day with two sunrises or two sunsets; the details then show the first occurrence of each event. Above the horizon all day it MUST equal the day's actual length (DOM-17); below all day it MUST be 0. Tolerance ±2 minutes. Proven by the cases ref-6, ref-7, ref-15, ref-16, ref-17 and ref-18.

#### Scenario: The day length at Interlaken on 21 December and 21 June
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **THEN** the text of "details-day-length" shows the duration "8 h 33 min" within 2 min
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "details-day-length" shows the duration "15 h 51 min" within 2 min

#### Scenario: A day with a sunset after midnight and a later sunrise counts both intervals
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-05-17 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 69.6492, 18.9553 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-day-length" shows the duration "22 h 55 min" within 2 min
- **AND** the text of "details-sunset" shows the time "00:07" within 2 min
- **AND** the text of "details-sunrise" shows the time "01:13" within 2 min

#### Scenario: A day with two sunsets counts every interval and shows the first occurrences
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-07-27 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 69.6492, 18.9553 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-day-length" shows the duration "22 h 33 min" within 2 min
- **AND** the text of "details-sunset" shows the time "00:10" within 2 min
- **AND** the text of "details-sunrise" shows the time "01:33" within 2 min
- **AND** "details-whole-day" is not shown

#### Scenario: Above the horizon all day the day length is the day's length
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-06-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-day-length" is "Day length 24 h 0 min"

#### Scenario: Below the horizon all day the day length is 0
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-day-length" is "Day length 0 h 0 min"

#### Scenario: Case ref-6 proves SUN-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-6`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-7 proves SUN-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-7`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-15 proves SUN-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-15`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-16 proves SUN-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-16`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-17 proves SUN-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-17`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-18 proves SUN-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-18`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: SUN-6 Information panel
The map screen MUST always show the information panel for the selected location and time, with the parts of UI-18, placed as UI-14 and UI-17 specify: the date/time row (TIME-3), the state badge and the headline (PSUN-9), the time tape, the footer row with the details toggle and the progress (TIME-17), and the details (SUN-7).

#### Scenario: The panel shows its parts at launch
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "sun-panel" is shown
- **AND** "date-button" is shown
- **AND** "selected-time" is shown
- **AND** "now-button" is shown
- **AND** "sun-state" is shown
- **AND** "sunshine-headline" is shown
- **AND** "time-tape" is shown
- **AND** "details-toggle" is shown
- **AND** "tape-progress" is shown

#### Scenario: The panel stays shown on the Sun & shade overlay and offline
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "sun-panel" is shown
- **AND** "sun-state" is shown
- **AND** "sunshine-headline" is shown

### Requirement: SUN-6 Information panel: state badge
The state badge (UI-51) MUST show the crosshair's sunshine state at the selected time (PSUN-2) with exactly one text: sun `Sun`; shade at night (upper edge at or below 0°) `Night`; shade with the upper edge above 0° `Shade`; unknown or not computed yet with the upper edge below −3.5° `Night`; unknown with the upper edge at or above −3.5° `Unknown`; not computed yet with the upper edge at or above −3.5° `…`.

#### Scenario: Sun shows Sun
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Sun"
- **AND** the state badge shows the state "sun"

#### Scenario: Shade at night shows Night
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 07:40"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Night"
- **AND** the state badge shows the state "night"

#### Scenario: Terrain shade with the upper edge above 0° shows Shade
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 09:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Shade"
- **AND** the state badge shows the state "shade"

#### Scenario: Unknown with the upper edge below −3.5° shows Night
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the current time is "2025-12-21 07:40"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Night"

#### Scenario: Not computed yet with the upper edge below −3.5° shows Night
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the current time is "2025-12-21 07:40"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Night"
- **AND** the text of "sunshine-headline" is "Sunshine …"

#### Scenario: Unknown at night with the upper edge at or above −3.5° shows Unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the current time is "2025-12-21 08:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Unknown"
- **AND** the state badge shows the state "unknown"
- **AND** the strip state at "08:00" is "night"

#### Scenario: Not computed yet in daytime shows the ellipsis
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "…"
- **AND** the state badge shows the state "not computed"

### Requirement: SUN-7 Details
The details toggle MUST expand and collapse the details below the footer row. Its accessible name MUST be `Show details` while collapsed and `Hide details` while expanded. The details MUST be collapsed at the first launch after installing and MUST keep the state the user last chose across rotation, restarts and updates (SET-17). Expanded, they SHALL show the cells of UI-18 with the texts of ELEV-7 and SUN-8.

#### Scenario: The details are collapsed at the first launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **WHEN** the app is launched
- **THEN** "details" is not shown
- **AND** the accessible name of "details-toggle" is "Show details"

#### Scenario: The toggle expands the details with their cells
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **WHEN** the user taps "details-toggle"
- **AND** the app settles
- **THEN** "details" is shown
- **AND** the accessible name of "details-toggle" is "Hide details"
- **AND** "details-altitude" is shown
- **AND** "details-day-length" is shown
- **AND** "details-azimuth" is shown
- **AND** "details-elevation" is shown
- **AND** "details-sunrise" is shown
- **AND** "details-sunset" is shown
- **AND** "details-civil-dawn" is shown
- **AND** "details-civil-dusk" is shown
- **AND** "details-time-zone" is shown
- **AND** the setting "Details" is stored as "expanded"

#### Scenario: The toggle collapses the details again
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the user taps "details-toggle"
- **AND** the app settles
- **THEN** "details" is not shown
- **AND** the accessible name of "details-toggle" is "Show details"
- **AND** the setting "Details" is stored as "collapsed"

#### Scenario: The chosen state is kept across rotation and restart
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **AND** the user taps "details-toggle"
- **AND** the app settles
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the app settles
- **THEN** "details" is shown
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** "details" is shown
- **AND** the accessible name of "details-toggle" is "Hide details"

### Requirement: SUN-8 Detail texts: azimuth and elevation
The azimuth MUST be rounded to whole degrees, half up (360 shown as 0), then `°`, a space and the 8-point direction of the rounded value: 338–359 and 0–22 `N`, 23–67 `NE`, 68–112 `E`, 113–157 `SE`, 158–202 `S`, 203–247 `SW`, 248–292 `W`, 293–337 `NW`. The elevation MUST be the apparent elevation (DOM-21) with one decimal, rounded half away from zero, then `°`.

#### Scenario: An azimuth that rounds to 360 is shown as 0° N
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 00:26"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-azimuth" is "Azimuth 0° N"

#### Scenario: 22° is N and 23° is NE
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 01:05"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **THEN** the text of "details-azimuth" is "Azimuth 22° N"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "01:07"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 23° NE"

#### Scenario: The directions E, SE, S, SW, W and NW
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 04:49"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **THEN** the text of "details-azimuth" is "Azimuth 90° E"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "09:06"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 135° SE"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "12:26"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 180° S"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:46"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 225° SW"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "20:02"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 270° W"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "22:58"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 315° NW"

#### Scenario: 337° is NW and 338° is N
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 23:46"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **THEN** the text of "details-azimuth" is "Azimuth 337° NW"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "23:48"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-azimuth" is "Azimuth 338° N"

#### Scenario: The elevation has one decimal and a degree sign
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the number in "details-elevation" is -60.1 within 0.15
- **AND** the text of "details-elevation" contains "Elevation -60."
- **AND** the text of "details-elevation" contains "°"

### Requirement: SUN-8 Detail texts: events, day length, zone and whole day
Civil dawn, sunrise, sunset and civil dusk MUST be `HH:mm`, rounded to the nearest minute, followed by a space and the offset (DOM-18) when the rounded event's UTC offset differs from the selected time's; an absent event `none this day`. The day length MUST be `<hours> h <minutes> min`, rounded to the nearest minute; the time zone the IANA identifier; the whole-day text, only when the sun is on one side all day, `Sun above the horizon all day` or `Sun below the horizon all day`.

#### Scenario: An event after the clocks go forward shows its offset
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 01:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **THEN** the text of "details-sunrise" shows the time "07:12" within 2 min
- **AND** the text of "details-sunrise" contains " UTC+2"
- **AND** the text of "details-sunset" contains " UTC+2"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "12:00"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "details-sunrise" does not contain "UTC"
- **AND** the text of "details-sunset" does not contain "UTC"

#### Scenario: An event after the clocks go back shows its offset
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 01:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-sunrise" shows the time "07:02" within 2 min
- **AND** the text of "details-sunrise" contains " UTC+1"
- **AND** the text of "details-sunset" contains " UTC+1"

#### Scenario: The day length, the time zone and no whole-day text on an ordinary day
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-day-length" shows the duration "8 h 33 min" within 2 min
- **AND** the text of "details-day-length" contains " h "
- **AND** the text of "details-day-length" contains " min"
- **AND** the text of "details-time-zone" is "Time zone Europe/Zurich"
- **AND** "details-whole-day" is not shown

#### Scenario: Absent events and the whole-day text
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Oslo"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "details-civil-dawn" is "Civil dawn none this day"
- **AND** the text of "details-whole-day" is "Sun below the horizon all day"
- **AND** the text of "details-time-zone" is "Time zone Europe/Oslo"

### Requirement: SUN-9 Sun direction line
Once the sun's position is known, the map MUST show the sun line from the crosshair's centre towards the sun's azimuth (±1°), sized and drawn as UI-16 specifies. Its style MUST follow the sunshine state at the selected location and time (PSUN-2): solid while sun; dashed while shade; dotted while unknown or not computed yet, e.g. while the map moves; but dashed whenever the upper edge is below −3.5°.

#### Scenario: The line points to the sun's azimuth and is solid in the sun
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "sun-line" is shown
- **AND** the sun line points to 173.5° within 1.2°
- **AND** the sun line is "solid"

#### Scenario: The line is dashed in terrain shade
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 09:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the sun line is "dashed"
- **AND** the sun line points to 133.7° within 1.2°

#### Scenario: The line is dotted while the state is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 09:30"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the sun line is "dotted"

#### Scenario: The line is dotted while the map moves and until the new horizon is computed
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **AND** the sun line is "solid"
- **WHEN** the user drags the map by 100 pt right and 0 pt down and keeps the finger down
- **THEN** the sun line is "dotted"
- **WHEN** the user lifts the finger
- **AND** the app settles
- **THEN** the sun line is "solid"

#### Scenario: The line is dashed below −3.5° while the state is not computed yet
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the current time is "2025-12-21 07:40"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the sun line is "dashed"

#### Scenario: The line is dotted at night above −3.5° while the state is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the current time is "2025-12-21 08:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the sun line is "dotted"

### Requirement: SUN-10 Updates and performance
The panel's sun values and the sun line MUST follow the map centre continuously while the map moves, and every change of the selected time, without waiting for the camera to rest (DOM-12), within the budget of PERF-3 (5 ms). Intermediate inputs MAY be skipped, but the values shown once the inputs stop MUST be those of the last location and time.

#### Scenario: The sun line follows the map before the camera rests
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 5
- **AND** the app settles
- **WHEN** the user drags the map by 200 pt right and 0 pt down and keeps the finger down
- **THEN** the sun line points to 169.2° within 1.2°
- **AND** the text of "coordinates-label" is "46.6863° N, 3.4687° E"

#### Scenario: The details follow a change of the selected time at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags "time-tape" by -70 pt right
- **THEN** the number in "details-azimuth" is 188.1 within 0.7
- **AND** the number in "details-elevation" is 19.5 within 0.15
- **AND** the sun line points to 188.1° within 1.2°

#### Scenario: After several moves the values are those of the last location
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 5
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** the sun line points to 169.2° within 1.2°

#### Scenario: Sun position, events and day length are recomputed within 5 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the fastest of 3 runs after 2 warm-up runs of "the sun position, events and day length for a new time or location" takes at most 5 ms
