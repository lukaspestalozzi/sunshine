# domain Specification

## Purpose

The terms, quantities and conventions every other capability uses: positions, zooms, tiles, elevation, time, the sun, horizons, cells, network states and formats (spec/SPEC.md section 2).

## Requirements

### Requirement: DOM-1 Coordinates: WGS84 positions
Every position the app takes, stores, computes with, shows or sends MUST be a WGS84 latitude and longitude in decimal degrees, north and east positive, the latitude from −90° to 90° and the longitude from −180° to 180°. Heights SHALL be metres above sea level as the elevation data gives them (DOM-8).

#### Scenario: A search sends WGS84 degrees while the Swiss grid format is chosen
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "Eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: Typed LV95 coordinates become a WGS84 map centre and last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.9480, 7.4474 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "2'632'479, 1'170'652" into "search-field"
- **AND** the user taps "search-result-1"
- **THEN** the map centre is 46.686295, 7.863194 within 0.0001°
- **WHEN** the app goes to the background
- **THEN** the last view is stored as 46.686295, 7.863194 at zoom 13

### Requirement: DOM-1 Coordinates: Swiss grid LV95
Swiss grid LV95 SHALL be only a display and input format, converted with swisstopo's approximate formulas (WGS84 to LV95 in MAP-10, LV95 to WGS84 in SRCH-24). It MUST exist only within its area of use, 45.81° to 47.81° N and 5.95° to 10.50° E, bounds included (REF-72 to REF-79). Proven by the cases ref-72 and ref-76.

#### Scenario: LV95 is shown inside its area of use
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"

#### Scenario: LV95 is shown on the bound of its area of use
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 45.81, 8.0 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'643'641, 1'073'305"

#### Scenario: Just outside the area of use the decimal format is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 45.8099, 8.0 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "45.8099° N, 8.0000° E"

#### Scenario: Inside the rectangle's longitudes but outside the area the decimal format is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 47.4211, 10.9853 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "47.4211° N, 10.9853° E"

#### Scenario: Case ref-72 proves DOM-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-72`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-76 proves DOM-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-76`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-2 Web-Mercator latitude limit
The map, every tile and every computation on tiles MUST be limited to latitudes from −85.0511287798° to 85.0511287798°, where Web Mercator's square world ends. Beyond it no elevation tile SHALL be requested, and ELEV-6, SRCH-11, SRCH-23, OFF-9 and OFF-10 apply. Proven by the case ref-27-beyond-limit.

#### Scenario: Case ref-27-beyond-limit proves DOM-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-beyond-limit`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Coordinates typed beyond the limit are searched as a name
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the device is offline
- **WHEN** the user taps "coordinates-label"
- **AND** the user sets the text of "search-field" to "85.1, 8.0"
- **THEN** "search-result-1" is not shown
- **AND** the text of "search-notice" is "Offline · showing saved places"
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: Coordinates typed within the limit are recognised
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the device is offline
- **WHEN** the user taps "coordinates-label"
- **AND** the user sets the text of "search-field" to "85.05, 8.0"
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "85.0500° N, 8.0000° E"
- **AND** the text of "search-result-1-line" is "coordinates"

#### Scenario: A search result beyond the limit is left out
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "north cape" holds the result "name=North Cape Rock; osm_type=N; osm_id=1001; osm_key=natural; osm_value=peak; countrycode=NO; lat=85.2; lon=8.0"
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "north cape" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=north%20cape&lat=46.8&lon=8.2&limit=10" was sent
- **AND** "search-result-1" is not shown
- **AND** the text of "search-none-found" is "No places found"

### Requirement: DOM-3 Earth model: great-circle distance
Every distance and direction computation MUST use a sphere of radius R = 6371 km: the ground distance between two positions SHALL be the great-circle distance (haversine formula; SRCH-15), and the line from a position in azimuth A the great circle that leaves it with initial bearing A (HOR-3). Proven by the case ref-80.

#### Scenario: Case ref-80 proves DOM-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-80`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Search distances are great-circle distances from the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eig" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547"
- **AND** Photon's answer for "eig" holds the result "name=Eigerstrasse; osm_type=W; osm_id=2001; osm_key=highway; osm_value=residential; type=street; city=Unterseen; state=Bern/Berne; countrycode=CH; lat=46.68377; lon=7.84393"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eig" into "search-field"
- **AND** the app settles
- **THEN** 2 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Eigerstrasse"
- **AND** the text of "search-result-1-distance" is "1.5 km"
- **AND** the text of "search-result-2-title" is "Eiger"
- **AND** the text of "search-result-2-distance" is "16 km"

### Requirement: DOM-3 Earth model: lines of sight to terrain
The drop of the terrain line of sight over ground distance d MUST be d² · (1 − k) / (2R), with the terrain refraction coefficient k = 0.13, so (1 − k) / (2R) ≈ 6.83 × 10⁻⁸ m⁻¹ (HOR-3). This k SHALL concern lines of sight to terrain only; the sun's refraction is DOM-21. Proven by the cases ref-43, ref-44 and ref-45.

#### Scenario: Case ref-43 proves DOM-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-43`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-44 proves DOM-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-44`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-45 proves DOM-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-3 Earth model: length of a degree
One degree of latitude, and one degree of longitude at the equator, MUST be 2π · 6371 km / 360 = 111.19 km (OFF-8).

#### Scenario: The download estimate measures a degree as 111.19 km
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "download-info" contains "10.5 × 22.3 km"

### Requirement: DOM-4 Default location
The default location, the Alps overview, MUST be the map centre 46.8182° N, 8.2275° E at map zoom 10. The map SHALL show it as MAP-5 specifies.

