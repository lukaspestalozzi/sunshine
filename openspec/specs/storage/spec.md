# storage Specification

## Purpose

Persistent storage, its limits, units, low storage and the website's storage (spec/SPEC.md 5.2).

## Requirements

### Requirement: STORE-1 Persistent storage (apps only)
Kept tiles (OFF-1), regions, saved places, saved answers and the settings MUST be kept in the apps' persistent storage: across app restarts, app updates and device restarts, and not removed when the operating system or the user clears the app's cache. They MUST be removed only by the app's own rules (STORE-2, OFF-20, OFF-24, SRCH-29), or when the user deletes the app's data or uninstalls the app.

#### Scenario: Tiles, regions, saved places and settings are kept across a restart of the app
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-degrees-minutes-seconds"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **AND** the user goes back
- **AND** the user goes back
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the user closes the app
- **AND** the app is launched
- **AND** the app settles
- **THEN** the saved place "N31664302" is stored
- **AND** 1 saved answers are stored
- **AND** the setting "Coordinates" is stored as "Degrees, minutes, seconds"
- **AND** the elevation tile "10/528/356" is stored
- **AND** the elevation tile "12/2137/1447" is stored
- **AND** the map tile "17/68415/46316" is stored
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: Manual check: on Android kept data survives a cleared cache and a device restart
- **PLATFORMS** @android
- **GIVEN** Sunshine on the Android reference phone, online, with a complete region downloaded at Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 13, a search for `Eiger` done once, and `Coordinates` set to `Swiss grid LV95`
- **WHEN** the person opens the system settings, App info of Sunshine, Storage, taps Clear cache, restarts the phone, switches on flight mode and opens Sunshine
- **THEN** the map shows its tiles around Lauterbrunnen without blank areas, the search pill shows LV95 coordinates, the search page lists `Eiger` for the text `eig` as a saved place, and Settings, `Offline maps` lists the region with its completed status line and the same storage lines as before

#### Scenario: Manual check: on iOS kept data survives an app update and a device restart
- **PLATFORMS** @ios
- **GIVEN** Sunshine on the reference iPhone, online, with a complete region downloaded at Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 13, a search for `Eiger` done once, and `Coordinates` set to `Swiss grid LV95`
- **WHEN** the person installs a newer build of Sunshine over it, restarts the iPhone, switches on flight mode and opens Sunshine
- **THEN** the map shows its tiles around Lauterbrunnen without blank areas, the search pill shows LV95 coordinates, the search page lists `Eiger` for the text `eig` as a saved place, and Settings, `Offline maps` lists the region with its completed status line and the same storage lines as before

### Requirement: STORE-2 Limits and defaults (apps only)
Browsed map tiles and browsed elevation tiles MUST each be limited by `Browsed tiles limit` (SET-13), counted separately: when a newly stored browsed tile takes a total over its limit, the least recently used browsed tiles of that kind MUST be removed until it is within. Region tiles MUST NOT count towards a limit nor be removed while a region uses them. Lowering the limit MUST trim at once; raising it MUST NOT remove any tile. Saved places and answers SHALL have no limit.

#### Scenario: Lowering the limit removes the least recently used browsed elevation tiles
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-ELE" are stored on the device
- **AND** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the elevation tiles of the set "T-LAU" are stored on the device
- **AND** the elevation tiles of the set "T-GRI" are stored on the device
- **AND** the elevation tiles of the set "T-MUE" are stored on the device
- **AND** the elevation tiles of the set "T-KS" are stored on the device
- **AND** the elevation tiles of the set "T-VIG" are stored on the device
- **AND** the elevation tiles of the set "T-BRI" are stored on the device
- **AND** the elevation tiles of the set "T-VIC" are stored on the device
- **AND** the elevation tiles of the set "T-RAT" are stored on the device
- **AND** the elevation tiles of the set "T-RJU" are stored on the device
- **AND** the elevation tiles of the set "T-INT-O" are stored on the device
- **AND** the elevation tiles of the set "T-LAU-O" are stored on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the clock advances by 10.0 s
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the text of "storage-elevation" is "Elevation tiles: 130 MiB"
- **AND** the user goes back
- **WHEN** the user taps "setting-browsed-limit"
- **AND** the user taps "choice-option-128-mib"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" becomes "Elevation tiles: 128 MiB" within 10.0 s
- **AND** the elevation tile "14/8549/5783" is stored
- **AND** the elevation tile "12/2137/1445" is stored

