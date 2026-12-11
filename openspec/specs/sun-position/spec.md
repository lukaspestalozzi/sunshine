# sun-position Specification

## Purpose

The sun position of spec section 3.3 (SUN-1 to SUN-10): the sun's position at the selected location and instant, the sun events and the day length of the selected day, the information panel with its state badge, the details and their texts, the sun direction line, and how they follow the map and the selected time.

## Requirements

### Requirement: SUN-1 Sun position
For the selected location and the selected instant, the app MUST compute the sun position of DOM-20, offline, for any location, at once. Its reference is the NOAA solar position algorithm (NOAA Global Monitoring Laboratory, Solar Calculator, gml.noaa.gov/grad/solcalc), within the tolerances of DOM-20 (REF-1 to REF-5).

#### Scenario: The sun position at Interlaken at noon is computed offline
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 173° S` with each number ±1
- AND `#details-elevation` shows `Elevation 19.7°` with each number ±0.1
- AND the sun line points to the azimuth 173.5°

#### Scenario: The sun position on a summer afternoon follows the selected instant
@android @ios @web
- GIVEN the current time is 2025-06-21 15:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 225° SW` with each number ±1
- AND `#details-elevation` shows `Elevation 60.6°` with each number ±0.1
- AND the sun line points to the azimuth 225.4°

#### Scenario: Sun position at Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun position at Interlaken on a summer afternoon in summer time
@android @ios @web
- GIVEN the case `ref-2`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Apparent and geometric elevation of the sun just above the horizon
@android @ios @web
- GIVEN the case `ref-3`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun position at Interlaken in the middle of the night
@android @ios @web
- GIVEN the case `ref-5`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SUN-4 Sun events of the selected day
For the selected location and date, the app MUST determine the first occurrence within the selected day (DOM-17) of civil dawn, the sun's centre rising through −6° geometric elevation; sunrise, the centre rising through −0.833°; sunset, the centre setting through −0.833°; and civil dusk, the centre setting through −6°. Events are astronomical (DOM-23): sea-level observer, no terrain. Tolerance: ±2 minutes (REF-8 to REF-14; at high latitudes REF-17 to REF-20).

#### Scenario: The details show the four events at Interlaken on 21 December
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-civil-dawn` shows `Civil dawn 07:35` with each time ±2 min
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 17:19` with each time ±2 min

#### Scenario: The details show the four events at Interlaken on 21 June
@android @ios @web
- GIVEN the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-civil-dawn` shows `Civil dawn 04:55` with each time ±2 min
- AND `#details-sunrise` shows `Sunrise 05:34` with each time ±2 min
- AND `#details-sunset` shows `Sunset 21:25` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 22:06` with each time ±2 min

#### Scenario: The events in Tokyo with the device in Asia/Tokyo
@android @ios @web
- GIVEN the device's time zone is `Asia/Tokyo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 35.6762° N, 139.6503° E at map zoom 12
- THEN `#details-sunrise` shows `Sunrise 04:26` with each time ±2 min
- AND `#details-sunset` shows `Sunset 19:00` with each time ±2 min

#### Scenario: Civil dawn, sunrise, sunset and civil dusk at Interlaken on 21 June
@android @ios @web
- GIVEN the case `ref-8`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Civil dawn, sunrise, sunset and civil dusk at Interlaken on 21 December
@android @ios @web
- GIVEN the case `ref-9`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset at Interlaken at the March equinox
@android @ios @web
- GIVEN the case `ref-10`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset at Interlaken at the September equinox
@android @ios @web
- GIVEN the case `ref-11`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset on the day the clocks go forward
@android @ios @web
- GIVEN the case `ref-12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset on the day the clocks go back
@android @ios @web
- GIVEN the case `ref-13`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset in Tokyo, in the device zone Asia/Tokyo
@android @ios @web
- GIVEN the case `ref-14`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SUN-4 Sun events of the selected day – absent events
An event that does not occur within the selected day MUST be reported as absent; it MUST NOT be replaced by an event of another day or by an estimate. When neither sunrise nor sunset occurs, the day MUST be classed as "above the horizon all day" or "below the horizon all day".

#### Scenario: At Longyearbyen on 21 June no event occurs and the sun is above the horizon all day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` shows `Sun above the horizon all day`

