# data-sources Specification

## Purpose

Covers Appendix A of the spec: the one fixed source each of the map, the elevation data and the place search (DATA-4), and the attribution of every source in the About section and on the map (DATA-1).

## Requirements

### Requirement: DATA-4 Fixed sources
The map, the elevation data and the place search MUST each come from one fixed source: the base map from OpenTopoMap, `https://tile.opentopomap.org/{z}/{x}/{y}.png`, PNG raster tiles of 256 px, tile zooms up to 17; the elevation from Mapterhorn, `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp`, lossless WebP of 512 px in Terrarium encoding, zooms 10–14 used; the place search from Photon by komoot (public instance), `https://photon.komoot.io/api/`, GeoJSON.

#### Scenario: Map tiles are requested from OpenTopoMap
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN at least 1 map tile request has been sent
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

#### Scenario: Elevation tiles are requested from Mapterhorn
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND at least 1 elevation tile request has been sent
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND no elevation tile requests of zoom 0 to 9 have been sent
- AND no elevation tile requests of zoom 15 to 22 have been sent

#### Scenario: The place search asks Photon
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?q=<q>&lat=<lat>&lon=<lon>&limit=10`

### Requirement: DATA-4 Fixed sources – no other source
An implementation MUST NOT use another source for the map, the elevation data or the place search, nor an online service for the elevation of single points.

#### Scenario: The altitude stays unknown when Mapterhorn fails
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

### Requirement: DATA-1 Attribution
Every attribution text of Appendix A MUST be shown in the About section (3.11) with its link: `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, `Elevation: © Mapterhorn and its sources` linking to https://mapterhorn.com/attribution/, `Search: Photon by komoot, © OpenStreetMap contributors` and `Icons: Material Symbols (Apache License 2.0)`. The map MUST credit its data as UI-50 specifies.

#### Scenario: The About section shows every attribution text
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-map-attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#about-elevation-attribution` shows `Elevation: © Mapterhorn and its sources`
- AND `#about-search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#about-icons` shows `Icons: Material Symbols (Apache License 2.0)`

#### Scenario: The elevation attribution in the About section links to Mapterhorn
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#about-elevation-attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app

#### Scenario: The attribution card on the map links to Mapterhorn's attribution
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- WHEN the user taps `Mapterhorn` in `#attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