#### Scenario: The first launch shows the Alps overview
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01
- **AND** the text of "coordinates-label" is "46.8182° N, 8.2275° E"

#### Scenario: Start at Alps overview ignores the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "Alps overview"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 13
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

### Requirement: DOM-5 Map zoom: width of the world
At map zoom z the whole Web-Mercator world map MUST be 512 · 2^z pt wide, and every map zoom of the specification SHALL use this definition. At map zoom z and latitude φ, 1 pt is 360° / (512 · 2^z) of longitude and 2π · R · cos φ / (512 · 2^z) on the ground (REF-57). Proven by the case ref-57.

#### Scenario: At map zoom 12, 100 pt along a parallel are 0.01717° of longitude
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.88037 within 0.0001°
- **AND** the map zoom is 12 within 0.01

#### Scenario: Case ref-57 proves DOM-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-57`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-5 Map zoom: range
The map zoom MUST range from 5 to 17 inclusive, fractional values allowed (MAP-1).

#### Scenario: Pinching beyond zoom 17 stops at 17
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user pinches the map by 10 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 17 within 0.01

#### Scenario: Pinching below zoom 5 stops at 5
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user pinches the map by -10 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 5 within 0.01

#### Scenario: A fractional map zoom is kept
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user pinches the map by 0.5 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 12.5 within 0.01

### Requirement: DOM-6 Tiles and tile keys
A tile MUST be addressed by its key n/x/y, with x = ⌊(λ + 180°) / 360° · 2^n⌋ and y = ⌊(1 − ln(tan φ + 1 / cos φ) / π) / 2 · 2^n⌋, so that a position on a tile border belongs to the tile east or south of it; columns SHALL wrap around the 180° meridian. Map and elevation tiles share these keys. Proven by the cases ref-27-antimeridian, ref-27-beyond-limit and ref-27-tiles.

#### Scenario: Case ref-27-antimeridian proves DOM-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-antimeridian`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-beyond-limit proves DOM-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-beyond-limit`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-tiles proves DOM-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-tiles`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: The altitude at Interlaken requests the elevation tile 12/2137/1445
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent

#### Scenario: The map at Interlaken requests the map tile 11/1068/722
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/11/1068/722.png" was sent

### Requirement: DOM-7 Map tile zoom
At map zoom z the map MUST show OpenTopoMap tiles of tile zoom min(17, round(z + 1)), so tile zooms 6 to 17: a 256 px tile of tile zoom n SHALL be drawn 256 pt wide at map zoom n − 1, and from map zoom 16.5 up the zoom-17 tiles are drawn enlarged. Map zoom, map tile zoom and DEM zoom are three different numbers.

#### Scenario: Map zoom 10 shows tiles of tile zoom 11
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **THEN** every map tile requested is of tile zoom 11
- **AND** the map tiles are drawn 256 pt wide within 1 pt

#### Scenario: Map zoom 12.4 shows tiles of tile zoom 13
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12.4
- **AND** the app settles
- **THEN** every map tile requested is of tile zoom 13
- **AND** the map tiles are drawn 337.8 pt wide within 1 pt

#### Scenario: Map zoom 5 shows tiles of tile zoom 6
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 5
- **AND** the app settles
- **THEN** every map tile requested is of tile zoom 6
- **AND** the map tiles are drawn 256 pt wide within 1 pt

#### Scenario: Map zoom 17 shows the zoom-17 tiles at twice their size
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 17
- **AND** the app settles
- **THEN** every map tile requested is of tile zoom 17
- **AND** the map tiles are drawn 512 pt wide within 1 pt

### Requirement: DOM-8 Elevation data (DEM): decoding
Ground heights MUST come only from Mapterhorn's Terrarium-encoded elevation tiles (Appendix A, ELEV-1), at DEM zooms 10 to 14. The height of a pixel, in metres, SHALL be R × 256 + G + B / 256 − 32768, from the pixel's exact colour values (ELEV-2). Proven by the cases ref-25, ref-42-interlaken, ref-42-jungfrau, ref-42-kleine-scheidegg and ref-42-tile-corner.

#### Scenario: Case ref-25 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-25`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-interlaken proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-interlaken`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-jungfrau proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-jungfrau`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-kleine-scheidegg proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-kleine-scheidegg`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-tile-corner proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-tile-corner`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Heights come only from the elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 568.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 568 m"
- **AND** every request went to a server of NET-3

### Requirement: DOM-8 Elevation data (DEM): pixel centres
Each pixel MUST hold the height at its centre: at DEM zoom n, with N = S · 2^n and S the tile's width in px, a position lies at the global pixel coordinates x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5. Its height SHALL be the bilinear interpolation of the four pixel centres around it, in up to four tiles, columns wrapping at 180°. Proven by the cases ref-26, ref-27-antimeridian and ref-27-tiles.

#### Scenario: Case ref-26 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-26`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-antimeridian proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-antimeridian`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-tiles proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-tiles`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-8 Elevation data (DEM): heights at points
The height at a point, interpolated bilinearly from the pinned zoom-12 tiles, MUST meet the reference heights of B.5 within their tolerances. Proven by the cases ref-28, ref-29, ref-30, ref-31, ref-32, ref-33, ref-34, ref-35, ref-36, ref-37, ref-38, ref-39, ref-40 and ref-41.