#### Scenario: At Longyearbyen on 21 December no event occurs and the sun is below the horizon all day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` shows `Sun below the horizon all day`

#### Scenario: At Tromsø on 16 May a sunrise occurs but no sunset, civil dawn or civil dusk
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-05-16 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Tromsø at map zoom 12
- THEN `#details-sunrise` shows `Sunrise <t>` where:
  | placeholder | value    |
  | t           | any time |
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` is not shown

#### Scenario: Midnight sun at Longyearbyen: no events, above the horizon all day
@android @ios @web
- GIVEN the case `ref-17`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Polar night at Longyearbyen: no events, below the horizon all day
@android @ios @web
- GIVEN the case `ref-18`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Tromsø on 16 May: a sunrise but no sunset
@android @ios @web
- GIVEN the case `ref-19`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Tromsø on 17 May: a sunset before the sunrise of the same day
@android @ios @web
- GIVEN the case `ref-20`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SUN-5 Day length
The day length MUST be the total time within the selected day during which the sun is above the horizon (DOM-23; REF-6, REF-7), counting every interval, also on a day with two sunrises or two sunsets (above about 65° N or S), for which the details show the first occurrence of each event (SUN-4). Above the horizon all day it MUST equal the day's actual length (DOM-17); below all day it MUST be 0. Tolerance: ±2 minutes (REF-15 to REF-18).

#### Scenario: Tromsø on 27 July counts both intervals and shows the first sunset
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-07-27 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Tromsø at map zoom 12
- THEN `#details-day-length` shows `Day length 22 h <m> min` where:
  | placeholder | value | tolerance |
  | m           | 33    | ±2        |
- AND `#details-sunrise` shows `Sunrise 01:33` with each time ±2 min
- AND `#details-sunset` shows `Sunset 00:10` with each time ±2 min
- AND `#details-whole-day` is not shown

#### Scenario: The day length at Interlaken on 21 December
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-day-length` shows `Day length 8 h <m> min` where:
  | placeholder | value | tolerance |
  | m           | 33    | ±2        |

#### Scenario: Above the horizon all day the day length is the whole day, below all day it is 0
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#details-day-length` shows `Day length 24 h 0 min`
- WHEN the user selects the date 2025-12-21
- THEN `#details-day-length` shows `Day length 0 h 0 min`

#### Scenario: Sun above the horizon although its shown elevation is negative
@android @ios @web
- GIVEN the case `ref-6`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun below the horizon six minutes earlier
@android @ios @web
- GIVEN the case `ref-7`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day length at Interlaken on 21 June
@android @ios @web
- GIVEN the case `ref-15`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day length at Interlaken on 21 December
@android @ios @web
- GIVEN the case `ref-16`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day length of the midnight sun at Longyearbyen
@android @ios @web
- GIVEN the case `ref-17`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day length of the polar night at Longyearbyen
@android @ios @web
- GIVEN the case `ref-18`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SUN-6 Information panel
The map screen MUST always show the information panel for the selected location and time, with the parts of UI-18, placed as UI-14 and UI-17 specify.

#### Scenario: The panel is shown with its parts, also after a page visit and offline
@android @ios @web
- GIVEN the app is launched
- THEN `#sun-panel` is shown
- AND `#date-button` is shown
- AND `#selected-time` is shown
- AND `#now-button` is shown
- AND `#sun-state` is shown
- AND `#sunshine-headline` is shown
- AND `#time-tape` is shown
- AND `#details-toggle` is shown
- AND `#tape-progress` is shown
- WHEN the user taps `#settings-button`
- AND the user goes back
- AND the device goes offline
- THEN `#sun-panel` is shown
- AND `#sun-state` is shown

#### Scenario: The panel is shown in the wide layout
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the app is launched
- THEN the wide layout is shown
- AND `#sun-panel` is shown
- AND `#time-tape` is shown

