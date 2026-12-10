# domain-space-and-time Specification

## Purpose

Covers the domain definitions of sections 2.1 to 2.4 of the spec (DOM-1 to DOM-19): positions and the earth model, map zoom, tiles and elevation data, the map view and the selected location, and time.

## Requirements

### Requirement: DOM-1 Coordinates
Every position the app takes, stores, computes with, shows or sends MUST be a WGS84 latitude φ and longitude λ in decimal degrees, north and east positive, latitude from −90° to 90°, longitude from −180° to 180°. Heights MUST be metres above sea level as the elevation data gives them (DOM-8).

#### Scenario: A southern and western position is shown and sent with its signs
@android @ios @web
- GIVEN the app is launched showing 32.68° S, 70.62° W at map zoom 12
- THEN the map centre is 32.68° S, 70.62° W
- AND `#coordinates-text` shows `32.6800° S, 70.6200° W` with each number ±0.0001
- WHEN the user searches for `eiger`
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=-32.7&lon=-70.6&limit=10` has been sent

#### Scenario: Crossing the 180° meridian eastwards gives a western longitude
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 179.99° E at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN `#coordinates-text` shows `46.6863° N, 179.9928° W` with each number ±0.0001

#### Scenario: The altitude is the height in metres that the elevation data gives
@android @ios @web
- GIVEN the terrain is a plain at 3970 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 3970 m`

### Requirement: DOM-1 Coordinates – Swiss grid LV95
Swiss grid LV95 is only a display and input format: it MUST be converted with swisstopo's approximate formulas (WGS84 → LV95 in MAP-10, LV95 → WGS84 in SRCH-24) and exists only within its area of use, 45.81° to 47.81° N and 5.95° to 10.50° E, bounds included (REF-72 to REF-79).

#### Scenario: Interlaken is shown in LV95 by swisstopo's formulas
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'479, 1'170'652` with each number ±11

#### Scenario: Outside the area of use of LV95 the coordinates are shown in decimal degrees
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing 47.4211° N, 10.9853° E at map zoom 12
- THEN `#coordinates-text` shows `47.4211° N, 10.9853° E` with each number ±0.0001

#### Scenario: Typed LV95 coordinates are converted to WGS84 without a request
@android @ios @web
- GIVEN the app is launched showing Bern at map zoom 12
- WHEN the user searches for `2'632'479, 1'170'652`
- THEN no search requests have been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is 46.686295° N, 7.863194° E

#### Scenario: Typed LV95 coordinates outside the area of use are searched as a name
@android @ios @web
- GIVEN the app is launched showing Bern at map zoom 12
- WHEN the user searches for `2'900'000, 1'200'000`
- THEN exactly 1 search request has been sent

#### Scenario: Swisstopo's worked example converts to LV95
@android @ios @web
- GIVEN the case `ref-72`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 is defined only inside its area of use, bounds included
@android @ios @web
- GIVEN the case `ref-76`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-2 Web-Mercator latitude limit
The map, every tile and every computation on tiles MUST be limited to latitudes from −85.0511287798° to 85.0511287798°, where Web Mercator's square world ends. Beyond it, no elevation tile is requested, and ELEV-6, SRCH-11, SRCH-23, OFF-9 and OFF-10 apply. The map's centre MUST stay within the limit: a centre beyond it, such as a stored last view's (DOM-14), is moved to the nearest latitude within it, at the same zoom. The view's edges MAY reach beyond the limit, where no tile is shown.

#### Scenario: A stored last view beyond the latitude limit opens at the limit at the same zoom
@android @ios @web
- GIVEN the app is launched showing 89.5° N, 8.2275° E at map zoom 10
- THEN the map centre is 85.0511° N, 8.2275° E
- AND the map zoom is 10
- AND `#coordinates-text` shows `85.0511° N, 8.2275° E` with each number ±0.0001

#### Scenario: A stored last view at the south pole opens at the southern limit
@android @ios @web
- GIVEN the app is launched showing 90° S, 8.2275° E at map zoom 7.5
- THEN the map centre is 85.0511° S, 8.2275° E
- AND the map zoom is 7.5

#### Scenario: Beyond the latitude limit no elevation tile is read and the elevation is unknown
@android @ios @web
- GIVEN the case `ref-27-beyond-limit`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A drag and a fling towards the north keep the centre within the latitude limit
@android @ios @web
- GIVEN the app is launched showing 84.9° N, 8.2275° E at map zoom 5
- WHEN the user drags the map 300 pt down
- THEN the map centre's latitude is between 80° and 85.0512°
- WHEN the user flings the map down
- THEN the map centre's latitude is between 80° and 85.0512°

### Requirement: DOM-3 Earth model
Every distance, direction and curvature computation MUST use a sphere of radius R = 6371 km: the ground distance between two positions is the great-circle distance (haversine formula; SRCH-15; REF-80), and the line from a position in azimuth A is the great circle that leaves it with initial bearing A (HOR-3).

