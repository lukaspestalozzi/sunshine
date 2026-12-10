# sunshine-at-a-point Specification

## Purpose

Sunshine at a point of spec section 3.6 (PSUN-2, PSUN-5 to PSUN-10): the sunshine state of the crosshair at an instant, the accepted limitation near 0°, the sun periods of the selected day with their accuracy against the reference result and the days whose periods are unknown, and the sunshine headline with its texts and updates.

## Requirements

### Requirement: PSUN-2 Sunshine state at an instant
For the crosshair and an instant, the sunshine state MUST be sun, shade or unknown as DOM-26 defines, by the sun's upper edge (DOM-22) against the horizon at the sun's azimuth, taken between grid azimuths as DOM-25 says.

#### Scenario: Above a constant 10° horizon it is sun while the upper edge is above 10°
@android @ios @web
- GIVEN the case `ref-21`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun above the upper bound and unknown between the bounds of an incomplete horizon
@android @ios @web
- GIVEN the case `ref-50-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge at 8° above the upper bound 6.51° is sun
@android @ios @web
- GIVEN the case `ref-51-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken is in shade behind a peak at 15:00 on 21 December
@android @ios @web
- GIVEN the case `ref-58-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken is in sun at 12:00 on 21 December
@android @ios @web
- GIVEN the case `ref-59-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The low sun over unavailable tiles is unknown, not shade
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: On the pinned terrain Interlaken has sun at noon and shade at 15:00
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the strip step at 12:00 is sun
- AND the strip step at 15:00 is shade
- WHEN the user selects the time 15:00
- THEN `#sun-state` shows `Shade`

#### Scenario: The bounds of an incomplete horizon give unknown, sun and shade
@android @ios @web
- GIVEN the current time is 2025-12-21 09:33
- AND the horizon at Interlaken is:
  | azimuths   | angle | upper  |
  | 0°–359.75° | 2°    | 12.09° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted
- WHEN the user selects the time 12:00
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid
- WHEN the user selects the time 08:20
- THEN `#sun-state` shows `Shade`
- AND the sun line is dashed

#### Scenario: The sun's upper edge, not its centre, is compared with the horizon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 19.82° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid

### Requirement: PSUN-5 Known limitation near 0°
As the apparent elevation has no refraction at or below 0° geometric elevation (DOM-21), sun begins 3–5 min too late and ends 3–5 min too early where the terrain horizon lies at or below 0°, e.g. on summits. This is accepted: every feature MUST use the sun model of DOM-21 and DOM-22 unchanged, so that the features agree.

#### Scenario: Without refraction below 0° the sun stays behind a horizon of −0.3°
@android @ios @web
- GIVEN the current time is 2025-12-21 08:11
- AND the horizon at Interlaken is complete at -0.3° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the sun line is dashed

### Requirement: PSUN-6 Sun periods of the selected day
For the crosshair and the selected date, the app MUST determine every sun period: every maximal interval within the selected day (DOM-17) in which the sunshine state (PSUN-2) is sun. Each period boundary MUST lie within 10 s of the instant at which the state changes, and every period of 1 min or more MUST be found. A period shorter than 1 min MUST be omitted. A day may have several periods, one, or none; they are listed in chronological order.