### Requirement: SUN-6 Information panel – state badge
The state badge (UI-51) MUST show the crosshair's sunshine state at the selected time (PSUN-2) with exactly one of these texts: sun, `Sun`; shade at night (DOM-23: the sun's upper edge at or below 0°), `Night`; shade with the upper edge above 0°, `Shade`; unknown or not computed yet with the upper edge below −3.5°, `Night`; unknown with the upper edge at or above −3.5°, `Unknown`; not computed yet with the upper edge at or above −3.5°, `…`.

#### Scenario: The badge shows Sun, Shade and Night by the crosshair's state
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- WHEN the user selects the time 09:25
- THEN `#sun-state` shows `Shade`
- WHEN the user selects the time 08:05
- THEN `#sun-state` shows `Night`
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`

#### Scenario: The badge shows Sun when the upper edge is above a horizon below 0° at night
@android @ios @web
- GIVEN the horizon at Interlaken is complete at -5.0° in every direction
- AND the current time is 2025-12-21 08:05
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the strip step at 08:05 is night

#### Scenario: Unknown with the upper edge at or above −3.5° shows Unknown
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -5.0° | 30°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- WHEN the user selects the time 08:05
- THEN `#sun-state` shows `Unknown`

#### Scenario: Unknown ground shows Night below −3.5° and Unknown above it
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- WHEN the user selects the time 12:00
- THEN `#sun-state` shows `Unknown`

#### Scenario: Not computed yet shows … at or above −3.5° and Night below it
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- WHEN the user selects the time 08:05
- THEN `#sun-state` shows `…`
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the user selects the time 12:00
- THEN `#sun-state` shows `Sun`

#### Scenario: The badge shows … while the map moves
@android @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- WHEN the user starts dragging the map at the crosshair
- THEN `#sun-state` shows `…`
- WHEN the user lifts the finger
- THEN `#sun-state` shows `Sun`

#### Scenario: On real terrain at Interlaken the badge shows Sun at 12:00 and Shade at 15:00
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- WHEN the user selects the time 15:00
- THEN `#sun-state` shows `Shade`

### Requirement: SUN-7 Details
The details toggle (UI-18) MUST expand and collapse the details below the footer row, the panel's height changing as UI-52 specifies. Its accessible name MUST be `Show details` while collapsed and `Hide details` while expanded.

#### Scenario: The details toggle expands and collapses the details
@android @ios @web
- GIVEN the app is launched
- THEN `#details` is not shown
- AND the accessible name of `#details-toggle` is `Show details`
- WHEN the user taps `#details-toggle`
- THEN `#details` is shown
- AND `#details` lies below `#details-toggle`
- AND the accessible name of `#details-toggle` is `Hide details`
- WHEN the user taps `#details-toggle`
- THEN `#details` is not shown
- AND the accessible name of `#details-toggle` is `Show details`

### Requirement: SUN-7 Details – kept state and content
The details MUST be collapsed at the first launch after installing and MUST keep the state the user last chose across rotation, restarts and updates (SET-17). Expanded, they show the cells of UI-18 with the texts of ELEV-7 and SUN-8.

#### Scenario: The details keep the state last chosen across a rotation and restarts
@android @ios @web
- GIVEN the app is launched
- THEN `#details` is not shown
- WHEN the user taps `#details-toggle`
- AND the device is rotated to landscape
- THEN `#details` is shown
- WHEN the app is closed
- AND the app is launched
- THEN `#details` is shown
- WHEN the user taps `#details-toggle`
- AND the app is closed
- AND the app is launched
- THEN `#details` is not shown

#### Scenario: Expanded details show their cells
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#details-day-length` is shown
- AND `#details-azimuth` is shown
- AND `#details-elevation` is shown
- AND `#details-sunrise` is shown
- AND `#details-sunset` is shown
- AND `#details-civil-dawn` is shown
- AND `#details-civil-dusk` is shown
- AND `#details-time-zone` shows `Time zone Europe/Zurich`
- AND `#details-whole-day` is not shown

### Requirement: SUN-8 Detail texts
The azimuth in the details MUST be rounded to whole degrees, half up (360 is shown as 0), then `°`, a space and the 8-point compass direction of the rounded value: 338–359 and 0–22 `N`; 23–67 `NE`; 68–112 `E`; 113–157 `SE`; 158–202 `S`; 203–247 `SW`; 248–292 `W`; 293–337 `NW`.

