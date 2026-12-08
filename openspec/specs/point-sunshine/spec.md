# point-sunshine Specification

## Purpose

The sunshine state at the crosshair, the sun periods of the selected day and the headline (spec/SPEC.md 3.6).

## Requirements

### Requirement: PSUN-2 Sunshine state at an instant
For the crosshair and an instant, the sunshine state MUST be sun, shade or unknown as DOM-26 defines, by the sun's upper edge (DOM-22) against the horizon at the sun's azimuth, taken as PSUN-3 specifies (REF-50, REF-51, REF-58, REF-59). Proven by the cases ref-21, ref-50-point, ref-51-point, ref-58-point and ref-59-point.

#### Scenario: At Interlaken at 15:00 on 21 December the sun is behind a peak
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 15:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "shade"
- **AND** the text of "sun-state" is "Shade"
- **AND** the sun line is "dashed"

#### Scenario: At Interlaken at 12:00 on 21 December the sun shines
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the text of "sun-state" is "Sun"
- **AND** the sun line is "solid"

#### Scenario: The state at a new time comes from the same horizon
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "sun-state" is "Shade"
- **AND** no elevation tile was read

#### Scenario: Case ref-21 proves PSUN-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-21`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-50-point proves PSUN-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-51-point proves PSUN-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-51-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-58-point proves PSUN-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-point proves PSUN-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: PSUN-3 Horizon between grid azimuths
At an azimuth between two grid azimuths of the profile, the angle or the lower bound MUST be the linear interpolation of the two neighbours (HOR-1); the horizon SHALL be complete only if both neighbours are, and the upper bound is the larger of the two neighbours' upper bounds. At a grid azimuth only that azimuth's values count. Proven by the cases ref-58-point, ref-59-point, ref-60, ref-61 and ref-62.

#### Scenario: Between grid azimuths of an incomplete horizon the bounds decide
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 10:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the strip state at "09:45" is "unknown"
- **AND** the strip state at "08:20" is "shade"

#### Scenario: Case ref-58-point proves PSUN-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-point proves PSUN-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-60 proves PSUN-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-60`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-61 proves PSUN-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-61`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-62 proves PSUN-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-62`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: PSUN-5 Known limitation near 0°
As the apparent elevation has no refraction at or below 0° geometric elevation (DOM-21), sun begins 3–5 min too late and ends 3–5 min too early where the terrain horizon lies at or below 0°, e.g. on summits. This is accepted: every feature MUST use the sun model of DOM-21 and DOM-22 unchanged, so that the features agree.

#### Scenario: Under a horizon of −1.0° the periods follow the unrefracted sun below 0°
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -1.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:07, 16:46" within 1 min

#### Scenario: The badge and the headline agree near 0°
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -1.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 08:05"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "night"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "08:10"
- **AND** the user taps "time-dialog-ok"
- **THEN** the state badge shows the state "sun"
- **AND** the strip state at "08:10" is "night"

### Requirement: PSUN-6 Sun periods of the selected day
For the crosshair and the selected date, the app MUST determine every sun period: every maximal interval within the selected day (DOM-17) in which the state (PSUN-2) is sun, evaluated at least every 10 s, each boundary within 10 s of the change; periods shorter than 1 min SHALL be omitted; a day may have several, one or none, in chronological order (REF-21, REF-22). Proven by the cases ref-21, ref-61, ref-62, ref-63, ref-67, ref-68, ref-69, ref-70, ref-71, ref-81 and ref-82.

#### Scenario: One period above a constant 10° horizon
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "09:33, 15:21" within 1 min

#### Scenario: No period when the horizon is higher than the sun all day
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 30.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine none this day"

#### Scenario: One period covering the whole day
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -90.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine all day"

#### Scenario: Two periods in chronological order, one at each end of the day
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 0.0, -165.0 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" contains "Sunshine 00:00–"
- **AND** the text of "sunshine-headline" contains "–00:00"
- **AND** the text of "sunshine-headline" contains ", 17:"
- **AND** the strip state at "12:00" is "night"

#### Scenario: Case ref-21 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-21`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-61 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-61`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-62 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-62`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-63 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-63`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-67 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-67`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-68 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-68`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-69 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-69`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-70 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-70`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-71 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-71`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-81 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-81`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-82 proves PSUN-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-82`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: PSUN-7 Unknown sun periods
When the sunshine state is unknown at any instant of the day at which the sun's upper edge is above 0° (not night, DOM-23), the sun periods of that day MUST be unknown as a whole. Unknown instants with the upper edge at or below 0° SHALL NOT make the day unknown and count as no sun. Without a profile (HOR-8) the periods MUST be unknown; otherwise they are known, even when some horizon data is missing.

#### Scenario: Unknown in daytime makes the whole day unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the state badge shows the state "sun"

#### Scenario: Unknown only at night leaves the periods known
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound -5.0° and the upper bound -1.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:07, 16:46" within 1 min

#### Scenario: Missing data that never matters leaves the periods known
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 30.0° and the upper bound 40.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine none this day"

#### Scenario: Without a profile the periods are unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 503
- **AND** every elevation tile of zoom 13 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"

### Requirement: PSUN-8 Accuracy of the sun periods
Each period boundary MUST be within 5 min of the reference result of PSUN-8 (the same definitions, NOAA's formulas in UTC without ΔT, 3600 azimuths and the reference data's bands). The two results MUST have the same periods, except that a period, or a gap of shade, shorter than 5 min in either MAY be absent from the other. Proven by the cases ref-60, ref-61, ref-62, ref-63, ref-67, ref-68, ref-69, ref-70, ref-71, ref-81 and ref-82.

