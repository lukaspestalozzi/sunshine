# sun-and-sunshine Specification

## Purpose

The position of the sun, its apparent elevation, the sun events and the day length, night, the sunshine state of a position and the sun periods of a day: the rules SKY-1 to SKY-4 and LIGHT-1 to LIGHT-3 of sections 2.3 and 2.4 of spec/SPEC.md.

## Requirements

### Requirement: SKY-1 Sun position
The sun's azimuth (0° north, clockwise) and geometric elevation h MUST be those of its centre for an observer at sea level.
They MUST be within ±0.2° and ±0.1° of NOAA's solar position algorithm, computed on the device without network.

#### Scenario: The sun position is computed without network
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line points to the azimuth 173.5° (±0.2°)
- AND `#details-elevation` shows `Elevation 19.7°` with each number ±0.1

#### Scenario: The sun position does not depend on the altitude of the crosshair
@android @ios @web
- GIVEN the terrain is a plain at 4000 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 4000 m`
- AND the sun line points to the azimuth 173.5° (±0.2°)
- AND `#details-elevation` shows `Elevation 19.7°` with each number ±0.1

#### Scenario: The sun position at Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sun position at Interlaken on a summer afternoon in summer time
@android @ios @web
- GIVEN the case `ref-2`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sun position at Interlaken just above the horizon
@android @ios @web
- GIVEN the case `ref-3`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The elevation of the sun at Interlaken just below 0°
@android @ios @web
- GIVEN the case `ref-4`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sun position at Interlaken in the middle of the night
@android @ios @web
- GIVEN the case `ref-5`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SKY-2 Apparent elevation
For h > 0, the apparent elevation MUST be h plus Sæmundsson's refraction, 1.02 / tan(h + 10.3 / (h + 5.11)) arcminutes; for h ≤ 0 it MUST be h.
Every comparison with terrain MUST use the apparent elevation of the sun's upper edge, which is the apparent elevation of its centre plus 0.266°.
This simple model starts sunshine 3 to 5 minutes late, and ends it as early, where the terrain horizon is at or below 0°; this is an accepted limitation, the same in every feature.

#### Scenario: Above 0° the refraction is added to the geometric elevation
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 126.1° and the geometric elevation 0.53°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-elevation` shows `Elevation 0.9°`

#### Scenario: At or below 0° the apparent elevation is the geometric elevation
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 125° and the geometric elevation -0.7°
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-elevation` shows `Elevation -0.7°`

#### Scenario: The upper edge 0.266° above the centre clears a horizon that hides the centre
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0.1° in every direction
- AND the sun at the crosshair is at the azimuth 125° and the geometric elevation -0.1°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun

#### Scenario: The upper edge 0.066° above 0° is hidden by a horizon at 0.1°
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0.1° in every direction
- AND the sun at the crosshair is at the azimuth 125° and the geometric elevation -0.2°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is shade

#### Scenario: The apparent elevation at Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The apparent elevation of a high summer sun at Interlaken
@android @ios @web
- GIVEN the case `ref-2`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Refraction lifts the sun just above the horizon from 0.53° to 0.9°
@android @ios @web
- GIVEN the case `ref-3`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: No refraction below 0°: the apparent elevation equals the geometric one
@android @ios @web
- GIVEN the case `ref-4`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The apparent elevation equals the geometric one in the middle of the night
@android @ios @web
- GIVEN the case `ref-5`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge, not the centre, clears a constant 10° horizon
@android @ios @web
- GIVEN the case `ref-21`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge is behind a peak at Interlaken at 15:00 on 21 December
@android @ios @web
- GIVEN the case `ref-58-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge is above the horizon at Interlaken at 12:00 on 21 December
@android @ios @web
- GIVEN the case `ref-59-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge with refraction gives Interlaken's two sun periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge with refraction gives Lauterbrunnen's short sun period on 21 December
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge with refraction gives Interlaken's long sun period on 21 June
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SKY-3 Sun events and day length
The sun MUST be above the horizon while its geometric centre is at or above −0.833°.
Civil dawn MUST be where the centre rises through −6°, civil dusk where it sets through −6°.
The day's events MUST be the first civil dawn, sunrise, sunset and civil dusk within the selected day (CLOCK-3), for sea level without terrain, within ±2 min.
An event that does not occur that day MUST be absent.

#### Scenario: The events are those of sea level also where terrain hides the sun all day
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`
- AND `#details-civil-dawn` shows `Civil dawn 07:35` with each time ±2 min
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 17:19` with each time ±2 min

#### Scenario: Events that do not occur are absent in the midnight sun and in the polar night
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 10
- THEN `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` shows `Sun above the horizon all day`
- WHEN the user selects the date 2025-12-21
- THEN `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-whole-day` shows `Sun below the horizon all day`

#### Scenario: The sun is above the horizon although its shown elevation is negative
@android @ios @web
- GIVEN the case `ref-6`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sun is below the horizon six minutes earlier
@android @ios @web
- GIVEN the case `ref-7`
- WHEN the case runs
- THEN the result of the case is as expected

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

### Requirement: SKY-3 Sun events and day length – day length
Day length MUST be the total time above the horizon within the day, within ±2 min.

#### Scenario: The details show the day length of Interlaken on 21 December
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-day-length` shows `Day length <h> h <m> min` where:
  | placeholder | value | tolerance |
  | h           | 8     |           |
  | m           | 33    | ±2        |