#### Scenario: The azimuth is written in whole degrees with its compass direction
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 126° SE`
- WHEN the user selects the time 02:00
- THEN `#details-azimuth` shows `Azimuth 47° NE`
- WHEN the user selects the time 12:00
- THEN `#details-azimuth` shows `Azimuth 173° S` with each number ±1
- WHEN the user selects the date 2025-06-21
- AND the user selects the time 15:00
- THEN `#details-azimuth` shows `Azimuth 225° SW` with each number ±1

#### Scenario: Azimuths at the borders of the compass directions
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 22.4° and the geometric elevation 10°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 22° N`
- WHEN the sun at the crosshair is at the azimuth 22.5° and the geometric elevation 10°
- AND the user selects the time 13:00
- THEN `#details-azimuth` shows `Azimuth 23° NE`
- WHEN the sun at the crosshair is at the azimuth 359.6° and the geometric elevation 10°
- AND the user selects the time 14:00
- THEN `#details-azimuth` shows `Azimuth 0° N`

### Requirement: SUN-8 Detail texts – elevation
The elevation in the details MUST be the apparent elevation (DOM-21) with one decimal, rounded half away from zero, then `°`.

#### Scenario: The elevation is the apparent elevation with one decimal
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-elevation` shows `Elevation 0.9°` with each number ±0.1
- WHEN the user selects the time 08:11
- THEN `#details-elevation` shows `Elevation -0.7°` with each number ±0.1
- WHEN the user selects the time 02:00
- THEN `#details-elevation` shows `Elevation -60.1°` with each number ±0.1

#### Scenario: An elevation that rounds to zero is shown without a sign
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 180° and the geometric elevation -0.04°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-elevation` shows `Elevation 0.0°`

### Requirement: SUN-8 Detail texts – events
Civil dawn, sunrise, sunset and civil dusk MUST be written `HH:mm`, rounded to the nearest minute. When the rounded event's UTC offset differs from the selected time's offset, a space and the offset MUST follow (DOM-18). An absent event MUST be shown as `none this day`.

#### Scenario: Events after the clocks go forward carry their offset while the selected time is before the change
@android @ios @web
- GIVEN the current time is 2025-03-30 01:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `01:00 UTC+1`
- AND `#details-sunrise` shows `Sunrise 07:12 UTC+2` with each time ±2 min
- AND `#details-sunset` shows `Sunset 19:55 UTC+2` with each time ±2 min
- WHEN the user selects the time 12:00
- THEN `#details-sunrise` shows `Sunrise 07:12` with each time ±2 min
- AND `#details-sunset` shows `Sunset 19:55` with each time ±2 min

#### Scenario: Events after the clocks go back carry their offset while the selected time is before the change
@android @ios @web
- GIVEN the current time is 2025-10-26 01:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `01:00 UTC+2`
- AND `#details-sunrise` shows `Sunrise 07:02 UTC+1` with each time ±2 min
- AND `#details-sunset` shows `Sunset 17:22 UTC+1` with each time ±2 min

#### Scenario: An absent event is shown as none this day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-05-16 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Tromsø at map zoom 12
- THEN `#details-sunset` shows `Sunset none this day`

### Requirement: SUN-8 Detail texts – day length, time zone and whole day
The day length MUST be written `<hours> h <minutes> min`, rounded to the nearest minute, hours without a leading zero. The time zone MUST be the IANA identifier of the device's time zone (DOM-15). The whole-day text, only when the sun is on one side of the horizon all day (SUN-4), MUST be `Sun above the horizon all day` or `Sun below the horizon all day`.

#### Scenario: Day length, time zone and whole-day text at Longyearbyen
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#details-day-length` shows `Day length 24 h 0 min`
- AND `#details-time-zone` shows `Time zone Europe/Oslo`
- AND `#details-whole-day` shows `Sun above the horizon all day`
- WHEN the user selects the date 2025-12-21
- THEN `#details-day-length` shows `Day length 0 h 0 min`
- AND `#details-whole-day` shows `Sun below the horizon all day`

#### Scenario: The time zone is the device's, not the selected location's
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-time-zone` shows `Time zone America/New_York`
- AND `#details-whole-day` is not shown

