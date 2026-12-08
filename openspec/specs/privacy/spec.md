# privacy Specification

## Purpose

No tracking, only what a feature needs leaves the device, local data stays local (spec/SPEC.md 5.4).

## Requirements

### Requirement: PRIV-1 No tracking
The apps and the website MUST NOT contain analytics, advertising, crash reporting to third parties or accounts. The servers they contact SHALL be those of NET-3 only.

#### Scenario: A session with every feature contacts only the servers of NET-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the user taps "location-button"
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the user goes back
- **AND** the user taps "settings-button"
- **AND** the user goes back
- **AND** the app goes to the background
- **THEN** every request went to a server of NET-3

#### Scenario: Manual check: no tracking in the Android release build
- **PLATFORMS** @android
- **GIVEN** the release APK of the CI artifact is installed on the reference phone, which reaches the internet only through an intercepting proxy that logs every host
- **WHEN** the person launches Sunshine, pans and zooms the map, selects `Sun & shade`, searches `eiger`, opens Settings and About, then closes the app and launches it again after a forced stop
- **THEN** the proxy's log holds requests only to `tile.opentopomap.org`, `tiles.mapterhorn.com` and `photon.komoot.io`, and the app shows no sign-in, no advertisement and no consent dialog for analytics or crash reporting

#### Scenario: Manual check: no tracking in the iOS build
- **PLATFORMS** @ios
- **GIVEN** the device build of the CI artifact is installed on the reference iPhone, which reaches the internet only through an intercepting proxy that logs every host
- **WHEN** the person launches Sunshine, pans and zooms the map, selects `Sun & shade`, searches `eiger`, opens Settings and About, then closes the app from the app switcher and launches it again
- **THEN** the proxy's log holds requests only to `tile.opentopomap.org`, `tiles.mapterhorn.com` and `photon.komoot.io`, and the app shows no sign-in, no advertisement and no consent dialog for analytics or crash reporting

#### Scenario: Manual check: no tracking on the published website
- **PLATFORMS** @web
- **GIVEN** the website's static files are served from a host, and the person opens them in a current Chromium-based browser with its developer tools' network panel open and the cache disabled
- **WHEN** the person loads the page, pans and zooms the map, selects `Sun & shade`, searches `eiger`, opens Settings and About and reloads the page
- **THEN** the network panel lists requests only to the website's own origin, `tile.opentopomap.org`, `tiles.mapterhorn.com` and `photon.komoot.io`, and the page shows no sign-in, no advertisement and no cookie or analytics consent banner

### Requirement: PRIV-2 What leaves the device
Requests MUST reveal only what their feature needs: a map or elevation tile request reveals the tile; a search request sends the typed text and the rounded crosshair as its bias (SRCH-8). The device's own position (3.9) SHALL NOT be sent anywhere.

#### Scenario: A search sends the text and the rounded crosshair, never the device's position
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 15 m
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** no request contained the text "46.5935"
- **AND** no request contained the text "7.9091"
- **AND** no request contained the text "46.6863"
- **AND** no request contained the text "7.8632"

#### Scenario: A tile request reveals only the tile
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 15 m
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** every request to "tiles.mapterhorn.com" matches "https://tiles.mapterhorn.com/<z>/<x>/<y>.webp"
- **AND** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"
- **AND** no request contained the text "46.5935"

#### Scenario: Centring on the position sends no position
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 15 m
- **WHEN** the user taps "location-button"
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** no request contained the text "46.5935"
- **AND** no request contained the text "7.9091"
- **AND** every request went to a server of NET-3

### Requirement: PRIV-3 Local data
Settings, saved places and searches, stored tiles and regions MUST stay on the device (Web: in the browser's storage for the website's origin). The app SHALL NOT synchronise or back them up.

#### Scenario: Settings and saved places stay on the device
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **AND** the user goes back
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the user goes back
- **AND** the app goes to the background
- **THEN** the setting "Coordinates" is stored as "Swiss grid LV95"
- **AND** the saved place "N31664302" is stored
- **AND** 1 saved answers are stored
- **AND** every request went to a server of NET-3
- **AND** no request contained the text "Swiss grid"
- **AND** no request contained the text "N31664302"

#### Scenario: Manual check: Android sends nothing of Sunshine to a backup
- **PLATFORMS** @android
- **GIVEN** Sunshine is installed on the reference phone with a setting changed and a search made, and the phone's backup to the Google account is switched on
- **WHEN** the person runs `adb shell bmgr backupnow com.sunshine.app` and reads its output
- **THEN** the output reports that Sunshine took no part in the backup (not eligible or no data), so its settings, saved places, tiles and regions stayed on the device

#### Scenario: Manual check: iOS sends nothing of Sunshine to a backup
- **PLATFORMS** @ios
- **GIVEN** Sunshine is installed on the reference iPhone with a setting changed, a search made and some map browsed, and iCloud Backup is switched on
- **WHEN** the person runs a backup now (Settings, the account, iCloud, iCloud Backup, Back Up Now) and then opens the list of the backup's apps (Settings, the account, iCloud, Manage Account Storage, Backups, this iPhone)
- **THEN** Sunshine is not listed, or is listed with a backup size of zero, so its settings, saved places and tiles stayed on the device