#### Scenario: Case ref-28 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-28`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-29 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-29`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-30 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-30`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-31 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-31`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-32 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-32`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-33 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-33`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-34 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-34`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-35 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-35`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-36 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-36`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-37 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-37`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-38 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-38`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-39 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-39`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-40 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-40`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-41 proves DOM-8
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-41`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: The altitude at Interlaken on the pinned tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 568 m"

#### Scenario: The altitude at Kleine Scheidegg on the pinned tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-KS" are served
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.5853, 7.9610 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 2061 m"

### Requirement: DOM-8 Elevation data (DEM): answers 404
A 404 answer MUST mean that the tile is not published (DOM-10, ELEV-4); at DEM zoom 12 or coarser the tile SHALL then be unavailable.

#### Scenario: A 404 at zoom 12 leaves the altitude unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is answered with status 404
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

### Requirement: DOM-9 Ground heights
Three ground heights MUST be kept apart: the altitude at the crosshair, from DEM zoom 12 (ELEV-5, ELEV-7); the eye height of the point horizon, the ground + 1.7 m from DEM zoom 14 with the fallback of ELEV-4 (HOR-2); and an overlay cell's sample-point ground from z_v = min(14, ⌊map zoom⌋ + 2) of the computed area (SHADE-3). A ground height that cannot be determined SHALL be unknown (ELEV-6).

#### Scenario: The altitude comes from zoom 12 and the eye from zoom 14
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 12 is served as a flat tile at 1500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 1500 m"
- **AND** the state badge shows the state "shade"
- **AND** the text of "sun-state" is "Shade"

#### Scenario: A ground height that cannot be determined is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

### Requirement: DOM-10 Tile states
For one need, a tile MUST be in exactly one of the states held, stored (apps only; on the web, in the browser's cache), cold, not published (a 404: at DEM zoom 13 or 14 the coarser zoom SHALL replace it, at 12 or coarser the tile is unavailable) and unavailable (not stored and no network, a failed request, an undecodable file, or a 404 at DEM zoom 12 or coarser).

#### Scenario: A tile not published at zoom 14 is replaced by the coarser zoom
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 404
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the text of "sun-state" is "Sun"

#### Scenario: A failed tile at zoom 14 is unavailable, without a coarser zoom
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the state badge shows the state "unknown"
- **AND** the text of "sun-state" is "Unknown"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

#### Scenario: A failed request makes a zoom-12 tile unavailable
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: An undecodable file makes a tile unavailable
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is served as an undecodable file
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: Without network a tile that is not stored is unavailable
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: A stored tile is used without network
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 568 m"

### Requirement: DOM-11 Selected location
The selected location MUST be the geographic centre of the map view: the camera's centre, at the centre of the whole map including the parts behind system bars and cutouts, not of the safe area. The crosshair SHALL mark it, and every value at the crosshair refers to it. It changes only when the camera moves (MAP-1, MAP-8, LOC-13, MAP-5, SRCH-27).

#### Scenario: The crosshair marks the centre of the whole window, not of the safe area
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **THEN** "crosshair" spans x 164 to 196 and y 384 to 416 pt within 0.5 pt
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the text of "coordinates-label" is "46.6863° N, 7.8632° E"

#### Scenario: The selected location does not change without a camera move
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps "now-button"
- **AND** the user taps "details-toggle"
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the text of "coordinates-label" is "46.6863° N, 7.8632° E"

### Requirement: DOM-12 Camera at rest
The camera MUST count as at rest once it has not moved for 300 ms. The coordinates, the sun's position and events, the sun line and the altitude SHALL follow every camera move without waiting for rest. The horizon, the sun periods, the strip's source and the overlay are computed only for a camera at rest: while the camera moves, none of them starts and no elevation tile is requested for them.

#### Scenario: The horizon waits until the camera has rested for 300 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user drags the map by 60 pt right and 0 pt down
- **THEN** the text of "coordinates-label" is not "46.6863° N, 7.8632° E"
- **AND** the map centre is 46.6863, 7.8220 within 0.001°
- **AND** the text of "sunshine-headline" is "Sunshine …"
- **AND** no elevation tile of zoom 14 was requested
- **WHEN** the clock advances by 0.25 s
- **THEN** no elevation tile of zoom 14 was requested
- **WHEN** the clock advances by 0.1 s
- **AND** the app settles
- **THEN** an elevation tile of zoom 14 was requested
- **AND** the text of "sunshine-headline" is not "Sunshine …"

#### Scenario: The coordinates follow the map while the finger is still down
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user drags the map by 60 pt right and 0 pt down and keeps the finger down
- **THEN** the text of "coordinates-label" is not "46.6863° N, 7.8632° E"
- **AND** no elevation tile of zoom 14 was requested
- **WHEN** the user lifts the finger
- **AND** the app settles
- **THEN** an elevation tile of zoom 14 was requested

### Requirement: DOM-13 Visible area
The visible area MUST be the whole map view at the current centre, map zoom and size W × H pt, including the parts under the panel, the buttons, the labels and the cards. As a geographic rectangle its south and north edges SHALL be the smallest and largest latitude of the view's four corners, its west and east edges the smallest and largest longitude.

#### Scenario: A 400 × 850 pt view at zoom 11 centred on Lauterbrunnen
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt
- **AND** the app is launched
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 11
- **AND** the app settles
- **THEN** the visible area spans latitudes 46.4931 to 46.6937 and longitudes 7.8404 to 7.9778 within 0.0001°

### Requirement: DOM-13 Visible area: computed area
The computed area MUST be the visible area a `Sun & shade` day was computed for; its centre SHALL be the reference point whose sun position decides that day's cells (SHADE-2). Two visible areas are the same only when their centre, map zoom and size are identical (SHADE-13).

#### Scenario: The day's area is the whole visible area
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored setting "Day state" is "on"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** line 2 of "debug-box" is "Area 400×850 pt, zoom 12.0"

### Requirement: DOM-14 Last view
The last view MUST be the map centre and map zoom, and nothing else, stored as MAP-6 specifies. A stored last view SHALL count as missing when it is incomplete or has a latitude outside −90° to 90°, a longitude outside −180° to 180° or a map zoom outside 5 to 17 (SET-19).

#### Scenario: A stored last view is shown at launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12.5
- **WHEN** the app is launched
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12.5 within 0.01

#### Scenario: A last view with a latitude out of range counts as missing
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 95.0, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

#### Scenario: A last view with a longitude out of range counts as missing
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 200.0 at zoom 12
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

#### Scenario: A last view with a map zoom out of range counts as missing
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 18
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

#### Scenario: An incomplete last view counts as missing
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view has no zoom
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

#### Scenario: The last view holds no selected time
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the app goes to the background
- **AND** the user closes the app
- **AND** the current time is "2025-12-21 13:00"
- **AND** the app is launched
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the text of "selected-time" is "13:00"

### Requirement: DOM-15 Time zone
Every time the app shows and every time the user enters MUST be a wall-clock time of the device's time zone as it is when the map screen is first created; a later change of the zone SHALL take effect at the next launch. Times MUST NOT be converted to the zone of the selected location. On the web the device's zone is the browser's. The zone's IANA identifier MUST be shown in the details (SUN-7). Proven by the case ref-14.

#### Scenario: Times at Interlaken are shown in the device's zone Asia/Tokyo
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Asia/Tokyo"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "selected-time" is "12:00"
- **AND** the text of "details-time-zone" is "Time zone Asia/Tokyo"
- **AND** the text of "details-sunrise" shows the time "16:10" within 2 min
- **AND** the text of "details-sunset" shows the time "00:43" within 2 min

#### Scenario: Case ref-14 proves DOM-15
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-14`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: A change of the device's zone takes effect at the next launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the device's time zone changes to "America/New_York"
- **AND** the app goes to the background
- **AND** the app returns to the foreground
- **THEN** the text of "details-time-zone" is "Time zone Europe/Zurich"
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** the text of "details-time-zone" is "Time zone America/New_York"