#### Scenario: Search distances are great-circle distances from the crosshair
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | name         | key     | value       | city        | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | Eiger        | natural | peak        | Grindelwald | Bern/Berne | CH          |
  | W24125678 | 46.68377 | 7.84393 | Eigerstrasse | highway | residential | Unterseen   | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN the search results are:
  | title        | distance |
  | Eigerstrasse | 1.5 km   |
  | Eiger        | 16 km    |

#### Scenario: Great-circle distances from Interlaken to the Eiger and to Eigerstrasse
@android @ios @web
- GIVEN the case `ref-80`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-3 Earth model – drop of the line of sight
The drop of the terrain line of sight over ground distance d MUST be d² · (1 − k) / (2R), with the terrain refraction coefficient k = 0.13, so (1 − k) / (2R) = 0.87 / (2R) ≈ 6.83 × 10⁻⁸ m⁻¹ (HOR-3). This k concerns lines of sight to terrain only; the sun's refraction is DOM-21.

#### Scenario: A ridge 1000 m above the eye at 5 km is lowered by curvature and refraction
@android @ios @web
- GIVEN the case `ref-43`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 4000 m above the eye at 100 km is lowered by curvature and refraction
@android @ios @web
- GIVEN the case `ref-44`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Flat terrain seen from 1.7 m has its highest sample about 5 km away
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-4 Default location
The default location, the Alps overview, MUST be the map centre 46.8182° N, 8.2275° E at map zoom 10. The map shows it as MAP-5 specifies.

#### Scenario: A fresh install opens at the Alps overview
@android @ios @web
- GIVEN the app is launched
- THEN the map centre is 46.8182° N, 8.2275° E
- AND the map zoom is 10
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001

#### Scenario: Start at Alps overview opens there whatever the last view
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                |
  | Start at  | Alps overview                        |
  | Last view | 46.6863° N, 7.8632° E at map zoom 12 |
- AND the app is launched
- THEN the map centre is 46.8182° N, 8.2275° E
- AND the map zoom is 10

### Requirement: DOM-5 Map zoom
The map zoom z MUST be defined by the width of the world: at map zoom z the whole Web-Mercator world map is 512 · 2^z pt wide. It ranges from 5 to 17 inclusive, fractional values allowed (MAP-1). Every map zoom in this specification (limits, thresholds such as "zoom 11 or more", stored views, examples, reference values) MUST use this definition. At map zoom z and latitude φ, 1 pt is 360° / (512 · 2^z) of longitude and 2π · R · cos φ / (512 · 2^z) on the ground (REF-57).

#### Scenario: At map zoom 12 a point 100 pt right of the crosshair lies 0.01717° further east
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.88037° E
- AND the map zoom is 12

#### Scenario: The map zoom keeps a fractional value
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.4
- THEN the map zoom is 12.4

#### Scenario: A pinch stops at map zoom 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16.5
- WHEN the user pinches the map to zoom in by 2 levels
- THEN the map zoom is 17

#### Scenario: A pinch stops at map zoom 5
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 5.5
- WHEN the user pinches the map to zoom out by 2 levels
- THEN the map zoom is 5

#### Scenario: A 400 pt wide map at zoom 12 at Lauterbrunnen is 5.25 km wide on the ground
@android @ios @web
- GIVEN the case `ref-57`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-6 Tiles and tile keys
A tile MUST be addressed by its key n/x/y: at tile zoom n the Web-Mercator world is divided into 2^n × 2^n square tiles; column x counts eastwards from 0 at 180° W, row y southwards from 0 at the northern latitude limit, both up to 2^n − 1. The tile that contains a position has x = ⌊(λ + 180°) / 360° · 2^n⌋ and y = ⌊(1 − ln(tan φ + 1 / cos φ) / π) / 2 · 2^n⌋, so a position on a tile border belongs to the tile east or south of it.

#### Scenario: The altitude at Interlaken reads the elevation tile 12/2137/1445
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN a request to `https://tiles.mapterhorn.com/12/2137/1445.webp` has been sent
- AND exactly 1 elevation tile request has been sent
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: The zoom-12 tile keys that the elevation at a point needs
@android @ios @web
- GIVEN the case `ref-27-tiles`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: No tile key exists beyond the latitude limit
@android @ios @web
- GIVEN the case `ref-27-beyond-limit`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-6 Tiles and tile keys – columns wrap and keys are shared
Columns MUST wrap around the 180° meridian: column 2^n is column 0 (REF-27). Map tiles (DOM-7) and elevation tiles (DEM tiles, DOM-8) share these keys; their servers, requests and sizes are in Appendix A.

