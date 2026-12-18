# data-sources Specification

## Purpose

The fixed sources of the map, the elevation data and the place search, what their servers allow, and the attribution that the app shows for them: section 5.1 of the spec, the rules SRC-1 and SRC-2.

## Requirements

### Requirement: SRC-1 Fixed sources
The map, the elevation data and the place search MUST each come from one fixed source: the map from OpenTopoMap, the elevation from Mapterhorn and the place search from Photon by komoot, public instance.
No other source, and no online service for the elevation of single points, SHALL be used.

#### Scenario: The map, the overlay and the search send requests to the three fixed servers only
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user searches for `eiger`
- THEN at least 1 request to `tile.opentopomap.org` has been sent
- AND at least 1 request to `tiles.mapterhorn.com` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`

### Requirement: SRC-1 Fixed sources – requests and formats
The map MUST be requested as `https://tile.opentopomap.org/{z}/{x}/{y}.png` (PNG, 256 px, tile zooms up to 17).
The elevation MUST be requested as `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` (lossless WebP, 512 px, Terrarium encoding, zooms 10 to 14 used).
The place search MUST be requested at `https://photon.komoot.io/api/` (GeoJSON).

#### Scenario: Map tiles are requested from OpenTopoMap in the fixed form
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN at least 1 map tile request has been sent
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND the map shows no pixel of the colour #E1E6EB

#### Scenario: No map tile above tile zoom 17 is requested at the largest map zoom
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN at least 1 map tile request of zoom 17 has been sent
- AND no map tile requests of zoom 18 to 24 have been sent

#### Scenario: Elevation tiles are requested from Mapterhorn in the fixed form at zooms 10 to 14 only
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value    |
  | Details          | expanded |
  | Shade resolution | Fast     |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#details-altitude` shows `Altitude 500 m`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND at least 1 elevation tile request of zoom 12 has been sent
- AND at least 1 elevation tile request of zoom 14 has been sent
- AND no elevation tile requests of zoom 0 to 9 have been sent
- AND no elevation tile requests of zoom 15 to 24 have been sent

#### Scenario: Places are searched at Photon's public instance and read from its GeoJSON
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?<name1>=<value1>&<name2>=<value2>&<name3>=<value3>&<name4>=<value4>`
- AND the search results are:
  | title |
  | Eiger |

### Requirement: SRC-1 Fixed sources – where Mapterhorn publishes no data
Mapterhorn answers 404 where no data is published; at zoom 12 and coarser that is the open sea, which MUST count as 0 m (TERR-2).

#### Scenario: Elevation tiles answered with 404 down to zoom 12 give an altitude of 0 m
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 404
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 0 m`
- AND the state badge is sun

### Requirement: SRC-1 Fixed sources – what the servers allow to the website
Web: all three servers allow requests from any web origin (CORS), which the website MUST depend on. OpenTopoMap's cross-origin preflight allows only standard headers.

#### Scenario: The website reads all three servers across origins without a preflight to OpenTopoMap
@web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the map shows no pixel of the colour #E1E6EB
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND no request to `tile.opentopomap.org` needed a CORS preflight
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title |
  | Eiger |
- AND exactly 1 search request has been sent

### Requirement: SRC-2 Attribution
The map screen's attribution card MUST show exactly two lines, followed by its legend (VIEW-13).
The first is `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, where `OpenStreetMap` links to https://www.openstreetmap.org/copyright, `OpenTopoMap` to https://opentopomap.org and `CC-BY-SA` to https://creativecommons.org/licenses/by-sa/3.0/.
The second is `Elevation: © Mapterhorn and its sources`, where `Mapterhorn` links to https://mapterhorn.com/attribution/.

#### Scenario: The attribution card shows exactly the two attribution lines and the legend
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution-map` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#attribution-elevation` shows `Elevation: © Mapterhorn and its sources`
- AND `#attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA) Elevation: © Mapterhorn and its sources Shade Unknown`

#### Scenario: The links of the map's attribution line open their addresses
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN no address has been opened outside the app
- WHEN the user taps `OpenStreetMap` in `#attribution-map`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `OpenTopoMap` in `#attribution-map`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the user taps `CC-BY-SA` in `#attribution-map`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app

#### Scenario: The link of the elevation's attribution line opens Mapterhorn's attribution page
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `Mapterhorn` in `#attribution-elevation`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app

### Requirement: SRC-2 Attribution – search results
Search results MUST end with `Search: Photon by komoot, © OpenStreetMap contributors`, where `Photon` links to https://photon.komoot.io/ and `OpenStreetMap` to https://www.openstreetmap.org/copyright.

#### Scenario: The search results end with the search attribution
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#search-attribution` lies below `#search-result-1`

#### Scenario: The links of the search attribution open their addresses
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- WHEN the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- WHEN the user taps `OpenStreetMap` in `#search-attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app

### Requirement: SRC-2 Attribution – About
About MUST show all three attributions (CFG-3).

#### Scenario: About shows the three attributions
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-map-attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#about-elevation-attribution` shows `Elevation: © Mapterhorn and its sources`
- AND `#about-search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