#### Scenario: Raising the limit removes no tile
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-ELE" are stored on the device
- **AND** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the elevation tiles of the set "T-LAU" are stored on the device
- **AND** the elevation tiles of the set "T-GRI" are stored on the device
- **AND** the elevation tiles of the set "T-MUE" are stored on the device
- **AND** the elevation tiles of the set "T-KS" are stored on the device
- **AND** the elevation tiles of the set "T-VIG" are stored on the device
- **AND** the elevation tiles of the set "T-BRI" are stored on the device
- **AND** the elevation tiles of the set "T-VIC" are stored on the device
- **AND** the elevation tiles of the set "T-RAT" are stored on the device
- **AND** the elevation tiles of the set "T-RJU" are stored on the device
- **AND** the elevation tiles of the set "T-INT-O" are stored on the device
- **AND** the elevation tiles of the set "T-LAU-O" are stored on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-browsed-limit"
- **AND** the user taps "choice-option-2048-mib"
- **AND** the app settles
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" is "Elevation tiles: 130 MiB"

#### Scenario: A newly stored browsed tile over the limit removes the least recently used ones
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-ELE" are stored on the device
- **AND** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the elevation tiles of the set "T-LAU" are stored on the device
- **AND** the elevation tiles of the set "T-GRI" are stored on the device
- **AND** the elevation tiles of the set "T-MUE" are stored on the device
- **AND** the elevation tiles of the set "T-KS" are stored on the device
- **AND** the elevation tiles of the set "T-VIG" are stored on the device
- **AND** the elevation tiles of the set "T-BRI" are stored on the device
- **AND** the elevation tiles of the set "T-VIC" are stored on the device
- **AND** the elevation tiles of the set "T-RAT" are stored on the device
- **AND** the elevation tiles of the set "T-RJU" are stored on the device
- **AND** the elevation tiles of the set "T-INT-O" are stored on the device
- **AND** the elevation tiles of the set "T-LAU-O" are stored on the device
- **AND** the stored setting "Browsed tiles limit" is "128 MiB"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the clock advances by 10.0 s
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the map is centred on 46.0, 10.0 at zoom 12
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" becomes "Elevation tiles: 128 MiB" within 10.0 s
- **AND** the elevation tile "12/2137/1445" is stored

#### Scenario: Manual check: region tiles do not count towards the limit
- **PLATFORMS** @android @ios
- **GIVEN** the platform's reference device, online, `Browsed tiles limit` at `128 MiB`, browsed tiles cleared, and a complete region downloaded of the visible area at Interlaken, 46.6863° N, 7.8632° E, at map zoom 11, whose tiles make `Elevation tiles` read more than 128 MiB
- **WHEN** the person browses the map for 2 minutes around Grindelwald, 46.6242° N, 8.0414° E, at map zooms 12 to 14 with the overlay on, then opens Settings, `Offline maps`
- **THEN** the region still shows its completed status line; `Elevation tiles` is at most the region's elevation size plus 128 MiB; and with flight mode on, the map and the altitude at Interlaken work as online

### Requirement: STORE-3 Units
Sizes MUST be shown in whole MiB (1 048 576 bytes, DOM-31), rounded half up (DOM-33) and formatted as DOM-32 specifies, so that 183.4 MiB SHALL be shown as `183 MiB` and 183.5 MiB as `184 MiB`.

#### Scenario: 26.67 MiB of stored elevation tiles are shown as 27 MiB
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" is "Elevation tiles: 27 MiB"

