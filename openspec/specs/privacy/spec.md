# privacy Specification

## Purpose

The privacy of the user: no tracking, what a request reveals, and the data that stays on the device and out of the platform's backups. It implements section 5.4 of `spec/SPEC.md` (PRIVACY-1 to PRIVACY-3).

## Requirements

### Requirement: PRIVACY-1 No tracking
The app MUST contain no analytics, advertising, third-party crash reporting or accounts.

#### Scenario: Browsing, searching and opening the settings sends no cookie and no credentials
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND no request to `tile.opentopomap.org` carried the header `Cookie`
- AND no request to `tiles.mapterhorn.com` carried the header `Cookie`
- AND no request to `photon.komoot.io` carried the header `Cookie`
- AND no request to `tile.opentopomap.org` carried the header `Authorization`
- AND no request to `tiles.mapterhorn.com` carried the header `Authorization`
- AND no request to `photon.komoot.io` carried the header `Authorization`

### Requirement: PRIVACY-2 What leaves the device
A tile request reveals the tile; a search request reveals the typed text and the rounded map centre.
The device's position MUST never be sent anywhere.

#### Scenario: A tile request names only its tile
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND no request contained the coordinates of Interlaken

#### Scenario: A search request holds the typed text and the map centre rounded to 0.1°
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |
- AND no request contained the coordinates of Interlaken

#### Scenario: The device's position is in no request, also after the map moved to it
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Lauterbrunnen
- AND the user taps `#location-button`
- THEN the map centre is Lauterbrunnen
- WHEN the user searches for `eiger`
- THEN the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.6  |
  | lon   | 7.9   |
  | limit | 10    |
- AND no request contained the coordinates of Lauterbrunnen

### Requirement: PRIVACY-3 Local data
Settings, saved places, tiles and regions MUST stay on the device.

#### Scenario: No request holds a setting or a saved place
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `monch`
- THEN the app has saved exactly 1 place titled `Eiger`
- AND exactly 1 search request has been sent
- AND the first request for the search `monch` had the query parameters:
  | name  | value |
  | q     | monch |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`

#### Scenario: The website sends nothing to its own origin but requests for its files
@web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- THEN the app has saved exactly 1 place titled `Eiger`
- AND every request to the website's origin was for one of its built files

### Requirement: PRIVACY-3 Local data – backups
Apps: saved places, tiles and regions MUST be excluded from the platform's backups and device transfers; settings MUST follow the platform's backup.

#### Scenario: Saved places are left out of the device's backup and the settings are in it
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the saved places are not part of the device's backup
- AND the settings are part of the device's backup

#### Scenario: Tiles and regions are left out of the device's backup
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Lauterbrunnen at map zoom 12
- THEN the device has stored the map tile `13/4275/2894`
- AND the stored tiles are not part of the device's backup
- AND the offline regions are not part of the device's backup