### Requirement: DOM-16 Selected time and date: launch
The selected time MUST be one instant, shown as a wall-clock date and time to the minute in the device's zone; the selected date SHALL be its wall-clock date. At launch it is the current time truncated to the minute; it is kept while the app runs and never across launches (TIME-4).

#### Scenario: The selected time at launch is the current time truncated to the minute
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:34:59"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:34"
- **AND** the text of "date-button" is "Sunday 21 Dec"

#### Scenario: The selected time is not kept across launches
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "16:30"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the user closes the app
- **AND** the current time is "2025-12-22 09:15"
- **AND** the app is launched
- **THEN** the text of "selected-time" is "09:15"
- **AND** the text of "date-button" is "Monday 22 Dec"

### Requirement: DOM-16 Selected time and date: skipped and repeated times
A wall-clock time that the device's zone skips (spring-forward gap) MUST move forward by the length of the gap; one that occurs twice (fall-back day) SHALL mean its first occurrence, before the clocks go back (TIME-5, TIME-7).

#### Scenario: A time in the spring-forward gap moves forward by the gap
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-29 02:30"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Sunday 30 Mar"
- **AND** the text of "selected-time" is "03:30 UTC+2"

#### Scenario: A time that occurs twice means its first occurrence
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-25 02:30"
- **AND** the app is launched
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Sunday 26 Oct"
- **AND** the text of "selected-time" is "02:30 UTC+2"

### Requirement: DOM-17 Selected day
The selected day MUST be the interval from 00:00 of the selected date in the device's zone up to, but not including, 00:00 of the next date, on the real timeline: 24 h, or 23 h or 25 h on a daylight-saving transition day. Every per-day result SHALL use exactly this window. Proven by the cases ref-8, ref-9, ref-10, ref-11, ref-12, ref-13, ref-14, ref-22-fall-back, ref-22-spring-forward and ref-22-winter.

#### Scenario: An ordinary day has 24 h of 5-minute steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the time tape strip has 288 steps

#### Scenario: The spring-forward day has 23 h
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 12:00"
- **WHEN** the app is launched
- **THEN** the time tape strip has 276 steps

#### Scenario: The fall-back day has 25 h
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-10-26 12:00"
- **WHEN** the app is launched
- **THEN** the time tape strip has 300 steps

#### Scenario: The sunset of the previous evening falls in the selected day of the device's zone
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Asia/Tokyo"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-sunset" shows the time "00:43" within 2 min