#### Scenario: 25.34 MiB of stored elevation tiles are shown as 25 MiB
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-LAU" are stored on the device
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" is "Elevation tiles: 25 MiB"

### Requirement: STORE-4 Low device storage (apps only)
The device's storage MUST count as low by the platform's own low-storage condition (iOS: IOS-6). While it is low, region downloads MUST pause, and SHALL resume as OFF-16 specifies.

#### Scenario: Low storage pauses a download until it ends
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the device's storage is low
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" contains "· waiting for storage"
- **AND** the elevation tile "10/528/356" was not requested
- **WHEN** the device's storage is no longer low
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

### Requirement: STORE-5 Intact tiles (apps only)
A tile MUST be stored completely or not at all. When the app is ended or the device loses power while a tile is being written, the app MUST NOT use a partial tile afterwards; a tile whose data is gone SHALL count as not stored and be fetched again when needed.

#### Scenario: After the process ends during a download every stored tile is whole
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the clock advances by 10.0 s
- **WHEN** the app's process ends
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"
- **WHEN** the device is online
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: Manual check: tiles stay intact after a loss of power during a download
- **PLATFORMS** @android @ios
- **GIVEN** the platform's reference device, online, with a download of the visible area at Interlaken, 46.6863° N, 7.8632° E, at map zoom 12 running and showing `Downloading` below 50 %
- **WHEN** the person forces the device to power off (holding the buttons for a forced restart) while the download runs, starts the device, switches on flight mode, opens Sunshine at Interlaken and expands the details, then switches flight mode off and waits on the Offline page until the region completes
- **THEN** offline the map shows no garbled or partly drawn tile and the altitude is a number or `Altitude unknown`, never a wrong value such as a negative height; online the region reaches its completed status line, and at Interlaken the altitude reads `Altitude 568 m`

### Requirement: STORE-6 Website storage
Web: the website MUST keep no tiles, regions or tile limits of its own and SHALL give no offline guarantee. Tiles live only in the browser's HTTP cache, which honours the servers' caching headers and may be cleared at any time. The website MUST leave tile caching to that cache and MUST NOT bypass or defeat it: no cache-busting query parameters and no requests that skip the cache.

#### Scenario: The website offers no tile storage settings
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-offline-maps" is not shown
- **AND** "setting-browsed-limit" is not shown
- **AND** "setting-browsed-limit-note" is not shown
- **AND** "clear-browsed-button" is not shown
- **AND** "clear-browsed-message" is not shown

#### Scenario: The website requests tiles without cache-busting and without skipping the cache
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"
- **AND** every request to "tiles.mapterhorn.com" matches "https://tiles.mapterhorn.com/<z>/<x>/<y>.webp"
- **AND** no request to "tile.opentopomap.org" carried a header named "Cache-Control"
- **AND** no request to "tiles.mapterhorn.com" carried a header named "Cache-Control"
- **AND** no request to "tile.opentopomap.org" carried a header named "Pragma"
- **AND** no request to "tiles.mapterhorn.com" carried a header named "Pragma"

### Requirement: STORE-7 Storage full while browsing (apps only)
When a tile fetched while browsing cannot be stored for lack of space, the apps MUST use it for the map and the computations that need it, without keeping it. Nothing SHALL fail because of it and no notice is shown. The tile counts as not stored and is fetched again when needed again. Region downloads follow STORE-4 instead.

#### Scenario: A tile that cannot be stored is used, not kept, and fetched again at the next need
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** every map tile is served as a plain white tile
- **AND** the device's storage is full
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **AND** the pixel at 50, 500 pt has the colour "#FFFFFF" within 2 per channel
- **AND** "location-notice" is not shown
- **AND** the elevation tile "12/2137/1445" is not stored
- **AND** the map tile "13/4274/2891" is not stored
- **WHEN** the user closes the app
- **AND** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times
- **AND** the text of "details-altitude" is "Altitude 500 m"
