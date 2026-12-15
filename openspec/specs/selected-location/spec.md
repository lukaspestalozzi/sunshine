# selected-location Specification

## Purpose

The altitude and the terrain horizon of the selected location, which is the crosshair: what the panel shows of the altitude, and when the altitude and the horizon are determined again. Implements section 3.3 of spec/SPEC.md (INFO-1 and INFO-2).

## Requirements

### Requirement: INFO-1 Altitude
The panel MUST show `Altitude <m> m` for the crosshair, in whole metres.
It MUST show `Altitude …` while it is being determined, and `Altitude unknown` when a tile it needs is unavailable.

#### Scenario: The altitude of the crosshair on a plain at 500 m
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: An altitude of 1234.4 m is shown as 1234 m
@android @ios @web
- GIVEN the terrain is a plain at 1234.4 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 1234 m`

#### Scenario: An altitude of 1234.6 m is shown as 1235 m
@android @ios @web
- GIVEN the terrain is a plain at 1234.6 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 1235 m`

#### Scenario: The altitude reads … while its tile is awaited
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: The altitude is unknown when its tile fails
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: The altitude is known while only tiles that it does not need fail
@android @ios @web
- GIVEN every elevation tile of zoom 10 and 11 is answered with HTTP 500
- AND every elevation tile of zoom 13 and 14 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

### Requirement: INFO-1 Altitude – when it is determined
With the tiles in memory, the altitude MUST change in the same frame as the crosshair.
Elevation tiles MUST be fetched only when needed.
The altitude MUST be determined again when the location changes (a zoom alone changes nothing) and when the network returns; an unknown altitude MUST become known within 5 s of the network returning, if its tiles can now be fetched.

#### Scenario: The altitude follows the crosshair from a tile in memory
@android @ios @web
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
- WHEN every elevation tile is not answered
- AND the user drags the map 100 pt down
- THEN `#details-altitude` shows `Altitude 800 m`

#### Scenario: The altitude changes with the crosshair while the finger is still down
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
- AND every elevation tile is not answered
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt down
- THEN `#details-altitude` shows `Altitude 800 m`
- WHEN the user lifts the finger
- THEN `#details-altitude` shows `Altitude 800 m`

#### Scenario: Only the altitude's tile is fetched where nothing else needs terrain
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND at most 4 elevation tile requests have been sent

#### Scenario: A zoom alone neither changes the altitude nor fetches a tile
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- AND every elevation tile is answered with HTTP 500
- WHEN the user performs the accessibility action `Zoom in` on `#map`
- THEN the map zoom is 13 (±0.01)
- AND `#details-altitude` shows `Altitude 500 m`
- AND no elevation tile requests have been sent between 1 s and 2 s

#### Scenario: At a new location the altitude reads … until its tile arrives
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to    | azimuths | height |
  | ground |      |       |          | 500 m  |
  | band   | 5 km | 50 km |          | 800 m  |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 10
- AND every elevation tile is not answered
- WHEN the user pans the map to 46.8863° N, 7.8632° E
- THEN `#details-altitude` shows `Altitude …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 800 m`

#### Scenario: An unknown altitude becomes known within 5 s of the network's return
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: The altitude stays unknown after the network's return while its tile still fails
@android @ios @web
- GIVEN the device is offline
- AND every elevation tile of zoom 12 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device goes online
- AND 5 s pass
- THEN `#details-altitude` shows `Altitude unknown`
- AND at least 1 elevation tile request of zoom 12 has been sent between 1 s and 6 s

#### Scenario: An altitude whose tile failed online is determined again when the network returns
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN every elevation tile is answered normally again
- AND the device goes offline
- AND 1 s passes
- AND the device goes online
- AND 5 s pass
- THEN `#details-altitude` shows `Altitude 500 m`

### Requirement: INFO-2 Horizon of the crosshair
The horizon MUST be computed when the camera comes to rest at a new location.
A change of zoom, date or time MUST NOT compute it again.
A recently computed complete horizon of the same location MAY be reused.

#### Scenario: The horizon is computed once for the location of the launch
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 horizon computation has started
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: The horizon is computed when the camera comes to rest at a new location
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN exactly 1 horizon computation has started between 1 s and 2 s

#### Scenario: No horizon is computed before the camera comes to rest
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt left
- THEN no horizon computation has started between 0.5 s and 1 s
- WHEN the user lifts the finger
- THEN exactly 1 horizon computation has started between 1 s and 2 s

#### Scenario: The horizon at rest is that of the new location
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 5
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN the user drags the map 200 pt right
- THEN exactly 1 horizon computation has started between 1 s and 2 s
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: A change of zoom does not compute the horizon again
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user performs the accessibility action `Zoom in` on `#map`
- THEN the map zoom is 13 (±0.01)
- AND no horizon computation has started between 1 s and 2 s

#### Scenario: A change of date or time does not compute the horizon again
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND 1 s passes
- WHEN the user selects the date 2025-06-21
- AND the user selects the time 08:30
- AND the user drags the time tape 100 pt left
- AND the user taps `#now-button`
- THEN no horizon computation has started between 2 s and 3 s

### Requirement: INFO-2 Horizon of the crosshair – on the network's return
The horizon MUST be computed again on the network's return if it was incomplete or the ground height was unknown.

#### Scenario: A horizon without a ground height is computed again when the network returns
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN exactly 1 horizon computation has started between 1 s and 6 s
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: An incomplete horizon is computed again when the network returns
@android @ios @web
- GIVEN every elevation tile of zoom 10 is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN every elevation tile of zoom 10 is answered normally again
- AND the device goes offline
- AND 1 s passes
- AND the device goes online
- AND 5 s pass
- THEN exactly 1 horizon computation has started between 1 s and 7 s
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: A complete horizon is not computed again when the network returns
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device goes offline
- AND 1 s passes
- AND the device goes online
- AND 5 s pass
- THEN no horizon computation has started between 1 s and 7 s