#### Scenario: Case ref-8 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-8`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-9 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-9`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-10 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-10`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-11 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-11`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-12 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-12`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-13 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-13`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-14 proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-14`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-fall-back proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-fall-back`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-spring-forward proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-spring-forward`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-winter proves DOM-17
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-winter`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-18 UTC offsets in texts
An offset MUST be written `UTC` when it is zero, else `UTC+H`, `UTC-H`, `UTC+H:MM` or `UTC-H:MM`, hours without a leading zero and minutes as two digits. An offset SHALL be shown only where TIME-2, SUN-8 and PSUN-9 specify.

#### Scenario: A zero offset is written UTC
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/London"
- **AND** the current time is "2025-03-30 00:30"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "00:30 UTC"

#### Scenario: A positive whole-hour offset is written UTC+H
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00 UTC+2"

#### Scenario: A negative whole-hour offset is written UTC-H
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "America/New_York"
- **AND** the current time is "2025-03-09 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00 UTC-4"

#### Scenario: A positive offset with minutes is written UTC+H:MM
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Australia/Adelaide"
- **AND** the current time is "2025-10-05 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00 UTC+10:30"

#### Scenario: A negative offset with minutes is written UTC-H:MM
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "America/St_Johns"
- **AND** the current time is "2025-03-09 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00 UTC-2:30"

#### Scenario: No offset is shown on a day whose offset does not change
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **WHEN** the app is launched
- **THEN** the text of "selected-time" is "12:00"

### Requirement: DOM-19 Steps of a day: step sizes and counts
A step size s MUST be one of 5, 10, 15, 20 or 30 min. Step k of the selected day SHALL be the instant k · s after the day's start on the real timeline, for every whole k ≥ 0 with k · s below the day's length, so a day has 288, 144, 96, 72 or 48 steps in 24 h, 276, 138, 92, 69 or 46 in 23 h, and 300, 150, 100, 75 or 50 in 25 h. Proven by the cases ref-22-fall-back, ref-22-spring-forward and ref-22-winter.

#### Scenario: Steps of 5 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **THEN** the time tape strip has 288 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 276 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 300 steps

#### Scenario: Steps of 10 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 144 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 138 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 150 steps

#### Scenario: Steps of 15 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade step" is "15 min"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 96 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 92 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 100 steps

#### Scenario: Steps of 20 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade step" is "20 min"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 72 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 69 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 75 steps

#### Scenario: Steps of 30 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade step" is "30 min"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the time tape strip has 48 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-03-30" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 46 steps
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-10-26" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the time tape strip has 50 steps

#### Scenario: Case ref-22-fall-back proves DOM-19
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-fall-back`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-spring-forward proves DOM-19
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-spring-forward`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-22-winter proves DOM-19
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-22-winter`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-19 Steps of a day: rounding to a step
Two step sizes MUST exist side by side: the time tape's (TIME-8) and the `Sun & shade` step of the shade resolution (SHADE-15). A time SHALL be rounded to a step by real time elapsed since the day's start: to the nearest step, a time exactly halfway to the later step, a time after the last step to the last step (TIME-13).

#### Scenario: On the spring-forward day 03:00 UTC+2 follows 01:50 UTC+1, and 03:04 rounds to 03:00
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-03-30 12:00"
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "03:04"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "03:00 UTC+2"
- **WHEN** the screen reader performs the action "Earlier" on "time-tape"
- **THEN** the text of "selected-time" is "01:50 UTC+1"
- **WHEN** the screen reader performs the action "Later" on "time-tape"
- **THEN** the text of "selected-time" is "03:00 UTC+2"

#### Scenario: A time exactly halfway rounds to the later step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "12:05"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "12:10"

#### Scenario: A time after the last step rounds to the last step
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade step" is "30 min"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "23:50"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "23:30"

### Requirement: DOM-20 Sun position
For a position and an instant, the sun position MUST consist of the azimuth of the sun's centre (0° = north, clockwise, in [0°, 360°)) and its geometric elevation h above the astronomical horizon without refraction, for an observer at sea level ignoring terrain, within ±0.2° in azimuth and ±0.1° in elevation of NOAA's algorithm. It SHALL need no data and no network. Proven by the cases ref-1, ref-2, ref-3, ref-4 and ref-5.

#### Scenario: Case ref-1 proves DOM-20
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-1`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-2 proves DOM-20
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-2`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-3 proves DOM-20
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-3`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-4 proves DOM-20
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-4`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-5 proves DOM-20
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-5`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: The sun position needs no data and no network
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-azimuth" is "Azimuth 47° NE"
- **AND** the sun line points to 46.9° within 1°
- **AND** the number in "details-elevation" is -60.1 within 0.1

### Requirement: DOM-21 Apparent elevation
The apparent elevation MUST be h + R(h) while h is above 0°, and exactly h while h is at or below 0°, with R(h) = 1.02 / tan(h + 10.3 / (h + 5.11)) / 60 in degrees; tolerance ±0.1°. The elevation shown, and the elevation every terrain comparison uses, SHALL be the apparent elevation; it jumps by R(0°) = 0.483° where h crosses 0°. Proven by the cases ref-1, ref-2, ref-3, ref-4, ref-5 and ref-21.

#### Scenario: Case ref-1 proves DOM-21
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-1`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-2 proves DOM-21
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-2`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-3 proves DOM-21
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-3`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-4 proves DOM-21
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-4`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-5 proves DOM-21
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-5`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-21 proves DOM-21
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-21`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Below 0° the shown elevation has no refraction
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 08:11"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the number in "details-elevation" is -0.7 within 0.1

#### Scenario: Above 0° the shown elevation includes refraction
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 08:20"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the number in "details-elevation" is 0.9 within 0.1

### Requirement: DOM-22 Upper edge
The sun's upper edge MUST have the elevation apparent elevation + 0.266° (the sun's angular radius) and the azimuth of the sun's centre. Sunshine SHALL be decided by the upper edge everywhere: at the crosshair (PSUN-2), in overlay cells (SHADE-2) and for night (DOM-23). Proven by the cases ref-21, ref-58-point, ref-59-point, ref-60, ref-61 and ref-62.

#### Scenario: Case ref-21 proves DOM-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-21`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-58-point proves DOM-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-point proves DOM-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-60 proves DOM-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-60`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-61 proves DOM-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-61`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-62 proves DOM-22
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-62`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: The upper edge clears a 10° horizon before the sun's centre does
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 09:34"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the times in "sunshine-headline" are "09:33, 15:21" within 1 min

### Requirement: DOM-23 Sun thresholds: above the horizon and civil twilight
The sun MUST count as above the horizon when the geometric elevation of its centre is at or above −0.833°, the criterion of sunrise, sunset and day length (SUN-4, SUN-5); civil dawn and dusk SHALL be where the centre crosses −6° geometric. The four thresholds of DOM-23 are applied each under its own name and not confused. Proven by the cases ref-6, ref-7, ref-8, ref-9, ref-10, ref-11, ref-12, ref-13, ref-14, ref-15 and ref-16.

#### Scenario: The day length counts the time above the horizon
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-day-length" shows the duration "8 h 33 min" within 2 min
- **AND** the text of "details-sunrise" shows the time "08:10" within 2 min
- **AND** the text of "details-civil-dawn" shows the time "07:35" within 2 min

#### Scenario: Case ref-6 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-6`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-7 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-7`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-8 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-8`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-9 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-9`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-10 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-10`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-11 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-11`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-12 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-12`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-13 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-13`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-14 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-14`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-15 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-15`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-16 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-16`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-23 Sun thresholds: night
It MUST be night when the upper edge is at or below 0°, i.e. the apparent elevation of the centre is at or below −0.266°; the strip (TIME-14), PSUN-7 and the badge's `Night` use it. Where the app tells them apart, night SHALL take precedence over the sunshine state; an instant can be night on the strip while its sunshine state is sun, inside a sun period of the headline.