### Requirement: SUN-9 Sun direction line
Once the sun's position for the selected location and time is known, the map MUST show the sun line from the crosshair's centre towards the sun's azimuth (±1°), sized and drawn as UI-16 specifies.

#### Scenario: The sun line points to the sun's azimuth, also at night
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sun-line` is shown
- AND the sun line points to the azimuth 173.5°
- WHEN the user selects the time 08:20
- THEN the sun line points to the azimuth 126.1°
- WHEN the user selects the time 02:00
- THEN `#sun-line` is shown
- AND the sun line points to the azimuth 46.9°

### Requirement: SUN-9 Sun direction line – style
The sun line's style MUST follow the sunshine state at the selected location and time (PSUN-2): solid while it is sun; dashed while it is shade; dotted while it is unknown or not computed yet, e.g. while the map moves and until the horizon of the new crosshair is computed; but dashed, also while the state is unknown or not computed yet, whenever the sun's upper edge is below −3.5° (the overlay night step's threshold, DOM-23).

#### Scenario: Solid in sun and dashed in shade, also in shade at night
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is solid
- WHEN the user selects the time 09:25
- THEN the sun line is dashed
- WHEN the user selects the time 08:05
- THEN the sun line is dashed
- WHEN the user selects the time 02:00
- THEN the sun line is dashed

#### Scenario: Solid when the upper edge is above a horizon below 0° at night
@android @ios @web
- GIVEN the horizon at Interlaken is complete at -5.0° in every direction
- AND the current time is 2025-12-21 08:05
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is solid

#### Scenario: Dotted while unknown with the upper edge at or above −3.5°
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -5.0° | 30°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dotted
- WHEN the user selects the time 08:05
- THEN the sun line is dotted

#### Scenario: Unknown ground: dotted by day and dashed with the upper edge below −3.5°
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dotted
- WHEN the user selects the time 02:00
- THEN the sun line is dashed

#### Scenario: Not computed yet: dotted by day and dashed with the upper edge below −3.5°
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dotted
- WHEN the user selects the time 08:05
- THEN the sun line is dotted
- WHEN the user selects the time 02:00
- THEN the sun line is dashed

#### Scenario: Dotted while the map moves until the new crosshair's horizon is computed
@android @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is solid
- WHEN the user starts dragging the map at the crosshair
- THEN the sun line is dotted
- WHEN the user lifts the finger
- THEN the sun line is solid

### Requirement: SUN-10 Updates and performance
The panel's sun values and the sun line MUST follow the map centre continuously while the map moves, and every change of the selected time, without waiting for the camera to rest (DOM-12), within the budget of PERF-3. When inputs arrive faster than they are computed, intermediate ones MAY be skipped, but the values shown once the inputs stop MUST be those of the last location and time.

#### Scenario: The sun values and the sun line follow the time during a tape drag
@android @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 08:00
- WHEN the user starts dragging the time tape
- AND the user moves the finger 13.3333 pt left
- THEN `#selected-time` shows `08:20`
- AND `#details-elevation` shows `Elevation 0.9°` with each number ±0.1
- AND `#details-azimuth` shows `Azimuth 126° SE`
- AND the sun line points to the azimuth 126.1°
- WHEN the user lifts the finger
- THEN `#details-elevation` shows `Elevation 0.9°` with each number ±0.1
- AND the sun line points to the azimuth 126.1°

#### Scenario: The sun values follow a change of the selected time
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 08:20
- THEN `#details-elevation` shows `Elevation 0.9°` with each number ±0.1
- AND `#details-azimuth` shows `Azimuth 126° SE`
- AND the sun line points to the azimuth 126.1°

#### Scenario: The sun events follow the map centre to another place
@android @ios @web
- GIVEN the device's time zone is `Asia/Tokyo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 5
- WHEN the user pans the map to 35.6762° N, 139.6503° E
- THEN `#details-sunrise` shows `Sunrise 04:26` with each time ±2 min
- AND `#details-sunset` shows `Sunset 19:00` with each time ±2 min

#### Scenario: The sun position, events and day length are recomputed within 5 ms
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `sun`
- THEN the measurement `sun` is at most 5 ms
