# data-sources Specification

## Purpose

The fixed sources of map, elevation and search data and their attribution (spec/SPEC.md Appendix A).

## Requirements

### Requirement: DATA-1 Attribution
Every attribution text of Appendix A MUST be shown verbatim in the About section with its link: `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, `Elevation: © Mapterhorn and its sources` linking to https://mapterhorn.com/attribution/, `Search: Photon by komoot, © OpenStreetMap contributors` and `Icons: Material Symbols (Apache License 2.0)`. The map SHALL credit its data as UI-50 specifies.

#### Scenario: The About section shows every attribution text verbatim
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "about-map-attribution" is "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** the text of "about-elevation-attribution" is "Elevation: © Mapterhorn and its sources"
- **AND** the text of "about-search-attribution" is "Search: Photon by komoot, © OpenStreetMap contributors"
- **AND** the text of "about-icons" is "Icons: Material Symbols (Apache License 2.0)"

#### Scenario: The map attribution line of the About section opens its link
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "about-map-attribution"
- **THEN** the link "https://www.openstreetmap.org/copyright" was opened outside the app
- **AND** the accessible role of "about-map-attribution" is "link"

#### Scenario: The elevation attribution line of the About section opens its link
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "about-elevation-attribution"
- **THEN** the link "https://mapterhorn.com/attribution/" was opened outside the app

#### Scenario: The search attribution line of the About section opens its link
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "about-search-attribution"
- **THEN** the link "https://photon.komoot.io/" was opened outside the app

#### Scenario: The icon credit has no link
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "about-icons"
- **THEN** no link was opened
- **AND** "settings-page" is shown

#### Scenario: The map credits its data sources at launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** the text of "attribution" is "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA) Elevation: © Mapterhorn and its sources"

### Requirement: DATA-2 Elevation sources
Mapterhorn's elevation data comes, in the Alps, from the national terrain models (swisstopo, BEV, Bavaria, IGN, ARSO, Italian regions and provinces), with Copernicus GLO-30 elsewhere, listed in full at https://download.mapterhorn.com/attribution.json. The About section MUST link to Mapterhorn's attribution page, https://mapterhorn.com/attribution/, which covers that list.

#### Scenario: The About section links to Mapterhorn's attribution page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "about-elevation-attribution"
- **THEN** the link "https://mapterhorn.com/attribution/" was opened outside the app
- **AND** no request was sent to "download.mapterhorn.com"

### Requirement: DATA-3 Use of the servers: fixed sources
The map, the elevation data and the place search MUST each come from their one fixed source of Appendix A: OpenTopoMap tiles from `https://tile.opentopomap.org/{z}/{x}/{y}.png` (PNG, 256 px, tile zooms up to 17), Mapterhorn tiles from `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp` (lossless WebP, 512 px, Terrarium, zooms 10–14) and Photon at `https://photon.komoot.io/api/`. No other source SHALL be used, nor an online service for the elevation of single points.

#### Scenario: Map tiles come from OpenTopoMap in the fixed form
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"
- **AND** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent

#### Scenario: Elevation comes from Mapterhorn tiles of zooms 10 to 14
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** every request to "tiles.mapterhorn.com" matches "https://tiles.mapterhorn.com/<z>/<x>/<y>.webp"
- **AND** every elevation tile requested is of zoom 10 to 14
- **AND** the text of "details-altitude" is "Altitude 568 m"
- **AND** every request went to a server of NET-3

#### Scenario: The place search uses Photon's API
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "bachalpsee" into "search-field"
- **AND** the app settles
- **THEN** every request to "photon.komoot.io" matches "https://photon.komoot.io/api/?q=<text>&lat=<text>&lon=<text>&limit=10"
- **AND** the request "https://photon.komoot.io/api/?q=bachalpsee&lat=46.7&lon=7.9&limit=10" was sent
- **AND** every request went to a server of NET-3

### Requirement: DATA-3 Use of the servers: only what a feature needs
All requests to these servers MUST follow section 5 (NET-1 to NET-11). An implementation SHALL fetch only what a feature needs.

#### Scenario: No search request without a search text
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the app settles
- **AND** the user goes back
- **AND** the app settles
- **THEN** no request was sent to "photon.komoot.io"

#### Scenario: No overlay tiles while the overlay is off
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the elevation tile "12/2137/1445" was requested
- **AND** no elevation tile of zoom 14 was requested
- **AND** no elevation tile of zoom 13 was requested
- **AND** no elevation tile of zoom 11 was requested
- **AND** no elevation tile of zoom 10 was requested
