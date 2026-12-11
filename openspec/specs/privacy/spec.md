# privacy Specification

## Purpose

What the apps and the website reveal and keep: no tracking, analytics, advertising, third-party
crash reporting or accounts; requests that reveal only what their feature needs and never the
device's own position; local data that stays on the device and out of the platforms' backups.
Implements section 5.4 of spec/SPEC.md (PRIV-1 to PRIV-3).

## Requirements

### Requirement: PRIV-1 No tracking
The apps and the website MUST NOT contain analytics, advertising, crash reporting to third parties
or accounts. The servers they contact MUST be those of NET-3.

#### Scenario: A session through the map, the search and the settings contacts only the three servers
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- AND the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- AND the user goes back
- THEN no dialog is shown
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND exactly 1 search request has been sent

### Requirement: PRIV-2 What leaves the device
Requests MUST reveal only what their feature needs: a map or elevation tile request reveals the
tile; a search request sends the typed text and the rounded crosshair as its bias (SRCH-8). The
device's own position (3.9) MUST NOT be sent anywhere.

#### Scenario: The device's position is not sent, also when the map is centred on it
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.62° N, 7.97° E
- AND the user taps `#location-button`
- THEN the map centre is 46.62° N, 7.97° E
- WHEN the user searches for `eiger`
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.6&lon=8.0&limit=10` has been sent
- AND no request contained the coordinates of 46.62° N, 7.97° E
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`

#### Scenario: A position away from the crosshair is not sent with a search
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6512° N, 7.8325° E
- AND the user searches for `eiger`
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent
- AND no request contained the coordinates of 46.6512° N, 7.8325° E

### Requirement: PRIV-3 Local data
Settings, saved places and searches, stored tiles and regions MUST stay on the device; the app does
not synchronise or back them up.

#### Scenario: Saved places stay on the device across a restart of the app
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user goes back
- AND the app is closed
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND exactly 1 search request has been sent
- AND no request contained the coordinates of 46.5776321° N, 8.0054694° E

### Requirement: PRIV-3 Local data – website
Web: settings, saved places and searches MUST stay in the browser's storage for the website's
origin.

#### Scenario: The website keeps saved places and settings in the browser across a reload
@web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user goes back
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user reloads the page
- THEN the app has saved exactly 1 place titled `Eiger`
- AND `#coordinates-text` shows `2'632'<e>, 1'170'<n>` where:
  | placeholder | value            |
  | e           | any whole number |
  | n           | any whole number |
- AND exactly 1 search request has been sent
- AND no request contained the coordinates of 46.5776321° N, 8.0054694° E

### Requirement: PRIV-3 Local data – Android backups
Android: the app MUST exclude its settings, saved places and searches, stored tiles and regions from
the platform's backups and device transfers (Auto Backup).

#### Scenario: Manual check: the Android app's data is not restored from a backup or a device transfer
@android
- GIVEN an Android phone signed in to a Google account with backup switched on, on which the app has saved places, changed settings, browsed tiles and a complete region
- WHEN a backup of the phone is made and restored to a second phone, and the data is moved to a third phone by the platform's device transfer, and the app is installed and launched on each
- THEN on each new phone the app starts as a fresh install: no saved place, every setting at its default, no stored tile and no region

### Requirement: PRIV-3 Local data – iOS backups
iOS: the app MUST exclude its settings, saved places and searches, stored tiles and regions from the
platform's backups and device transfers (iCloud backup).

#### Scenario: Manual check: the iOS app's data is not restored from an iCloud backup or a device transfer
@ios
- GIVEN an iPhone with iCloud backup switched on, on which the app has saved places, changed settings, browsed tiles and a complete region
- WHEN an iCloud backup is made and restored to a second iPhone, and the data is moved to a third iPhone by Quick Start, and the app is launched on each
- THEN on each new iPhone the app starts as a fresh install: no saved place, every setting at its default, no stored tile and no region