#### Scenario: A high block of the horizon at noon splits the day into two periods in order
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 10°   |       |
  | 170°–180°  | 30°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <start>–<until>, <from>–<end>` where:
  | placeholder | value    | tolerance |
  | start       | 09:33    | ±1 min    |
  | until       | any time |           |
  | from        | any time |           |
  | end         | 15:21    | ±1 min    |

#### Scenario: One sun period from 09:32:52 to 15:20:40 above a constant 10° horizon
@android @ios @web
- GIVEN the case `ref-21`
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

#### Scenario: Viganella church has no sun period inside its sunless season
@android @ios @web
- GIVEN the case `ref-67`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Bristen has no sun period inside its sunless season
@android @ios @web
- GIVEN the case `ref-68`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Vicosoprano has no sun period inside its sunless season
@android @ios @web
- GIVEN the case `ref-69`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Rattenberg has no sun period inside its sunless season
@android @ios @web
- GIVEN the case `ref-70`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Rjukan has no sun period inside its sunless season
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

### Requirement: PSUN-7 Unknown sun periods
When the sunshine state is unknown at any instant of the day at which the sun's upper edge is above 0° (not night, DOM-23), the sun periods of that day MUST be unknown as a whole. Unknown instants with the upper edge at or below 0° do not make the day unknown and count as no sun. Without a profile (HOR-8), the periods MUST be unknown. Otherwise the periods are known, even when some horizon data is missing.

#### Scenario: Missing terrain makes the day's sun periods unknown
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: An unknown state only at night leaves the day's periods known
@android @ios @web
- GIVEN the current time is 2025-06-13 21:43
- AND the horizon at Interlaken is:
  | azimuths        | angle | upper |
  | 0°–359.75°      | 0°    |       |
  | 309.75°–310.25° | -90°  | 55.1° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: Without a profile the day's sun periods are unknown
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from | to    | azimuths   | height |
  | no heights | 0 m  | 100 m | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

### Requirement: PSUN-8 Accuracy of the sun periods
Each period boundary MUST be within 5 min of the reference result. The app's result differs from it only in the data resolution, the azimuth grid and, within the tolerance of DOM-20, the sun position. The two results MUST have the same periods, except that a period shorter than 5 min in either result MAY be absent from the other, and a gap of shade shorter than 5 min in either result MAY be absent from the other (one period of one result then matches two of the other).

#### Scenario: Interlaken's two periods on 21 December agree with the reference result
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Lauterbrunnen's period on 21 December agrees with the reference result
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken's period on 21 June agrees with the reference result
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella's sunless 21 December agrees with the reference result
@android @ios @web
- GIVEN the case `ref-63`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella church's sunless season agrees with the reference result
@android @ios @web
- GIVEN the case `ref-67`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Bristen's sunless season agrees with the reference result
@android @ios @web
- GIVEN the case `ref-68`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Vicosoprano's sunless season agrees with the reference result
@android @ios @web
- GIVEN the case `ref-69`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Rattenberg's sunless season agrees with the reference result
@android @ios @web
- GIVEN the case `ref-70`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Rjukan's sunless season agrees with the reference result
@android @ios @web
- GIVEN the case `ref-71`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella's sun on 15 October agrees with the reference result
@android @ios @web
- GIVEN the case `ref-81`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Viganella's sun on 23 February agrees with the reference result
@android @ios @web
- GIVEN the case `ref-82`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: PSUN-8 Accuracy of the sun periods – reference model
The reference result MUST use the same definitions (HOR-1 to HOR-7, PSUN-2, PSUN-5 to PSUN-7, DOM-23, DOM-25) and the sun model of DOM-21 and DOM-22, with the sun position computed exactly by the formulas of the NOAA algorithm that SUN-1 names, in UTC without ΔT, not by any model within the tolerance of DOM-20. Its profile has 3600 azimuths, k × 0.1° for k = 0 to 3599, and is taken between them as DOM-25 says.

#### Scenario: The reference model gives Interlaken two periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The reference model gives Lauterbrunnen one period on 21 December
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The reference model gives Interlaken one period on 21 June
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: PSUN-8 Accuracy of the sun periods – reference data
The reference result MUST be evaluated on reference data: zoom 14 from 5 m up to 3 km, zoom 13 up to 10 km, zoom 12 up to 30 km, zoom 11 up to 80 km and zoom 10 up to 150 km, each band including its start and excluding its end; the last band ends with a point at 150 km. In each band the points lie half a pixel of the band's zoom apart, at the observer's latitude (ELEV-3), starting at the band's start.

#### Scenario: The reference data gives Interlaken two periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The reference data gives Lauterbrunnen one period on 21 December
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The reference data gives Interlaken one period on 21 June
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: PSUN-9 Sunshine headline
The information panel MUST show the sun periods of the crosshair on the selected day as its headline (UI-18): `Sunshine` and a space, followed by all periods in chronological order, each as `<start>–<end>`, separated by `, `; `all day` when one period covers the whole selected day, from its start to its end (also on a day whose UTC offset changes); `none this day` when there is no period; `…` while the horizon is being computed; `unknown` when the periods are unknown (PSUN-7).

#### Scenario: One sun period is written as its start and end
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 09:33–15:21` with each time ±1 min

#### Scenario: The midnight sun at Longyearbyen shines all day
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the current time is 2025-06-21 12:00
- AND the horizon at Longyearbyen is complete at -1.0° in every direction
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine all day`

#### Scenario: Sun all day also on the 25-hour day when the clocks go back
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the horizon at Interlaken is complete at -90° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine all day`

#### Scenario: Viganella church has no sun this day on 21 December
@android @ios @web
- GIVEN the device's time zone is `Europe/Rome`
- AND the terrain is the pinned tile set `T-VIG`
- AND the app is launched showing Viganella church at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`

#### Scenario: Sunshine … is shown while the horizon is computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: Failed elevation tiles make the headline unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

### Requirement: PSUN-9 Sunshine headline – times
Each time of the headline MUST be `HH:mm` (DOM-32), rounded to the nearest minute (DOM-33), followed by a space and its UTC offset (DOM-18) only when that offset differs from the selected time's offset. A period ending at the end of the day MUST end at `00:00`.

#### Scenario: The headline gives each time with its own offset on a clock-change day
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min

#### Scenario: Periods cut by the start and the end of the day run from and to 00:00
@android @ios @web
- GIVEN the device's time zone is `Pacific/Auckland`
- AND the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:00–<until>, <from>–00:00` where:
  | placeholder | value    | tolerance |
  | until       | any time |           |
  | from        | 21:33    | ±1 min    |

### Requirement: PSUN-10 Headline updates
The headline MUST update when the crosshair rests at a new location, when the selected date changes, and when the network returns after an unknown or incomplete result (HOR-10). As soon as the crosshair moves, the headline MUST show `Sunshine …` until the horizon of the new location is computed; the periods of a previous location MUST NOT be shown for the new one. A change of the date or time alone MUST NOT show `Sunshine …` (HOR-10).

#### Scenario: The headline of a new location replaces the periods of the previous one
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
- WHEN every elevation tile of zoom 14 fails with a network error
- AND the user pans the map to Lauterbrunnen
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: Sunshine … is shown after a move until the new horizon is computed
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN every elevation tile is not answered
- AND the user pans the map to Lauterbrunnen
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: Sunshine … is shown as soon as the crosshair moves
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 150 pt down
- THEN `#sunshine-headline` shows `Sunshine …`
- WHEN the user lifts the finger
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: The headline follows a change of the selected date
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-08 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the date 2025-03-09
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min

#### Scenario: A change of the date or time alone does not show Sunshine …
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN every elevation tile is not answered
- AND the user selects the date 2025-06-21
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
- WHEN the user selects the time 15:00
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: The headline updates when the network returns after an unknown result
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
