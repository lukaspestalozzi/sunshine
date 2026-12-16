# earth-and-coordinates Specification

## Purpose

Positions and heights, the limits and the zoom of the Web Mercator map, the earth model, the coordinate formats and the distances to places: the rules EARTH-1 to EARTH-6 of sections 2.1 and 2.6 of spec/SPEC.md.

## Requirements

### Requirement: EARTH-1 Positions
Positions MUST be WGS84 latitude and longitude in decimal degrees, north and east positive.
Heights MUST be metres above sea level, as the elevation data gives them.

#### Scenario: Negative decimal degrees typed in the search lie south and west
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `-12.5, -45.25`
- AND the user taps `#search-result-1`
- THEN the map centre is 12.5° S, 45.25° W
- AND `#coordinates-text` shows `12.5000° S, 45.2500° W`

#### Scenario: The altitude is the height in metres that the elevation data gives
@android @ios @web
- GIVEN the terrain is a plain at 2500 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 2500 m`

### Requirement: EARTH-2 Map limits
The map MUST be Web Mercator and MUST end at latitude ±85.0511287798°, where Web Mercator's square world, and with it every tile source, ends.
A centre beyond that, such as a stored view, MUST move to the nearest valid latitude.
Past the limit a tile MUST NOT be requested and elevation MUST be unknown.

#### Scenario: A stored view beyond the northern limit opens at the nearest valid latitude
@android @ios @web
- GIVEN the app is launched showing 89° N, 10° E at map zoom 12
- THEN the map centre's latitude is between 85.044° and 85.0511287798°

#### Scenario: A stored view beyond the southern limit opens at the nearest valid latitude
@android @ios @web
- GIVEN the app is launched showing 89° S, 10° E at map zoom 12
- THEN the map centre's latitude is between -85.0511287798° and -85.044°

#### Scenario: Drags towards the pole do not move the centre past the limit
@android @ios @web
- GIVEN the app is launched showing 85.04° N, 10° E at map zoom 12
- WHEN the user drags the map 300 pt down
- AND the user drags the map 300 pt down
- AND the user drags the map 300 pt down
- THEN the map centre's latitude is between 85.044° and 85.0511287798°

#### Scenario: Past the limit the elevation is unknown, so the horizon towards the pole is incomplete
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 0° and the geometric elevation 10°
- AND the app is launched showing 85.04° N, 10° E at map zoom 12
- THEN the state badge is unknown
- WHEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 10°
- AND the user selects the time 12:05
- THEN the state badge is sun

#### Scenario: Beyond the Web Mercator limit no tile is needed and the elevation is unknown
@android @ios @web
- GIVEN the case `ref-27-beyond-limit`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: EARTH-3 Earth model
The earth MUST be a sphere of radius 6371 km, its mean radius; within 150 km this changes horizon angles by less than 0.001° against the ellipsoid.
Distances and rays MUST follow great circles.
Over a distance d, the line of sight to terrain MUST drop by d²·(1 − k)/(2R), with the terrain refraction coefficient k = 0.13, the standard value of geodetic surveying since Gauss; the real value varies with the weather.
This k MUST apply to terrain only, not to the sun.

#### Scenario: A ridge 1000 m above the observer, 5 km away at azimuth 180°, is seen at 11.29°
@android @ios @web
- GIVEN the case `ref-43`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 4000 m above the observer at 100 km is seen at 1.90°, not at the 2.29° of a flat earth
@android @ios @web
- GIVEN the case `ref-44`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Flat terrain is not seen above 0° at any distance
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A plain far below the observer is seen at −2.80° out to 150 km, not at the −2.22° of an earth without curvature
@android @ios @web
- GIVEN the case `ref-56`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Distances follow great circles on the sphere of radius 6371 km
@android @ios @web
- GIVEN the case `ref-80`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: EARTH-4 Map zoom
At map zoom z the world MUST be 512·2^z pt wide.
One pt at latitude φ then MUST cover 2π · R · cos φ / (512 · 2^z) on the ground, with the R of EARTH-3.
The map zoom MUST run from 5 to 17 and may be fractional.

#### Scenario: A 400 pt wide map at zoom 12 at Lauterbrunnen covers 5.25 km
@android @ios @web
- GIVEN the case `ref-57`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: At map zoom 12 a tap 100 pt east of the centre moves it by 100 pt of a world 512 · 2^12 pt wide
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A fractional map zoom is kept
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.4
- THEN the map zoom is 12.4

#### Scenario: A pinch does not zoom out below map zoom 5
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 6
- WHEN the user pinches the map to zoom out by 2 levels
- THEN the map zoom is 5

#### Scenario: A pinch does not zoom in above map zoom 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16
- WHEN the user pinches the map to zoom in by 2 levels
- THEN the map zoom is 17

### Requirement: EARTH-4 Map zoom – tile zoom
Map tiles MUST be shown at tile zoom min(17, z + 1 rounded half up).

#### Scenario: At map zoom 12 the map tiles are of tile zoom 13
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the map shows only map tiles of zoom 13, each drawn 256 pt wide

#### Scenario: At map zoom 12.4 the tile zoom rounds down to 13
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.4
- THEN the map shows only map tiles of zoom 13, each drawn 337.79 pt wide

#### Scenario: At map zoom 12.5 the tile zoom rounds half up to 14
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.5
- THEN the map shows only map tiles of zoom 14, each drawn 181.02 pt wide

#### Scenario: At map zoom 16.5 the tile zoom stays at 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16.5
- THEN the map shows only map tiles of zoom 17, each drawn 362.04 pt wide

#### Scenario: At map zoom 17 the map tiles are of tile zoom 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN the map shows only map tiles of zoom 17, each drawn 512 pt wide

### Requirement: EARTH-5 Coordinate formats
Positions MUST be shown in one of three formats: `Decimal`, `Degrees, minutes, seconds` or `Swiss grid LV95`.
`Decimal` MUST have 4 decimals.
`Degrees, minutes, seconds` MUST have tenths of an arcsecond, with carries.
The hemisphere letter MUST follow the rounded value; a value that rounds to 0 MUST get N or E.

#### Scenario: The Decimal format shows 4 decimals
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`