#### Scenario: At the 180° meridian the altitude reads the last and the first column
@android @ios @web
- GIVEN the horizon at 46.6863° N, 180.0° E is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 180.0° E at map zoom 12
- THEN a request to `https://tiles.mapterhorn.com/12/4095/1445.webp` has been sent
- AND a request to `https://tiles.mapterhorn.com/12/0/1445.webp` has been sent
- AND no requests for the elevation tile `12/4096/1445` have been sent
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: Tile columns wrap at the 180° meridian
@android @ios @web
- GIVEN the case `ref-27-antimeridian`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-7 Map tile zoom
At map zoom z the map MUST show OpenTopoMap tiles of tile zoom min(17, round(z + 1)), rounded half up (DOM-33), so tile zooms 6 to 17: a 256 px tile of tile zoom n is drawn 256 pt wide at map zoom n − 1, and from map zoom 16.5 up the zoom-17 tiles are drawn enlarged. While a tile of that tile zoom loads, an enlarged tile of a lower tile zoom MAY stand in for it (MAP-11).

#### Scenario: Map zoom 10 shows map tiles of tile zoom 11
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- THEN at least 1 map tile request of zoom 11 has been sent
- AND no map tile requests of zoom 12 to 17 have been sent

#### Scenario: Map zoom 12.4 shows map tiles of tile zoom 13
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.4
- THEN at least 1 map tile request of zoom 13 has been sent
- AND no map tile requests of zoom 14 to 17 have been sent

#### Scenario: Map zoom 5 shows map tiles of tile zoom 6
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 5
- THEN at least 1 map tile request of zoom 6 has been sent
- AND no map tile requests of zoom 7 to 17 have been sent

#### Scenario: Map zoom 13.5 rounds half up to tile zoom 15
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 13.5
- THEN at least 1 map tile request of zoom 15 has been sent
- AND no map tile requests of zoom 16 to 17 have been sent

#### Scenario: From map zoom 16.5 up the map shows the zoom-17 tiles
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16.5
- THEN at least 1 map tile request of zoom 17 has been sent
- AND no map tile requests of zoom 18 have been sent

#### Scenario: Map zoom 17 shows the zoom-17 tiles enlarged and no finer tiles
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN at least 1 map tile request of zoom 17 has been sent
- AND no map tile requests of zoom 18 have been sent

#### Scenario: At map zoom 12 the zoom-13 map tiles are drawn 256 pt wide
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the map shows only map tiles of zoom 13, each drawn 256 pt wide (±1 %)

#### Scenario: At map zoom 17 the zoom-17 map tiles are drawn enlarged to 512 pt
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN the map shows only map tiles of zoom 17, each drawn 512 pt wide (±1 %)

### Requirement: DOM-7 Map tile zoom – DEM zoom apart from the map zoom
Map zoom, map tile zoom and DEM zoom (DOM-8) are three different numbers: the DEM zoom MUST NOT follow the map zoom, except for the overlay's near field (z_v, DOM-9).

#### Scenario: At map zoom 16 the altitude still reads DEM zoom 12
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 16
- THEN a request to `https://tiles.mapterhorn.com/12/2137/1445.webp` has been sent
- AND exactly 1 elevation tile request has been sent

#### Scenario: At map zoom 8 the altitude still reads DEM zoom 12
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 8
- THEN a request to `https://tiles.mapterhorn.com/12/2137/1445.webp` has been sent
- AND exactly 1 elevation tile request has been sent

### Requirement: DOM-8 Elevation data (DEM)
Ground heights MUST come only from Mapterhorn's Terrarium-encoded elevation tiles (Appendix A, ELEV-1), at DEM zooms 10 to 14. The height of a pixel, in metres, MUST be R × 256 + G + B / 256 − 32768, from the pixel's exact colour values (ELEV-2).

#### Scenario: The altitude is the height that the Terrarium tiles encode
@android @ios @web
- GIVEN the terrain is a plain at 568 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 568 m`

#### Scenario: A height below sea level is decoded with the offset of 32768 m
@android @ios @web
- GIVEN the terrain is a plain at -12 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude -12 m`

#### Scenario: Terrarium decoding of three colours
@android @ios @web
- GIVEN the case `ref-25`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-8 Elevation data (DEM) – pixel coordinates
Each pixel MUST hold the height at its centre. At DEM zoom n, with N = S · 2^n and S the tile's width in px (512; 2 for REF-26's synthetic tile), a position MUST lie at the global pixel coordinates x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5 (φ and λ in degrees, radians inside tan and cos).

#### Scenario: A point 0.02 px east of a tile border reads the tiles on both sides
@android @ios @web
- GIVEN the horizon at 46.6863° N, 7.91016° E is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 7.91016° E at map zoom 12
- THEN a request to `https://tiles.mapterhorn.com/12/2137/1445.webp` has been sent
- AND a request to `https://tiles.mapterhorn.com/12/2138/1445.webp` has been sent
- AND exactly 2 elevation tile requests have been sent