#### Scenario: The day length at Interlaken on 21 June
@android @ios @web
- GIVEN the case `ref-15`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day length at Interlaken on 21 December
@android @ios @web
- GIVEN the case `ref-16`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SKY-4 Night
It MUST be night while the sun's upper edge is at or below 0° (apparent).
At night every point MUST be in shade (LIGHT-1), and terrain MUST NOT be read.

#### Scenario: It is night with the upper edge just below 0°
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 125° and the geometric elevation -0.3°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is night

#### Scenario: It is not night with the upper edge just above 0°
@android @ios @web
- GIVEN the horizon at Interlaken is complete at -1° in every direction
- AND the sun at the crosshair is at the azimuth 125° and the geometric elevation -0.2°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun

#### Scenario: A night overlay is shade everywhere although no elevation tile is available
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND the state badge is night
- AND the strip step at 02:00 is night

#### Scenario: The night steps of the day are known although no elevation tile is available
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is unknown
- AND the strip step at 12:00 is unknown
- AND the strip steps from 00:00 to 07:30 are night
- AND the strip steps from 17:20 to 23:55 are night
- WHEN the user selects the time 02:00
- THEN the state badge is night

#### Scenario: Every cell of a flat plain is in shade with the upper edge at -10.0°
@android @ios @web
- GIVEN the case `ref-55-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A night overlay at map zoom 12 is shade and reads no elevation tile
@android @ios @web
- GIVEN the case `ref-64-z12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A night overlay at map zoom 17 is shade and reads no elevation tile
@android @ios @web
- GIVEN the case `ref-64-z17`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Night wins where the horizon is incomplete
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: LIGHT-1 Sunshine state
At an instant, a position MUST be in sun when the sun's upper edge is above 0° and above the horizon in the sun's direction (above the upper bound, where the horizon is incomplete); in shade when the upper edge is at or below 0°, where it is night (SKY-4), or at or below the horizon (at or below the lower bound); and unknown when the upper edge is above 0° and either lies between the bounds or there is no horizon.

#### Scenario: On a plain the crosshair is in sun at noon
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun

#### Scenario: Below a horizon at 30° the crosshair is in shade at noon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is shade

#### Scenario: The state follows the upper edge against the bounds of an incomplete horizon
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 5°    | 15°   |
- AND the sun at the crosshair is at the azimuth 90° and the geometric elevation 30°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun
- WHEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 10°
- AND the user selects the time 12:05
- THEN the state badge is unknown
- WHEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 1°
- AND the user selects the time 12:10
- THEN the state badge is shade

#### Scenario: At night the state is shade although the upper edge lies between the bounds
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -10°  | 15°   |
- AND the sun at the crosshair is at the azimuth 310° and the geometric elevation -5°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is night

#### Scenario: Without a horizon the state is unknown while the upper edge is above 0°
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is unknown

#### Scenario: The steps of the day follow the upper edge against a constant 10° horizon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip steps from 00:00 to 07:30 are night
- AND the strip step at 09:30 is shade
- AND the strip steps from 09:35 to 15:20 are sun
- AND the strip step at 15:25 is shade
- AND the strip steps from 17:20 to 23:55 are night

#### Scenario: The state changes where the upper edge crosses a constant 10° horizon
@android @ios @web
- GIVEN the case `ref-21`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell above the upper bound of an incomplete horizon is in sun
@android @ios @web
- GIVEN the case `ref-50-cell-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell between the bounds of an incomplete horizon is unknown
@android @ios @web
- GIVEN the case `ref-50-cell-unknown`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A point above the upper bound is in sun, and one between the bounds is unknown
@android @ios @web
- GIVEN the case `ref-50-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A point above the upper bound 6.51° is in sun
@android @ios @web
- GIVEN the case `ref-51-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Cells in the shadow of an east-west ridge are in shade, and cells beyond it are in sun
@android @ios @web
- GIVEN the case `ref-53`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell with the upper edge 0.10° below a far peak is in shade
@android @ios @web
- GIVEN the case `ref-54-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell with the upper edge 0.10° above a far peak is in sun
@android @ios @web
- GIVEN the case `ref-54-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell is in shade with the upper edge below 0°
@android @ios @web
- GIVEN the case `ref-55-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell of a flat plain is in sun with the upper edge at 30.0°
@android @ios @web
- GIVEN the case `ref-55-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The centre cell at Interlaken at 15:00 on 21 December is in shade
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken at 15:00 on 21 December is in shade behind a peak
@android @ios @web
- GIVEN the case `ref-58-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The centre cell at Interlaken at 12:00 on 21 December is in sun
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken at 12:00 on 21 December is in sun
@android @ios @web
- GIVEN the case `ref-59-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell of a night overlay at map zoom 12 is in shade
@android @ios @web
- GIVEN the case `ref-64-z12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell of a night overlay at map zoom 17 is in shade
@android @ios @web
- GIVEN the case `ref-64-z17`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: With the upper edge at or below 0° the state is shade, not unknown
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: LIGHT-2 Sun periods
The sun periods of a day MUST be its maximal intervals of sun, in order.
Each boundary MUST be within 10 s of the state change of the app's own horizon.
Every period and every gap of 1 min or more MUST be found; shorter ones MAY be missing.
The periods MUST be unknown if there is no horizon, or if the state is unknown at any instant of the day at which the upper edge is above 0°.