#### Scenario: Lauterbrunnen has one short period on 21 December
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the sun periods in "sunshine-headline" match "11:46–13:13" within 5 min, ignoring periods and gaps shorter than 5 min

#### Scenario: Viganella has no sun on 21 December
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-VIG" are served
- **AND** the device's time zone is "Europe/Rome"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.0519, 8.1939 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine none this day"

#### Scenario: Case ref-60 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-60`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-61 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-61`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-62 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-62`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-63 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-63`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-67 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-67`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-68 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-68`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-69 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-69`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-70 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-70`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-71 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-71`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-81 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-81`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-82 proves PSUN-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-82`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: PSUN-9 Sunshine headline
The information panel MUST show the crosshair's sun periods on the selected day as its headline: `Sunshine ` followed by all periods in chronological order, each `<start>–<end>`, separated by a comma and a space; `all day` when one period covers the whole day (also on a day whose offset changes); `none this day` without a period; `…` while the horizon is computed; `unknown` when the periods are unknown (PSUN-7).

#### Scenario: The app shows Interlaken's two sun periods of REF-60 on the pinned tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" contains "Sunshine "
- **AND** the sun periods in "sunshine-headline" match "10:09–14:51, 15:11–15:52" within 5 min, ignoring periods and gaps shorter than 5 min

#### Scenario: All day on a day whose offset changes
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -90.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine all day"

#### Scenario: None this day
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 30.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine none this day"

#### Scenario: The ellipsis while the horizon is computed
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine …"

#### Scenario: Unknown periods
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"

### Requirement: PSUN-9 Sunshine headline: times and offsets
Each time of the headline MUST be `HH:mm` (DOM-32), rounded to the nearest minute (DOM-33), followed by a space and its UTC offset (DOM-18) only when that offset differs from the selected time's offset. A period ending at the end of the day SHALL end at `00:00`.

#### Scenario: A period across the spring-forward change shows the start's offset
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 78.4° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 12:00"
- **AND** the stored last view is 0.0, 169.8 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "selected-time" is "12:00 UTC+2"
- **AND** the times in "sunshine-headline" are "01:00, 03:30" within 1 min
- **AND** the text of "sunshine-headline" contains " UTC+1–03:"
- **AND** the text of "sunshine-headline" does not contain "UTC+2"

#### Scenario: A period running to the end of the day ends at 00:00
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 0.0, -165.0 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" contains "–00:00"
- **AND** the text of "sunshine-headline" does not contain "24:00"
- **AND** the text of "sunshine-headline" does not contain "UTC"

#### Scenario: Times are rounded to the nearest minute
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "09:33, 15:21" within 1 min
- **AND** the text of "sunshine-headline" does not contain "UTC"

### Requirement: PSUN-10 Headline updates
The headline MUST update when the crosshair rests at a new location, when the selected date changes, and when the network returns after an unknown or incomplete result (HOR-10). As soon as the crosshair moves it MUST show `Sunshine …` until the new location's horizon is computed, never the previous location's periods. A change of the date or time alone MUST NOT show `Sunshine …`.

#### Scenario: Moving the crosshair shows Sunshine … until the new horizon is computed
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **AND** the text of "sunshine-headline" is not "Sunshine …"
- **AND** the server "tiles.mapterhorn.com" answers every request after 60 s
- **WHEN** the user drags the map by 150 pt right and 0 pt down and keeps the finger down
- **THEN** the text of "sunshine-headline" is "Sunshine …"
- **WHEN** the user lifts the finger
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine …"
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 61 s
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is not "Sunshine …"

#### Scenario: A change of the date updates the headline without Sunshine …
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "sunshine-headline" is not "Sunshine …"
- **WHEN** the app settles
- **THEN** the times in "sunshine-headline" are "06:46, 20:15" within 1 min

#### Scenario: A change of the time alone keeps the headline
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user drags "time-tape" by -70 pt right
- **THEN** the text of "sunshine-headline" is not "Sunshine …"
- **AND** the times in "sunshine-headline" are "09:33, 15:21" within 1 min

#### Scenario: The network returning after an unknown result updates the headline
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "sunshine-headline" is "Sunshine unknown"
- **WHEN** the device is online
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

### Requirement: PSUN-11 Headline layout
The headline MUST be placed, sized and wrapped as UI-18 specifies: 10 pt right of the state badge, wrapping under its own first line, breaking only at the space after a comma, or after `Sunshine` when the first period does not fit next to it, never cut off.

#### Scenario: Two periods wrap after the comma in a 360 pt window
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "sunshine-headline" spans x 105.5 to 344 pt within 0.5 pt
- **AND** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-state" spans x 16 to 95.5 pt within 0.5 pt

#### Scenario: Sunshine all day fits on one line in a 360 pt window
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -90.0° at every azimuth
- **AND** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is shown on 1 lines

#### Scenario: At a large text size the headline wraps and is not cut off
- **PLATFORMS** @android @ios @web
- **GIVEN** the text size is 200 %
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "09:33, 15:21" within 1 min
- **AND** "sunshine-headline" does not overlap "time-tape"
- **AND** "sunshine-headline" does not overlap "sun-state"