#### Scenario: Night on the strip while the sunshine state is sun, under a complete horizon of −1.0°
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete -1.0° at every azimuth
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 08:10"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip state at "08:10" is "night"
- **AND** the state badge shows the state "sun"
- **AND** the text of "sun-state" is "Sun"
- **AND** the text of "sunshine-headline" shows the time "08:07" within 2 min

#### Scenario: Shade at night shows the night badge
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "night"
- **AND** the text of "sun-state" is "Night"
- **AND** the strip state at "02:00" is "night"

### Requirement: DOM-23 Sun thresholds: overlay night step
The overlay night step MUST hold when the upper edge at the computed area's reference point is below −3.5°. It SHALL be used by SHADE-5 and DEBUG-4, and decides the dashed sun line and the `Night` badge while the crosshair's state is unknown or not computed yet (SUN-9, SUN-6). Proven by the cases ref-64-z12 and ref-64-z17.

#### Scenario: Case ref-64-z12 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-64-z12`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-64-z17 proves DOM-23
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-64-z17`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: An unknown state with the upper edge below −3.5° shows Night and a dashed line
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "night"
- **AND** the text of "sun-state" is "Night"
- **AND** the sun line is "dashed"

#### Scenario: An unknown state with the upper edge at or above −3.5° shows Unknown and a dotted line
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 08:05"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "unknown"
- **AND** the text of "sun-state" is "Unknown"
- **AND** the sun line is "dotted"

### Requirement: DOM-24 Horizon angle
The horizon angle at azimuth A MUST be the largest elevation angle α = atan((h − h_eye − d² · (1 − k) / (2R)) / d) of the terrain along the great circle leaving the observer in azimuth A, from 5 m to 150 km, h from the DEM zoom for its distance and h_eye the eye height. It SHALL depend on the place only, never on the date or time. Proven by the cases ref-43, ref-44 and ref-45.

#### Scenario: Case ref-43 proves DOM-24
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-43`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-44 proves DOM-24
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-44`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-45 proves DOM-24
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: A change of the date reads no terrain again
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **THEN** no elevation tile was read
- **AND** the text of "sunshine-headline" is not "Sunshine …"
- **AND** the text of "sunshine-headline" is not "Sunshine unknown"

### Requirement: DOM-25 Complete and incomplete horizons
Where terrain data along a direction is unavailable, the horizon MUST carry bounds instead of a default: the lower bound is the largest α of the available terrain, beyond the gap included; the upper bound the largest angle at which terrain rising to the height bound H could appear at the distance of the nearest gap or beyond. It SHALL be complete when there is no gap or the upper bound is at or below the lower bound. Proven by the cases ref-47, ref-48, ref-49 and ref-51-horizon.

#### Scenario: Missing far terrain leaves the sun known above the upper bound and unknown below it
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 10 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the strip state at "09:00" is "unknown"
- **AND** the strip state at "12:00" is "sun"

#### Scenario: Case ref-47 proves DOM-25
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-47`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-48 proves DOM-25
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-48`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-49 proves DOM-25
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-49`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-51-horizon proves DOM-25
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-51-horizon`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-25 Complete and incomplete horizons: height bound
The height bound H MUST be 4810 m for latitudes 35° N to 72° N and longitudes 25° W to 35° E, bounds included, and SHALL be 8849 m elsewhere. Proven by the case ref-52.

#### Scenario: Case ref-52 proves DOM-25
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-52`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-25 Complete and incomplete horizons: between grid azimuths
Between two grid azimuths of a profile, the angle and the lower bound MUST be interpolated linearly, the horizon SHALL be complete only if both neighbours are, and the upper bound is the larger of the two (PSUN-3). Proven by the cases ref-47, ref-48 and ref-49.