#### Scenario: The Degrees, minutes, seconds format shows tenths of an arcsecond
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing the Alps overview at map zoom 10
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Seconds that round to 60 carry into the minutes and the degrees
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing 46.99999° N, 7.99999° E at map zoom 12
- THEN `#coordinates-text` shows `47°00′00.0″ N, 8°00′00.0″ E`

#### Scenario: A southern and western position gets S and W
@android @ios @web
- GIVEN the app is launched showing 12.3456° S, 45.6789° W at map zoom 10
- THEN `#coordinates-text` shows `12.3456° S, 45.6789° W`

#### Scenario: A value that rounds to 0 gets N and E in the Decimal format
@android @ios @web
- GIVEN the app is launched showing 0.00004° S, 0.00004° W at map zoom 12
- THEN `#coordinates-text` shows `0.0000° N, 0.0000° E`

#### Scenario: The hemisphere letter follows a value that rounds away from 0
@android @ios @web
- GIVEN the app is launched showing 0.00006° S, 0.00006° W at map zoom 12
- THEN `#coordinates-text` shows `0.0001° S, 0.0001° W`

#### Scenario: A value that rounds to 0 gets N and E in the Degrees, minutes, seconds format
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing 0.00001° S, 0.00001° W at map zoom 12
- THEN `#coordinates-text` shows `0°00′00.0″ N, 0°00′00.0″ E`

#### Scenario: The degrees, minutes and seconds text of Interlaken
@android @ios @web
- GIVEN the case `ref-77`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: EARTH-5 Coordinate formats – Swiss grid LV95
`Swiss grid LV95` MUST show east, north in whole metres (half up), by swisstopo's approximate formulas.
LV95 MUST be used only within 45.81–47.81° N and 5.95–10.50° E; elsewhere `Decimal` MUST be shown.

#### Scenario: The Swiss grid LV95 format shows east and north in whole metres
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'479, 1'170'652`

#### Scenario: LV95 coordinates are rounded to whole metres, not cut off
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing 46.044131° N, 8.730497° E at map zoom 12
- THEN `#coordinates-text` shows `2'700'000, 1'100'000`

#### Scenario: Outside the area of use of LV95 the Decimal format is shown
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing 47.4211° N, 10.9853° E at map zoom 12
- THEN `#coordinates-text` shows `47.4211° N, 10.9853° E`

#### Scenario: WGS84 to LV95 gives swisstopo's worked example
@android @ios @web
- GIVEN the case `ref-72`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: WGS84 to LV95 at Interlaken
@android @ios @web
- GIVEN the case `ref-73-lv95`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The LV95 text of Interlaken has apostrophes as thousands separators
@android @ios @web
- GIVEN the case `ref-73-text`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 to WGS84 gives swisstopo's reference point
@android @ios @web
- GIVEN the case `ref-74`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 to WGS84 at Interlaken
@android @ios @web
- GIVEN the case `ref-75`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 is defined only inside its area of use, bounds included
@android @ios @web
- GIVEN the case `ref-76`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 typed as search text is converted by the approximate formulas
@android @ios @web
- GIVEN the case `ref-79`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: EARTH-6 Distances
Distances to places MUST be great-circle distances on the sphere of EARTH-3.

#### Scenario: The great-circle distances from Interlaken to the Eiger and to Eigerstrasse
@android @ios @web
- GIVEN the case `ref-80`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Search results show their great-circle distance from the map centre
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger        |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title        | distance |
  | Eiger        | 16 km    |
  | Eigerstrasse | 1.5 km   |