#### Scenario: The headline shows the one sun period above a constant 10° horizon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 09:33–15:21` with each time ±1 min

#### Scenario: A gap in the sunshine splits the day into two periods, in order
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 10°   |       |
  | 165°–185°  | 60°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <s1>–<e1>, <s2>–<e2>` where:
  | placeholder | value    | tolerance |
  | s1          | 09:33    | ±1 min    |
  | e1          | any time |           |
  | s2          | any time |           |
  | e2          | 15:21    | ±1 min    |
- AND the strip step at 12:00 is shade

#### Scenario: The periods are unknown if there is no horizon
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: The periods are unknown if the state is unknown at one instant of the day
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 10°   |       |
  | 165°–185°  | 10°   | 60°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 10:00 is sun
- AND the strip step at 12:00 is unknown
- AND `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: A horizon that is incomplete only where the sun stands at night leaves the periods known
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths     | angle | upper |
  | 0°–359.75°   | 10°   |       |
  | 0°–30°       | 10°   | 60°   |
  | 330°–359.75° | 10°   | 60°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 09:33–15:21` with each time ±1 min

#### Scenario: A gap of more than 1 min behind a narrow peak splits the sun period
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths     | angle | upper |
  | 0°–359.75°   | 10°   |       |
  | 174°–174.25° | 60°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <s1>–<e1>, <s2>–<e2>` where:
  | placeholder | value    | tolerance |
  | s1          | 09:33    | ±1 min    |
  | e1          | any time |           |
  | s2          | any time |           |
  | e2          | 15:21    | ±1 min    |

#### Scenario: A sun period of more than 1 min through a narrow notch is found
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths    | angle | upper |
  | 0°–359.75°  | 60°   |       |
  | 174°–174.5° | 10°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <s>–<e>` where:
  | placeholder | value    |
  | s           | any time |
  | e           | any time |

#### Scenario: One sun period above a constant 10° horizon, with its boundaries within 20 s
@android @ios @web
- GIVEN the case `ref-21`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Lauterbrunnen has one known sun period on 21 December
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken has one known sun period on 21 June
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The periods at Viganella on 21 December are known, and there is none
@android @ios @web
- GIVEN the case `ref-63`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The periods at Viganella church inside its sunless season are known, and there is none
@android @ios @web
- GIVEN the case `ref-67`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The periods at Bristen on 21 December are known, and there is none
@android @ios @web
- GIVEN the case `ref-68`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The periods at Vicosoprano on 21 December are known, and there is none
@android @ios @web
- GIVEN the case `ref-69`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The periods at Rattenberg on 21 December are known, and there is none
@android @ios @web
- GIVEN the case `ref-70`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The periods at Rjukan on 21 December are known, and there is none
@android @ios @web
- GIVEN the case `ref-71`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella has at least one sun period on 15 October
@android @ios @web
- GIVEN the case `ref-81`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella has at least one sun period on 23 February
@android @ios @web
- GIVEN the case `ref-82`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: LIGHT-3 Accuracy on real terrain
Against a reference computed from finer data, every period boundary MUST be within 5 min.
A period or a gap shorter than 5 min may be missing on either side.
Documented sunless seasons of Alpine villages MUST be reproduced.

#### Scenario: The headline shows the two sun periods of Interlaken on 21 December
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min

#### Scenario: The headline shows no sunshine at Viganella church on 21 December
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-VIG`
- AND the app is launched showing Viganella church at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`

#### Scenario: Interlaken has two sun periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Lauterbrunnen has one short sun period on 21 December
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken has one long sun period on 21 June
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella has no sun period on 21 December
@android @ios @web
- GIVEN the case `ref-63`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sunless season of Viganella church is reproduced on 21 December
@android @ios @web
- GIVEN the case `ref-67`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sunless season of Bristen is reproduced on 21 December
@android @ios @web
- GIVEN the case `ref-68`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sunless season of Vicosoprano is reproduced on 21 December
@android @ios @web
- GIVEN the case `ref-69`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sunless season of Rattenberg is reproduced on 21 December
@android @ios @web
- GIVEN the case `ref-70`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sunless season of Rjukan is reproduced on 21 December
@android @ios @web
- GIVEN the case `ref-71`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella has sun on 15 October, before its sunless season
@android @ios @web
- GIVEN the case `ref-81`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella has sun on 23 February, after its sunless season
@android @ios @web
- GIVEN the case `ref-82`
- WHEN the case runs
- THEN the result of the case is as expected