#### Scenario: Case ref-47 proves DOM-25 between grid azimuths
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-47`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-48 proves DOM-25 between grid azimuths
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-48`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-49 proves DOM-25 between grid azimuths
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-49`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-26 Sunshine state
At an instant a place's sunshine state MUST be sun when the upper edge is above the horizon angle where the horizon is complete, or above the upper bound; shade when it is at or below the horizon angle, or at or below the lower bound where the horizon is incomplete; and unknown when the horizon is incomplete and the upper edge lies above the lower and at or below the upper bound, and at every instant when the ground height is unknown. This one rule SHALL decide the crosshair and every cell.

#### Scenario: Above the upper bound of an incomplete horizon it is sun
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the text of "sun-state" is "Sun"
- **AND** the sun line is "solid"

#### Scenario: Between the bounds of an incomplete horizon it is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 09:30"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "unknown"
- **AND** the text of "sun-state" is "Unknown"
- **AND** the sun line is "dotted"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

#### Scenario: At or below the lower bound of an incomplete horizon it is shade
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is incomplete with the lower bound 2.0° and the upper bound 12.09° at every azimuth
- **AND** the current time is "2025-12-21 08:20"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "shade"
- **AND** the text of "sun-state" is "Shade"
- **AND** the sun line is "dashed"

#### Scenario: With the ground height unknown every instant is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the strip state at "12:00" is "unknown"
- **AND** the strip state at "02:00" is "night"
- **AND** the state badge shows the state "unknown"

### Requirement: DOM-26 Sunshine state: reference values
The sunshine state of DOM-26 MUST agree with the reference values REF-50 and REF-51 on synthetic terrain and REF-58 and REF-59 on real terrain, at the point and in overlay cells, as exact states. Proven by the cases ref-50-cell-sun, ref-50-cell-unknown, ref-50-point, ref-51-point, ref-58-point and ref-59-point.

#### Scenario: Case ref-50-cell-sun proves DOM-26
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-cell-sun`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-50-cell-unknown proves DOM-26
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-cell-unknown`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-50-point proves DOM-26
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-51-point proves DOM-26
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-51-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-58-point proves DOM-26
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-point proves DOM-26
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: DOM-27 Where states are decided and shown
The sunshine at the crosshair MUST be decided by PSUN-2, its sun periods by PSUN-6 and PSUN-7, a cell by SHADE-4 and SHADE-5 and a strip step by TIME-14. "Not computed yet" and `…` SHALL be display states, meaning the value is not known yet, which differs from unknown. Night is the only state known without terrain.

#### Scenario: While the terrain is loading the states are not computed yet, and night is known
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "not computed"
- **AND** the text of "sun-state" is "…"
- **AND** the text of "sunshine-headline" is "Sunshine …"
- **AND** the strip state at "02:00" is "night"
- **AND** the strip state at "12:00" is "not computed"
- **AND** the sun line is "dotted"

### Requirement: DOM-28 Cells and shade resolution
A cell MUST be a square of the map whose side is a number of pt on screen, so that its size on the ground depends on the map zoom and the latitude (DOM-5). Its state SHALL be decided at one sample point and apply to the whole cell. The shade resolution sets the cell side and the step of the overlay (SHADE-15, SET-11).

#### Scenario: The shade resolution Fast sets cells of 4 pt and steps of 10 min
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the stored setting "Day state" is "on"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" contains "4 pt / 10 min"

#### Scenario: A custom cell of 3 pt is used for the cells
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade cell" is "3 pt"
- **AND** the stored setting "Sun & shade step" is "5 min"
- **AND** the stored setting "Day state" is "on"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" contains "3 pt / 5 min"

### Requirement: DOM-29 Online and offline
The device MUST count as online while it has a working internet connection; a connected network without internet access SHALL count as offline. On the web, online and offline are what the browser reports. "The network returns" is the change from offline to online. These meanings apply in every section, also to resuming downloads (OFF-16).

#### Scenario: Without a connection the device is offline
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the device is offline
- **THEN** the text of "offline-notice" is "You are offline. Map tiles may be missing."

#### Scenario: A network without internet access counts as offline
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **WHEN** the device is connected to a network without internet access
- **THEN** the text of "offline-notice" is "You are offline. Map tiles may be missing."

#### Scenario: On the web the browser decides what is online
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the device is connected to a network without internet access
- **THEN** "offline-notice" is not shown

#### Scenario: The network returns
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** "offline-notice" is shown
- **WHEN** the device is online
- **THEN** "offline-notice" disappears within 5 s

### Requirement: DOM-30 Kept values and launches: kept while the app runs
A value kept while the app runs MUST be kept across screen rotation, visits to pages and returns from the background, but not across launches. A launch SHALL be a start of the app by the user that is not a restoration by the platform (UI-7, UI-8); on the web, every page load.

#### Scenario: The selected time is kept across rotation, pages and the background
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the user taps "settings-button"
- **AND** the user goes back
- **AND** the app goes to the background
- **AND** the app returns to the foreground
- **THEN** the text of "selected-time" is "15:00"

#### Scenario: On the web the selected time is kept across a resize, pages and a hidden page
- **PLATFORMS** @web
- **GIVEN** the window is 400 × 850 pt
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the window is resized to 850 × 400 pt
- **AND** the user taps "settings-button"
- **AND** the user goes back
- **AND** the app goes to the background
- **AND** the app returns to the foreground
- **THEN** the text of "selected-time" is "15:00"

#### Scenario: A restoration by the platform is not a launch
- **PLATFORMS** @android @ios
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the app goes to the background
- **AND** the current time is "2025-12-21 13:00"
- **AND** the platform ends the app in the background and recreates it
- **THEN** the text of "selected-time" is "15:00"

#### Scenario: On the web every page load is a launch
- **PLATFORMS** @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the current time is "2025-12-21 13:00"
- **AND** the page is reloaded
- **THEN** the text of "selected-time" is "13:00"

### Requirement: DOM-30 Kept values and launches: stored
A stored value MUST be kept in the app's persistent storage across restarts, updates and device restarts, and SHALL NOT be removed when the cache is cleared (STORE-1); on the web, in the browser's storage for the site until the user clears the site's data.

#### Scenario: A chosen setting is kept across launches
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-degrees-minutes-seconds"
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** the setting "Coordinates" is stored as "Degrees, minutes, seconds"

#### Scenario: Manual check: stored settings survive a cleared cache and a device restart on Android
- **PLATFORMS** @android
- **GIVEN** Sunshine is installed on the reference phone, and on its Settings page `Coordinates` is set to `Degrees, minutes, seconds` and `Overlay opacity` to `30 %`
- **WHEN** the person opens the system settings, App info of Sunshine, Storage, taps Clear cache, then restarts the phone and opens Sunshine from the launcher
- **THEN** the search pill shows the coordinates in degrees, minutes and seconds, such as `46°41′10.7″ N, 7°51′47.5″ E`, and the Settings page shows `Degrees, minutes, seconds` for `Coordinates` and `30 %` for `Overlay opacity`

#### Scenario: Manual check: stored settings survive an app update and a device restart on iOS
- **PLATFORMS** @ios
- **GIVEN** Sunshine is installed on the reference iPhone, and on its Settings page `Coordinates` is set to `Degrees, minutes, seconds` and `Overlay opacity` to `30 %`
- **WHEN** the person installs a newer build of Sunshine over it, restarts the iPhone and opens Sunshine from the home screen
- **THEN** the search pill shows the coordinates in degrees, minutes and seconds, such as `46°41′10.7″ N, 7°51′47.5″ E`, and the Settings page shows `Degrees, minutes, seconds` for `Coordinates` and `30 %` for `Overlay opacity`

### Requirement: DOM-30 Kept values and launches: going to the background
Going to the background MUST be the app leaving the screen (home, another app, screen off); on the web, the page becoming hidden or being closed. The last view SHALL be stored at the latest then (MAP-6).

#### Scenario: Going to the background stores the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **WHEN** the app goes to the background
- **THEN** the last view is stored as 46.5935, 7.9091 at zoom 13

### Requirement: DOM-31 Units
Sizes on screen MUST be in pt, independent of pixel density (dp on Android, pt on iOS, CSS px on the web), and a text that shows a size SHALL say `pt` on every platform. Text sizes are pt at the default text size; angles degrees with azimuth 0° = north, clockwise; distances and heights m and km; data sizes MiB of 1 048 576 bytes; colours #RRGGBB or #AARRGGBB.

#### Scenario: A size shown to the user is written in pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **THEN** the text of "custom-sun-shade-cell-value" is "2 pt"
- **AND** the text of "custom-sun-shade-step-value" is "5 min"

#### Scenario: Sizes in pt do not depend on the pixel density
- **PLATFORMS** @android @ios @web
- **GIVEN** the screen's pixel density is 3.0 px per pt
- **AND** the app is launched
- **THEN** "settings-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** "location-button" is 48 pt wide and 48 pt tall within 0.5 pt

### Requirement: DOM-32 Locale-independent formats
Every number, date and time the app shows MUST look the same whatever the device's language and region: ASCII digits and a dot as decimal separator; no thousands separator except `'` between groups of LV95 metres; a hyphen-minus before negative values and never `-0`; a space between a number and its unit, `%` included, except `°`, `′` and `″`; times as 24-hour `HH:mm` with leading zeros. Proven by the cases ref-73-text and ref-77.