#### Scenario: A point where four tiles meet reads all four
@android @ios @web
- GIVEN the horizon at 46.55886° N, 7.91016° E is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- THEN a request to `https://tiles.mapterhorn.com/12/2137/1447.webp` has been sent
- AND a request to `https://tiles.mapterhorn.com/12/2138/1447.webp` has been sent
- AND a request to `https://tiles.mapterhorn.com/12/2137/1448.webp` has been sent
- AND a request to `https://tiles.mapterhorn.com/12/2138/1448.webp` has been sent
- AND exactly 4 elevation tile requests have been sent

#### Scenario: The pixel centres around a point lie in one, two or four zoom-12 tiles
@android @ios @web
- GIVEN the case `ref-27-tiles`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pixel centres around a point at the 180° meridian lie in the tiles of both sides
@android @ios @web
- GIVEN the case `ref-27-antimeridian`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-8 Elevation data (DEM) – bilinear interpolation
A position's height MUST be the bilinear interpolation of the four pixel centres around it, the columns ⌊x⌋ and ⌊x⌋ + 1 and the rows ⌊y⌋ and ⌊y⌋ + 1, weighted by the fractional parts of x and y; they can lie in up to four tiles, and columns wrap around the 180° meridian (ELEV-5). Reference values: REF-25 to REF-27, REF-42.

#### Scenario: The altitude needs the neighbouring tile that holds two of its pixel centres
@android @ios @web
- GIVEN the horizon at 46.6863° N, 7.91016° E is complete at 0° in every direction
- AND the elevation tile `12/2137/1445` is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 7.91016° E at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: Bilinear interpolation at pixel centres on a synthetic 2 × 2 tile
@android @ios @web
- GIVEN the case `ref-26`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of Interlaken (Höhematte)
@android @ios @web
- GIVEN the case `ref-28`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of Kleine Scheidegg
@android @ios @web
- GIVEN the case `ref-29`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation in the Lauterbrunnen valley where four tiles meet
@android @ios @web
- GIVEN the case `ref-30`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of the Jungfrau summit
@android @ios @web
- GIVEN the case `ref-31`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of the Eiger summit
@android @ios @web
- GIVEN the case `ref-32`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of the Finsteraarhorn summit
@android @ios @web
- GIVEN the case `ref-33`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of a sample point on a slope of 0°
@android @ios @web
- GIVEN the case `ref-34`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of Lauterbrunnen
@android @ios @web
- GIVEN the case `ref-35`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of Grindelwald
@android @ios @web
- GIVEN the case `ref-36`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of Mürren
@android @ios @web
- GIVEN the case `ref-37`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of a sample point on a slope of 12°
@android @ios @web
- GIVEN the case `ref-38`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of a sample point on a slope of 26°
@android @ios @web
- GIVEN the case `ref-39`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of a sample point on a slope of 41°
@android @ios @web
- GIVEN the case `ref-40`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The zoom-12 elevation of a sample point on a slope of 72°
@android @ios @web
- GIVEN the case `ref-41`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Decoding and interpolation from four pinned pixels at Interlaken
@android @ios @web
- GIVEN the case `ref-42-interlaken`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Decoding and interpolation from four pinned pixels at the Jungfrau summit
@android @ios @web
- GIVEN the case `ref-42-jungfrau`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Decoding and interpolation from four pinned pixels at Kleine Scheidegg
@android @ios @web
- GIVEN the case `ref-42-kleine-scheidegg`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Decoding and interpolation from four pinned pixels at a tile corner in the Lauterbrunnen valley
@android @ios @web
- GIVEN the case `ref-42-tile-corner`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-8 Elevation data (DEM) – tiles not published
A 404 answer MUST mean that the tile is not published (DOM-10, ELEV-4). Which DEM zoom serves which use is in ELEV-5 (the altitude), HOR-2 (the eye), HOR-4 (terrain by distance) and SHADE-3 (cells), with the fallback of ELEV-4.

#### Scenario: Elevation tiles not published at zooms 14 and 13 are replaced by zoom 12
@android @ios @web
- GIVEN every elevation tile of zoom 13 and 14 is answered with HTTP 404
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#sun-state` shows `Sun`

### Requirement: DOM-9 Ground heights
Three ground heights MUST be kept apart: the altitude, at the crosshair and shown in the details, from DEM zoom 12 (ELEV-5, ELEV-7); the eye height of an observer of the point horizon, the ground + 1.7 m, from DEM zoom 14 with the fallback of ELEV-4 (HOR-2); the sample-point ground of an overlay cell, whose eye is 1.7 m above it, from DEM zoom z_v = min(14, ⌊map zoom⌋ + 2) of the computed area (SHADE-3). A ground height that cannot be determined is unknown (ELEV-6).