#### Scenario: Case ref-73-text proves DOM-32
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-73-text`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-77 proves DOM-32
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-77`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: A German device shows the same numbers and times
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's language and region are "de-CH"
- **AND** the device uses the 12-hour clock
- **AND** every elevation tile is served as a flat tile at 1568.0 m
- **AND** the current time is "2025-12-21 08:05"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8632° E"
- **AND** the text of "selected-time" is "08:05"
- **AND** the text of "date-button" is "Sunday 21 Dec"
- **AND** the text of "details-altitude" is "Altitude 1568 m"
- **AND** the text of "tape-progress" is "100 %"

#### Scenario: A value that rounds to zero has no sign
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is -0.00004, -0.00004 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "0.0000° N, 0.0000° E"

#### Scenario: LV95 metres are grouped with apostrophes
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's language and region are "de-CH"
- **AND** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"

### Requirement: DOM-33 Rounding
Each section MUST name one of these rounding rules, applied as defined: half up, ⌊x + 0.5⌋ at the given precision; half away from zero, halves going away from 0; nearest minute, 30 s and more rounding up, applied to the exact instant and never to a time first rounded to the second; down, ⌊x⌋; up, ⌈x⌉. A rule SHALL be applied as the section names it.

#### Scenario: Half away from zero rounds a positive half up
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 568.5 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 569 m"

#### Scenario: Half away from zero rounds a negative half down
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at -0.5 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude -1 m"

#### Scenario: A negative value that rounds to zero is shown as 0
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at -0.25 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 0 m"

#### Scenario: Half up rounds LV95 metres
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"

### Requirement: DOM-34 Special characters
Texts MUST use exactly these characters where the sections show them: `°` U+00B0, `′` U+2032 and `″` U+2033, `'` U+0027, `·` U+00B7 with a space on each side, `–` U+2013, `…` U+2026 and `×` U+00D7. A text SHALL NOT replace them with look-alikes such as three dots or a hyphen.

#### Scenario: The search notice uses the middle dot
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the device is offline
- **WHEN** the user taps "coordinates-label"
- **THEN** the text of "search-notice" is "Offline · showing saved places"

#### Scenario: A value being computed uses the ellipsis character
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine …"
- **AND** the text of "details-altitude" is "Altitude …"

#### Scenario: A sun period uses the en dash
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" contains "–"

#### Scenario: Degrees, minutes and seconds use the prime and double prime
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"

### Requirement: DOM-35 Examples, tolerances and budgets
A number followed by (±x), in a rule or an example, MUST be met within x; in an example, a number or a text without a tolerance SHALL match exactly. "(verified: `oracle`)" marks a value checked against an independent source. Performance budgets are met on the reference setup of PERF-1.

#### Scenario: A value with a tolerance is met within it, a text without one exactly
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt
- **AND** the app is launched
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 11
- **AND** the app settles
- **THEN** the visible area spans latitudes 46.4931 to 46.6937 and longitudes 7.8404 to 7.9778 within 0.0001°
- **AND** the text of "coordinates-label" is "46.5935° N, 7.9091° E"