#### Scenario: The altitude stays known while the eye's zoom-14 tiles fail
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND `#sun-state` shows `Unknown`

#### Scenario: The overlay at map zoom 11.9 reads its sample points at DEM zoom 13
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 11.9
- THEN no elevation tile requests of zoom 13 have been sent
- WHEN the user taps `#overlay-option-sun-shade`
- THEN at least 1 elevation tile request of zoom 13 has been sent

#### Scenario: The overlay at map zoom 12.5 reads its sample points at DEM zoom 14
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12.5
- WHEN the user taps `#overlay-option-sun-shade`
- THEN no elevation tile requests of zoom 13 have been sent
- AND at least 1 elevation tile request of zoom 14 has been sent between 1 s and 1 s

### Requirement: DOM-10 Tile states
For one need, a tile MUST be in exactly one of these states: held, already read and decoded by the running app; stored, kept on the device but not held (apps only; on the web, in the browser's cache); cold, only on the network; not published; unavailable.

#### Scenario: A cold elevation tile is requested once and then held
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- WHEN the user taps `#settings-button`
- AND the user goes back
- AND the user selects the time 15:00
- THEN `#details-altitude` shows `Altitude 500 m`
- AND exactly 1 elevation tile request has been sent

#### Scenario: A stored elevation tile is used without network
@android @ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the elevation tile `12/2137/1445`, received 1 day ago
- AND the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no elevation tile requests have been sent

#### Scenario: An elevation tile in the browser's cache is used without network
@web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the browser has cached the elevation tile `12/2137/1445`, received 1 day ago with the header `Cache-Control: max-age=604800`
- AND the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no elevation tile requests have been sent

### Requirement: DOM-10 Tile states – not published and unavailable
A tile MUST be not published when the server answered 404: at DEM zoom 13 or 14 the coarser zoom replaces it, at 12 or coarser the tile is unavailable. A tile MUST be unavailable when it cannot be obtained now: not stored and no network, a failed request (NET-9), an undecodable file, or a 404 at DEM zoom 12 or coarser.

#### Scenario: An elevation tile not published at zoom 14 is replaced by zoom 13
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 elevation tile request of zoom 13 has been sent
- AND `#sun-state` shows `Sun`

#### Scenario: An elevation tile not published at zoom 12 is unavailable
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile of zoom 12 is answered with HTTP 404
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A failed elevation tile is unavailable
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the elevation tile `12/2137/1445` is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: An undecodable elevation tile is unavailable
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the elevation tile `12/2137/1445` is answered with an undecodable file
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: Without network an elevation tile that is not stored is unavailable
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

### Requirement: DOM-11 Selected location
The selected location MUST be the geographic centre of the map view: the camera's centre, at the centre of the whole map including the parts behind system bars and cutouts, not of the safe area (UI-10). The crosshair marks it. Every value "at the crosshair" or "of the selected location" refers to it, including the search's bias, distances and order.

#### Scenario: The coordinates show the camera's centre after a drag
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.88037° E
- AND `#coordinates-text` shows `46.6863° N, 7.8804° E` with each number ±0.0001

#### Scenario: The search is biased to the centre of the whole map, not of the safe area
@web
- GIVEN the window is 400 × 850 pt with the insets T 200 pt
- AND the app is launched showing Interlaken at map zoom 8
- WHEN the user searches for `eiger`
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent

### Requirement: DOM-11 Selected location – changes only with the camera
The selected location MUST change only when the camera moves: drag, pinch, double tap (MAP-1), tap to centre (MAP-8), centring on the position (LOC-13), the start view (MAP-5) and a chosen search result (SRCH-27).

#### Scenario: A rotation and a change of the time keep the selected location
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device is rotated to landscape
- THEN the map centre is Interlaken
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- WHEN the user selects the time 15:00
- THEN the map centre is Interlaken

#### Scenario: A reported position does not move the selected location
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Bern
- AND 5 s pass
- THEN the map centre is Interlaken

#### Scenario: A chosen search result moves the selected location to it
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | name  | key     | value | city        | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | Eiger | natural | peak  | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.57763° N, 8.00547° E
- AND `#coordinates-text` shows `46.5776° N, 8.0055° E` with each number ±0.0001

### Requirement: DOM-12 Camera at rest
The camera MUST count as at rest once no gesture, fling or animation moves it any more, at the latest 300 ms after its last move. The horizon and the sun periods (HOR-10), the strip's source (TIME-16) and the overlay (SHADE-11) MUST be computed only for a camera at rest: while the camera moves, none of them starts and no elevation tile is requested for them.

#### Scenario: The horizon starts within 300 ms after a drag ends
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN no elevation tile requests of zoom 14 have been sent
- WHEN the user drags the map 100 pt left
- THEN at least 1 elevation tile request of zoom 14 has been sent between 1 s and 1.3 s

#### Scenario: No elevation tile is requested for the horizon while the map is dragged
@android @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 elevation tile request has been sent
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt left
- THEN exactly 1 elevation tile request has been sent
- AND `#sunshine-headline` shows `Sunshine …`
- WHEN the user lifts the finger
- THEN at least 1 elevation tile request of zoom 14 has been sent

### Requirement: DOM-12 Camera at rest – values that follow every move
The coordinates, the sun's position and events, the sun line and the altitude MUST follow every camera move without waiting for the camera to rest; each displayed frame shows their latest computed values (MAP-9, SUN-10, ELEV-7).

#### Scenario: The altitude follows a held drag before the camera rests
@android @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to   | azimuths | height |
  | ground |      |      |          | 500 m  |
  | sector | 1 km | 3 km | 80°–100° | 1500 m |
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 150 pt left
- THEN `#details-altitude` shows `Altitude 1500 m`
- AND exactly 1 elevation tile request has been sent

#### Scenario: Manual check: the coordinates and the altitude follow the finger during a drag on iOS
@ios
- GIVEN the iOS app on a device, online, with the details expanded and the map at Interlaken at map zoom 12
- WHEN the user drags the map slowly to the left and keeps the finger down, without lifting it, for a few seconds
- THEN the coordinates in the search pill and the altitude in the details change with every movement of the finger while it is still down, each frame showing the values of the map's current centre

### Requirement: DOM-13 Visible area
The visible area MUST be the whole map view at the current centre, map zoom and size W × H pt, including the parts under the panel, the buttons, the labels and the cards (SHADE-1, OFF-6). As a geographic rectangle, its south and north edges are the smallest and the largest latitude of the view's four corners, its west and east edges the smallest and the largest longitude, counted continuously from the centre's longitude, not wrapped at the 180° meridian.

#### Scenario: The south-east corner of a 400 × 850 pt view at map zoom 11 on Lauterbrunnen
@android @web
- GIVEN the window is 400 × 850 pt
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user drags the map from the crosshair to (-200, -425) pt from the crosshair
- THEN the map centre is 46.4931° N, 7.9778° E (±0.0001°)

#### Scenario: The visible area is the whole map view, including the parts under the panel
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the first-run hint has been dismissed
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
  | Day state        | on    |
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 s pass
- THEN `#debug-box` shows `Day <steps> Area 402×874 pt, zoom 11.0 Reused <reused>` where:
  | placeholder | value    |
  | steps       | any text |
  | reused      | any text |

### Requirement: DOM-13 Visible area – computed area
The computed area MUST be the visible area a `Sun & shade` day was computed for; its centre is the reference point whose sun position decides that day's cells (SHADE-2). Two visible areas are the same only when their centre, map zoom and size are identical (SHADE-13).

#### Scenario: After a double tap the day is computed for the new visible area
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the first-run hint has been dismissed
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
  | Day state        | on    |
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user double-taps the map at the crosshair
- THEN the map zoom is 12
- AND `#debug-box` shows `Day <steps> Area 402×874 pt, zoom 12.0 Reused <reused>` where:
  | placeholder | value    |
  | steps       | any text |
  | reused      | any text |

### Requirement: DOM-14 Last view
The last view MUST be the map centre and map zoom, and nothing else, stored as MAP-6 specifies. A stored last view counts as missing when it is incomplete or has a latitude outside −90° to 90°, a longitude outside −180° to 180° or a map zoom outside 5 to 17 (SET-19).

#### Scenario: The last view is restored at the next launch, and nothing else
@android @ios @web
- GIVEN the app is launched showing Lauterbrunnen at map zoom 13.5
- WHEN the user double-taps the map at the crosshair
- AND the user selects the time 15:00
- AND the app is closed
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 14.5
- AND `#selected-time` shows `12:00`

#### Scenario: A stored last view at map zoom 17 is kept
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN the map centre is Interlaken
- AND the map zoom is 17

#### Scenario: A stored last view with a latitude beyond 90° counts as missing
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                             |
  | Last view | 90.5° N, 8.2275° E at map zoom 12 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: A stored last view with a longitude beyond 180° counts as missing
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                               |
  | Last view | 46.6863° N, 180.5° E at map zoom 12 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: A stored last view above map zoom 17 counts as missing
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                  |
  | Last view | 46.6863° N, 7.8632° E at map zoom 17.5 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: A stored last view below map zoom 5 counts as missing
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                 |
  | Last view | 46.6863° N, 7.8632° E at map zoom 4.5 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

### Requirement: DOM-15 Time zone
Every time the app shows and every time the user enters MUST be a wall-clock time of the device's time zone as it is when the app starts, i.e. when the map screen is first created; a later change of the device's zone takes effect at the next launch. Times MUST NOT be converted to the zone of the selected location. On the web, the device's zone is the browser's. The zone's IANA identifier, e.g. `Europe/Zurich`, MUST be shown in the panel's details (SUN-7).

#### Scenario: The details show the device's time zone
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-time-zone` shows `Time zone Europe/Zurich`

#### Scenario: Interlaken's sun periods are shown in the device's zone America/New_York
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min
- AND `#details-time-zone` shows `Time zone America/New_York`

#### Scenario: A time the user enters is a time of the device's zone
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 06:00
- THEN `#selected-time` shows `06:00`
- AND `#details-elevation` shows `Elevation 19.7°` with each number ±0.1

#### Scenario: A change of the device's zone takes effect at the next launch
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device's time zone is `America/New_York`
- THEN `#details-time-zone` shows `Time zone Europe/Zurich`
- AND `#selected-time` shows `12:00`
- WHEN the app is closed
- AND the app is launched
- THEN `#details-time-zone` shows `Time zone America/New_York`
- AND `#selected-time` shows `06:00`

#### Scenario: Tokyo's sunrise and sunset are given in the device zone Asia/Tokyo
@android @ios @web
- GIVEN the case `ref-14`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-16 Selected time and date
The selected time MUST be one instant, shown as a wall-clock date and time to the minute in the device's zone; the selected date is its wall-clock date. At launch it is the current time truncated to the minute; it is kept while the app runs and never across launches (TIME-4).

#### Scenario: At launch the selected time is the current time truncated to the minute
@android @ios @web
- GIVEN the current time is 2025-12-21 08:59:59
- AND the app is launched
- THEN `#selected-time` shows `08:59`
- AND `#date-button` shows `Sunday 21 Dec`
- WHEN 2 min pass
- THEN `#selected-time` shows `08:59`

#### Scenario: The selected time is kept while the app runs and not across launches
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 15:00
- AND the app goes to the background
- AND 1 h passes
- AND the app returns to the foreground
- THEN `#selected-time` shows `15:00`
- WHEN the app is closed
- AND the app is launched
- THEN `#selected-time` shows `13:00`

### Requirement: DOM-16 Selected time and date – skipped and repeated times
A wall-clock time that the zone skips (spring-forward gap) MUST move forward by the length of the gap; one that occurs twice (fall-back day) MUST mean its first occurrence, before the clocks go back (TIME-5, TIME-7). Confirming the clock dialog unchanged with `OK` sets no wall-clock time: it MUST keep the selected instant, also a second occurrence (TIME-7).

#### Scenario: A time in the spring-forward gap moves forward by the length of the gap
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+2`
- WHEN the user selects the time 02:30
- THEN `#selected-time` shows `03:30 UTC+2`

#### Scenario: A date whose day skips the selected time moves it forward by the gap
@android @ios @web
- GIVEN the current time is 2025-03-29 02:30
- AND the app is launched
- WHEN the user selects the date 2025-03-30
- THEN `#date-button` shows `Sunday 30 Mar`
- AND `#selected-time` shows `03:30 UTC+2`

#### Scenario: A time that occurs twice means its first occurrence
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the app is launched
- WHEN the user selects the time 02:30
- THEN `#selected-time` shows `02:30 UTC+2`

#### Scenario: Confirming the clock dialog unchanged keeps the second occurrence
@android @ios @web
- GIVEN the current time is 2025-10-26 02:30 UTC+1
- AND the app is launched
- THEN `#selected-time` shows `02:30 UTC+1`
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 02:30
- WHEN the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `02:30 UTC+1`

### Requirement: DOM-17 Selected day
The selected day MUST be the interval from 00:00 of the selected date in the device's zone up to, but not including, 00:00 of the next date, on the real timeline: 24 h long, 23 h or 25 h on a daylight-saving transition day, other lengths where a zone's transitions differ (REF-22). A 00:00 that the zone skips is resolved as DOM-16 says. Every per-day result uses exactly this window: the sun events and the day length (SUN-4, SUN-5), the sun periods (PSUN-6) and the steps (DOM-19).

#### Scenario: The strip covers 24, 23 and 25 hours of the selected day
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip has 288 steps of 5 min
- WHEN the user selects the date 2025-03-30
- THEN the strip has 276 steps of 5 min
- WHEN the user selects the date 2025-10-26
- THEN the strip has 300 steps of 5 min

#### Scenario: The selected day is the day of the device's zone, not of the selected location
@android @ios @web
- GIVEN the device's time zone is `Asia/Tokyo`
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:00–<end>, <start>–00:00` where:
  | placeholder | value    |
  | end         | any time |
  | start       | any time |
- AND `#details-sunrise` shows `Sunrise 16:10` with each time ±2 min

#### Scenario: A day whose midnight the zone skips starts at the end of the gap
@android @ios @web
- GIVEN the device's time zone is `America/Santiago`
- AND the current time is 2025-09-07 12:00
- AND the horizon at the Alps overview is complete at 0° in every direction
- AND the app is launched
- THEN the strip has 276 steps of 5 min
- AND the time tape's hour labels are `1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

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

#### Scenario: Tokyo's sunrise and sunset fall in the selected day of Asia/Tokyo
@android @ios @web
- GIVEN the case `ref-14`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: An ordinary winter day lasts 24 hours
@android @ios @web
- GIVEN the case `ref-22-winter`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day the clocks go forward lasts 23 hours
@android @ios @web
- GIVEN the case `ref-22-spring-forward`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day the clocks go back lasts 25 hours
@android @ios @web
- GIVEN the case `ref-22-fall-back`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-18 UTC offsets in texts
An offset MUST be written `UTC` when it is zero, else `UTC+H`, `UTC-H`, `UTC+H:MM` or `UTC-H:MM`, hours without a leading zero and minutes as two digits. An offset with seconds, as some zones had before 1972, is rounded to whole minutes, half away from zero (DOM-33). An offset is shown only where TIME-2, SUN-8 and PSUN-9 specify.

#### Scenario: Whole-hour offsets are shown only on clock-change days
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC+2`
- WHEN the user selects the date 2025-10-26
- THEN `#selected-time` shows `12:00 UTC+1`
- WHEN the user selects the date 2025-12-21
- THEN `#selected-time` shows `12:00`

#### Scenario: A zero offset is written UTC
@android @ios @web
- GIVEN the device's time zone is `Europe/London`
- AND the current time is 2025-03-30 00:30
- AND the app is launched
- THEN `#selected-time` shows `00:30 UTC`

#### Scenario: A half-hour offset is written with its minutes as two digits
@android @ios @web
- GIVEN the device's time zone is `America/St_Johns`
- AND the current time is 2025-03-09 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC-2:30`

#### Scenario: An offset of −0:44:30 is written UTC-0:45
@android @ios @web
- GIVEN the device's time zone is `Africa/Monrovia`
- AND the current time is 1972-01-06 12:00
- AND the app is launched
- THEN `#selected-time` shows `12:00 UTC-0:45`

#### Scenario: Sun events carry no offset on a day without a clock change
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min

### Requirement: DOM-19 Steps of a day
A step size s MUST be one of 5, 10, 15, 20 or 30 min. Step k of the selected day is the instant k · s after the day's start on the real timeline, for every whole k ≥ 0 with k · s below the day's length; on days of 23, 24 or 25 h, as every allowed s divides each of these lengths, the last step is one step before the next midnight (REF-22). Two step sizes exist side by side: the time tape's (TIME-8) and the `Sun & shade` step of the shade resolution (SHADE-15).

#### Scenario: The time tape's step and the Sun & shade step exist side by side
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- WHEN the user taps `#overlay-option-off`
- THEN the strip has 288 steps of 5 min

#### Scenario: With 10-minute steps 03:00 UTC+2 follows 01:50 UTC+1 on the day the clocks go forward
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 138 steps of 10 min
- WHEN the user selects the time 01:50
- THEN `#selected-time` shows `01:50 UTC+1`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `03:00 UTC+2`

#### Scenario: With 5-minute steps 03:00 UTC+2 follows 01:55 UTC+1 on the day the clocks go forward
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 01:55
- THEN `#selected-time` shows `01:55 UTC+1`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `03:00 UTC+2`

#### Scenario: The last 30-minute step of a 25-hour day is one step before the next midnight
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 50 steps of 30 min
- WHEN the user selects the time 23:30
- AND the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `23:30 UTC+1`

#### Scenario: A stored step size that is not allowed is not used
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade step | 7 min  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min

#### Scenario: An ordinary winter day has 288 steps of 5 min and 144 of 10 min
@android @ios @web
- GIVEN the case `ref-22-winter`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day the clocks go forward has 276 steps of 5 min and 138 of 10 min
@android @ios @web
- GIVEN the case `ref-22-spring-forward`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The day the clocks go back has 300 steps of 5 min and 150 of 10 min
@android @ios @web
- GIVEN the case `ref-22-fall-back`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-19 Steps of a day – rounding to a step
A time MUST be rounded to a step by real time elapsed since the day's start: to the nearest step, a time exactly halfway to the later step, a time after the last step to the last step (TIME-13).

#### Scenario: With 10-minute steps 03:04 UTC+2 rounds to 03:00 UTC+2 on the day the clocks go forward
@android @ios @web
- GIVEN the current time is 2025-03-30 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 03:04
- THEN `#selected-time` shows `03:00 UTC+2`

#### Scenario: A time halfway between two steps rounds to the later step
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 12:05
- THEN `#selected-time` shows `12:10`
- WHEN the user selects the time 12:04
- THEN `#selected-time` shows `12:00`

#### Scenario: A time after the last step rounds to the last step
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 23:56
- THEN `#selected-time` shows `23:50`
