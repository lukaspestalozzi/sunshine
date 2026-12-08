# offline-regions Specification

## Purpose

Kept tiles and downloadable offline regions in the apps (spec/SPEC.md 3.8).

## Requirements

### Requirement: OFF-1 Kept tiles (apps only)
Every map and elevation tile the apps fetch for the map, the altitude, the horizon or the overlay MUST be kept in persistent storage (STORE-1), used without a request while fresh (NET-7) and used without network. Kept tiles that no region uses SHALL be browsed tiles. A tile that cannot be written for lack of space SHALL be used without being kept (STORE-7). Web: none of section 3.8 applies (WEB-3, STORE-6).

#### Scenario: Fetched map and elevation tiles are kept
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the map tile "13/4274/2891" is stored
- **AND** the elevation tile "12/2137/1445" is stored

#### Scenario: Fresh kept tiles are used without a request
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 60.0 s ago with the headers "Cache-Control: max-age=604800"
- **AND** the elevation tile "12/2137/1445" is stored, received 60.0 s ago with the headers "Cache-Control: max-age=604800"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was not sent
- **AND** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was not sent

#### Scenario: Kept tiles are used without network
- **PLATFORMS** @android @ios
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the user closes the app
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the pixel at 50, 500 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the text of "details-altitude" is "Altitude 500 m"

#### Scenario: A tile that cannot be written is used without being kept
- **PLATFORMS** @android @ios
- **GIVEN** the device's storage is full
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"
- **AND** the elevation tile "12/2137/1445" is not stored

#### Scenario: On the website no tile is kept by the app and there is no Offline page
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown
- **AND** "settings-offline-maps" is not shown
- **AND** "setting-browsed-limit" is not shown
- **AND** "clear-browsed-button" is not shown

### Requirement: OFF-1 Kept tiles (apps only): unpublished elevation tiles
An elevation tile answered with HTTP 404 MUST be kept as a record that it is not published (apps only). Offline, the next coarser published zoom MUST then be used there, as online (ELEV-4).

#### Scenario: A 404 is kept as a record of an unpublished tile
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "14/8549/5783" is answered with status 404
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the elevation tile "14/8549/5783" is stored as not published

#### Scenario: Offline the coarser zoom replaces a tile recorded as not published
- **PLATFORMS** @android @ios
- **GIVEN** every elevation tile of zoom 14 is answered with status 404
- **AND** the stored setting "Details" is "expanded"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the user closes the app
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is not "Sunshine unknown"
- **AND** the text of "sunshine-headline" is not "Sunshine …"
- **AND** the state badge shows the state "sun"

### Requirement: OFF-4 Offline maps entry (apps only)
The apps' Settings page MUST show as its first entry, above the `Display` section and without a section heading, the link entry `Offline maps` with the line `Download areas to use without a connection` (UI-27). Tapping it MUST open the Offline page. The map screen SHALL have no Offline button.

#### Scenario: The Offline maps entry opens the Offline page
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "settings-offline-maps" is "Offline maps Download areas to use without a connection"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** "offline-page" is shown
- **AND** the text of "offline-title" is "Offline maps"

#### Scenario: The website has no Offline maps entry
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-offline-maps" is not shown
- **AND** "settings-section-display" is shown

### Requirement: OFF-5 Offline page (apps only)
The Offline page MUST show, in this order: the button `Download visible area`; one line below it with the estimate (OFF-8), the reason the area cannot be downloaded (OFF-7) or `Added to the list below.` (OFF-12); the heading `Regions`; the region entries, or `No offline regions yet`; the storage lines and the limit sentence (OFF-22). Leaving the page (UI-2) MUST NOT stop or pause a download.

#### Scenario: The Offline page of a fresh install
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "download-button" is "Download visible area"
- **AND** the text of "download-info" is "0.2 × 0.3 km, 25 map tiles and 192 elevation tiles, about 1 min"
- **AND** the text of "regions-heading" is "Regions"
- **AND** the text of "no-regions" is "No offline regions yet"
- **AND** the text of "storage-map" is "Map tiles: 0 MiB"
- **AND** the text of "storage-elevation" is "Elevation tiles: 0 MiB"
- **AND** the text of "storage-limit-note" is "Browsed tiles are kept up to 512 MiB each for map and elevation; the least recently used are removed first."
- **AND** the screen reader reads the children of "offline-page" in the order "offline-back, offline-title, download-button, download-info, regions-heading, no-regions, storage-map, storage-elevation, storage-limit-note"

#### Scenario: Leaving the Offline page does not stop a download
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the user goes back
- **AND** the user goes back
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

### Requirement: OFF-6 The area to download (apps only)
The area of a download MUST be the page's area (UI-4), as the latitude and longitude rectangle of DOM-13. It SHALL be taken again each time the Offline page is opened and MUST NOT change while the page is shown.

#### Scenario: The area is the visible area when the Settings page was opened, also after a rotation
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** the text of "download-info" is "10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles, about 25 min"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "download-info" is "10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles, about 25 min"

#### Scenario: The area is taken again when the page is opened again
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user goes back
- **AND** the user goes back
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 17
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "download-info" is "0.2 × 0.3 km, 25 map tiles and 192 elevation tiles, about 1 min"

### Requirement: OFF-7 Areas that cannot be downloaded (apps only)
With W the width in pt, z the map zoom and λc the centre's longitude of the page's area, the page MUST decide in this order: z below 11 disables `Download visible area` with the line `Zoom in to map zoom 11 or more to download an area`; else an area across the 180° meridian (λc − h < −180° or λc + h > 180°, h = (W / 2) / (512 · 2^z) · 360°) disables it with `Areas across the 180° meridian cannot be downloaded`; otherwise it SHALL be enabled with the estimate.

#### Scenario: Below map zoom 11 the area cannot be downloaded
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 10.9
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is disabled
- **AND** the text of "download-info" is "Zoom in to map zoom 11 or more to download an area"

#### Scenario: At map zoom 11 the area can be downloaded
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is enabled

#### Scenario: An area across the 180° meridian in the east cannot be downloaded
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.0, 179.95 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is disabled
- **AND** the text of "download-info" is "Areas across the 180° meridian cannot be downloaded"

#### Scenario: An area across the 180° meridian in the west cannot be downloaded
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.0, -179.95 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is disabled
- **AND** the text of "download-info" is "Areas across the 180° meridian cannot be downloaded"

#### Scenario: An area that ends just short of the 180° meridian can be downloaded
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.0, 179.9 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is enabled
- **AND** the text of "download-info" is "10.6 × 22.5 km, 7384 map tiles and 319 elevation tiles, about 25 min"

#### Scenario: The zoom is decided before the 180° meridian
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.0, 179.95 at zoom 10
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is disabled
- **AND** the text of "download-info" is "Zoom in to map zoom 11 or more to download an area"

### Requirement: OFF-8 Download estimate (apps only)
For an area that can be downloaded, the line below the button MUST read `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`: w = (east − west) · 111.19 km · cos((south + north) / 2) and h = (north − south) · 111.19 km, each with one decimal rounded half up; m and d the region's map and elevation tiles (OFF-9, OFF-10), stored or not; t the larger of m and d divided by 5 requests per second, in minutes, rounded up.

#### Scenario: The estimate of a 400 × 850 pt view at zoom 11 around Lauterbrunnen
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "download-info" is "10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles, about 25 min"

#### Scenario: The estimate counts stored tiles and rounds the minutes up
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "download-info" is "0.2 × 0.3 km, 25 map tiles and 192 elevation tiles, about 1 min"

### Requirement: OFF-9 Region contents: map tiles (apps only)
A region MUST contain every OpenTopoMap tile at tile zooms 6 to 17 that intersects the area's rectangle: at tile zoom n, the columns and rows from the tile of the north-west corner to that of the south-east corner, inclusive, latitudes clamped to DOM-2 and columns and rows to 0 … 2^n − 1. The tiles actually downloaded MAY differ in number by ±2 % for tiles touching the area's edges.

#### Scenario: A download fetches the region's map tiles of zooms 6 to 17
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/6/33/22.png" was sent
- **AND** the request "https://tile.opentopomap.org/7/66/45.png" was sent
- **AND** the request "https://tile.opentopomap.org/8/133/90.png" was sent
- **AND** the request "https://tile.opentopomap.org/16/34207/23158.png" was sent
- **AND** the request "https://tile.opentopomap.org/16/34208/23159.png" was sent
- **AND** the map tile "17/68415/46316" is stored
- **AND** the map tile "17/68416/46318" is stored
- **AND** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"

### Requirement: OFF-10 Region contents: elevation tiles (apps only)
A region MUST contain every Mapterhorn tile that intersects the area's rectangle extended on every side by the margin of its zoom: 1.5 km at zooms 14 and 13, 6 km at 12, 25 km at 11 and 150 km at 10. The latitudes SHALL be extended by m / 111.19 km degrees, clamped to DOM-2, then the longitudes by m / (111.19 km · cos φ) degrees, clamped to ±180°, with φ the extended rectangle's latitude farthest from the equator; tiles counted as in OFF-9.

#### Scenario: A download fetches the elevation tiles within the margins of each zoom
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the elevation tile "10/528/356" was requested
- **AND** the elevation tile "10/540/367" was requested
- **AND** the elevation tile "10/527/356" was not requested
- **AND** the elevation tile "10/528/355" was not requested
- **AND** the elevation tile "10/541/367" was not requested
- **AND** the elevation tile "10/540/368" was not requested
- **AND** the elevation tile "11/1067/721" was requested
- **AND** the elevation tile "11/1066/721" was not requested
- **AND** the elevation tile "13/4275/2894" was requested
- **AND** the elevation tile "13/4276/2895" was requested
- **AND** the elevation tile "14/8551/5788" was requested
- **AND** the elevation tile "14/8552/5790" was requested
- **AND** the elevation tile "14/8553/5789" was not requested
- **AND** every elevation tile requested is of zoom 10 to 14

### Requirement: OFF-11 Complete region (apps only)
A region MUST count as complete when every one of its map and elevation tiles is stored or known not to be published (HTTP 404, NET-9). A region MUST NOT be shown or used as complete while any of its tiles could not be obtained for another reason.

#### Scenario: A tile that failed keeps the region incomplete until it is obtained
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the elevation tile "10/528/356" is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "Downloading 99 %"
- **WHEN** the elevation tile "10/528/356" is served as a flat tile at 500.0 m
- **AND** the clock advances by 300.0 s
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: A tile answered with 404 counts as obtained
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the elevation tile "10/528/356" is answered with status 404
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"
- **AND** the elevation tile "10/528/356" is stored as not published

### Requirement: OFF-12 Starting a download (apps only)
Tapping the enabled `Download visible area` MUST add a region for the area to the top of the list and start its download; the button MUST then be disabled with the line `Added to the list below.` until the page is opened again. Only one region SHALL download at a time, in the order added. A stored tile MUST become part of the region without a request, whatever its age. Apart from OFF-7 the area's size MUST NOT be limited, and a download MUST start without checking the free storage.

#### Scenario: Tapping the button adds a region and disables the button until the page is opened again
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the server "tile.opentopomap.org" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** "download-button" is disabled
- **AND** the text of "download-info" is "Added to the list below."
- **AND** "region-1" is shown
- **AND** "no-regions" is not shown
- **WHEN** the user goes back
- **AND** the user taps "settings-offline-maps"
- **THEN** "download-button" is enabled
- **AND** the text of "download-info" is "0.2 × 0.3 km, 25 map tiles and 192 elevation tiles, about 1 min"
- **WHEN** the user taps "download-button"
- **THEN** 2 entries "region" are shown

#### Scenario: A region added while another downloads waits for it
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the server "tile.opentopomap.org" answers every request after 30.0 s
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the user goes back
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "Waiting"
- **AND** the text of "region-2-status" contains "Downloading"

#### Scenario: A stored tile becomes part of the region without a request, whatever its age
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the map tile "6/33/22" is stored, received 2000000.0 s ago with the headers "Cache-Control: max-age=60"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/6/33/22.png" was not sent
- **AND** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: A download starts without checking the free storage
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the device's storage is low
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** "region-1" is shown
- **AND** the text of "region-1-status" contains "· waiting for storage"

#### Scenario: A large area is not limited
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the server "tile.opentopomap.org" answers every request after 30.0 s
- **AND** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** "region-1" is shown
- **AND** the text of "region-1-status" contains "Downloading"

### Requirement: OFF-14 Background download (apps only)
A region download MUST continue while the app is in the background or the screen is off (iOS: as far as the platform allows, IOS-5) and MUST use any network, mobile data included, without asking. On Android a silent notification MUST show `Downloading offline map`, the progress `<p> %` and a bar while it runs and disappear when no region is left; its permission SHALL be asked at a download's start, and a refusal MUST NOT stop the download. The iOS app shows no notification.

#### Scenario: Android asks for the notification permission and shows the download's progress
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the server "tile.opentopomap.org" answers every request after 30.0 s
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the notification dialog was shown
- **AND** the download notification shows the title "Downloading offline map" and the progress "0 %"
- **AND** the text of "region-1-status" is "Downloading 0 %"
- **WHEN** the server "tile.opentopomap.org" answers normally again
- **AND** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** no download notification is shown
- **AND** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: Android downloads without a notification after the permission is refused
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "refused"
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the notification dialog was shown
- **AND** the text of "region-1-status" contains "Downloading"
- **AND** no download notification is shown
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: The iOS app neither asks for a notification permission nor shows a notification
- **PLATFORMS** @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the notification dialog was not shown
- **AND** no download notification is shown
- **AND** the text of "region-1-status" contains "Downloading"

#### Scenario: Android keeps downloading while the app is in the background
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app goes to the background
- **AND** the app settles
- **THEN** the elevation tile "10/528/356" was requested
- **AND** the elevation tile "10/540/367" was requested
- **AND** no download notification is shown

#### Scenario: A download started before going to the background is complete on return
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app goes to the background
- **AND** the app settles
- **AND** the app returns to the foreground
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: Manual check: on Android the download runs on mobile data, silently, with the screen off
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Wi-Fi switched off, mobile data on, the notification permission granted to Sunshine and the phone's sound on, and the map at Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 13
- **WHEN** the person opens Settings, `Offline maps`, taps `Download visible area`, turns the screen off for 2 minutes and then turns it on and pulls down the notification shade
- **THEN** no dialog asked about mobile data, the phone made no sound while the progress changed, the notification `Downloading offline map` shows a higher progress than when the screen was turned off (or has disappeared because the region is complete), and the Offline page shows the region's progress or its completed status line

#### Scenario: Manual check: on iOS the download runs on mobile data without asking
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with Wi-Fi switched off and mobile data on, and the map at Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 13
- **WHEN** the person opens Settings, `Offline maps` and taps `Download visible area`, leaves the app for 2 minutes and returns to the Offline page
- **THEN** no dialog asked about mobile data or notifications, no notification of Sunshine appeared, and the region's status line shows a higher `Downloading <p> %` than at the start, or its completed status line

### Requirement: OFF-15 Progress (apps only)
A region's progress MUST be the number of its tiles that are stored or known missing, divided by the number of its map and elevation tiles together, in percent, rounded down; 0 % before the number of tiles is known. It MUST show 100 % only when the region is complete. The region list and the notification SHALL show the same progress.

#### Scenario: One unobtained tile of 217 keeps the progress at 99 %
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the elevation tile "10/540/367" is answered with status 503
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "Downloading 99 %"

#### Scenario: The notification shows the same progress as the list
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the elevation tile "10/540/367" is answered with status 503
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "Downloading 99 %"
- **AND** the download notification shows the title "Downloading offline map" and the progress "99 %"

### Requirement: OFF-16 Interrupted download (apps only)
A download interrupted by the device going offline, by low device storage (STORE-4, IOS-6), by the end of the app's process or by a device restart MUST resume by itself, without user action, once the device is online and the storage is no longer low (iOS: at the latest at the next foreground, IOS-5). Tiles already stored MUST NOT be fetched again. A tile failing other than with HTTP 404 MUST be tried again later (NET-10) and keeps the region incomplete.

#### Scenario: A download interrupted by going offline resumes when the network returns
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tile.opentopomap.org" answers every request after 30.0 s
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **WHEN** the device is offline
- **AND** the app settles
- **THEN** the text of "region-1-status" contains "Incomplete ("
- **AND** the text of "region-1-status" contains "· waiting for network"
- **WHEN** the server "tile.opentopomap.org" answers normally again
- **AND** the device is online
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"
- **AND** the request "https://tiles.mapterhorn.com/10/528/356.webp" was sent 1 times

#### Scenario: A download paused by low storage resumes when the storage is no longer low
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the device's storage is low
- **AND** the app settles
- **THEN** the text of "region-1-status" contains "· waiting for storage"
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the device's storage is no longer low
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: On Android a download resumes by itself after the app's process ended
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the app's process ends
- **AND** the recorded requests are cleared
- **AND** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** the elevation tile "10/528/356" was requested
- **AND** the elevation tile "10/540/367" was requested
- **WHEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: On iOS a download resumes at the latest when the app is next in the foreground
- **PLATFORMS** @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the app's process ends
- **AND** the server "tiles.mapterhorn.com" answers normally again
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: Manual check: a download resumes after a device restart
- **PLATFORMS** @android @ios
- **GIVEN** the platform's reference device online, with the map at Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 12, and a download of the visible area started on the Offline page and showing `Downloading` below 50 %
- **WHEN** the person restarts the device, waits 5 minutes after unlocking it without opening Sunshine (Android), then opens Sunshine, Settings, `Offline maps`
- **THEN** on Android the region's status already shows a higher progress than before the restart, or its completed status line, without Sunshine having been opened; on iOS the download resumes once Sunshine is opened and the region reaches its completed status line; in both cases the storage lines grow only by the region's tiles that were missing before the restart

### Requirement: OFF-17 Region list (apps only)
The Offline page MUST list the regions newest first, by when they were added. Each entry MUST show the region's name, its status line (OFF-18) and a delete button with the accessible name `Delete region`. The name SHALL be the coordinates of the map centre when the Settings page was opened (UI-4), not the middle of the area's rectangle, in the `Coordinates` format, following a change of that setting.

#### Scenario: The name is the map centre in the decimal format, with a delete button
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the server "tile.opentopomap.org" answers every request after 30.0 s
- **AND** the window is 400 × 850 pt
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** the text of "region-1-name" is "46.5935° N, 7.9091° E"
- **AND** the accessible name of "region-1-delete" is "Delete region"

#### Scenario: The name follows a change of the coordinate format
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the user goes back
- **WHEN** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "region-1-name" is "2'636'053, 1'160'356"

#### Scenario: The newest region is listed first
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the user goes back
- **AND** the user goes back
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 17
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **THEN** 2 entries "region" are shown
- **AND** the text of "region-1-name" is "46.6863° N, 7.8632° E"
- **AND** the text of "region-2-name" is "46.5935° N, 7.9091° E"

### Requirement: OFF-18 Region status lines (apps only)
A region's status line MUST read, updating while shown: `<date> · <size> MiB` when complete, the date the download completed in the device's zone as `yyyy-MM-dd` and the size of all its tiles, shared ones in full (STORE-3); `Downloading <p> %` while downloading; `Waiting` while waiting for another region; for the next region, `Incomplete (<p> %) · waiting for network` while offline and `Incomplete (<p> %) · waiting for storage` while storage is low.

#### Scenario: The status line of a complete region names the day the download completed
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 23:59:50"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-22 · 0 MiB"

#### Scenario: The status line updates while the page is shown
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" contains "Downloading"
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: A region added while offline waits for the network before it starts
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-1-status" is "Incomplete (0 %) · waiting for network"

#### Scenario: The next region waits for storage while the storage is low
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the device's storage is low
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the user goes back
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **THEN** the text of "region-2-status" contains "Incomplete ("
- **AND** the text of "region-2-status" contains "· waiting for storage"
- **AND** the text of "region-1-status" is "Waiting"

#### Scenario: Manual check: the size of a complete region counts every tile in full
- **PLATFORMS** @android @ios
- **GIVEN** the platform's reference device online with no region and browsed tiles cleared with `Clear browsed tiles`, the map at Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 13
- **WHEN** the person downloads the visible area twice from the Offline page, waits until both regions show their completed status line, and notes `Map tiles: <n> MiB` and `Elevation tiles: <n> MiB`
- **THEN** both regions show the same `<date> · <size> MiB` with today's date, and each size equals, within 1 MiB, the sum of the two storage lines, although the two regions share every tile

### Requirement: OFF-19 Delete a region (apps only)
Tapping a region's delete button MUST open a confirmation reading `Delete the offline region <name>?` with the buttons `Delete` and `Cancel`; `Cancel`, a tap outside and back MUST leave the region unchanged. `Delete` MUST remove the region from the list in the next frame and stop its download; no further request SHALL be made for it, and the next waiting region then starts. A deletion interrupted by the end of the app's process MUST be completed at the next start.

#### Scenario: The confirmation names the region and Cancel keeps it
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the user taps "region-1-delete"
- **THEN** the text of "delete-dialog-text" is "Delete the offline region 46.5935° N, 7.9091° E?"
- **AND** the text of "delete-dialog-confirm" is "Delete"
- **AND** the text of "delete-dialog-cancel" is "Cancel"
- **WHEN** the user taps "delete-dialog-cancel"
- **THEN** "delete-dialog" is not shown
- **AND** "region-1" is shown

#### Scenario: A tap outside and back keep the region
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the user taps "region-1-delete"
- **AND** the user taps outside the dialog
- **THEN** "delete-dialog" is not shown
- **AND** "region-1" is shown
- **WHEN** the user taps "region-1-delete"
- **AND** the user goes back
- **THEN** "delete-dialog" is not shown
- **AND** "region-1" is shown
- **AND** "offline-page" is shown

#### Scenario: Delete removes the region at once and stops its download
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the user taps "region-1-delete"
- **AND** the user taps "delete-dialog-confirm"
- **THEN** "region-1" is not shown
- **AND** the text of "no-regions" is "No offline regions yet"
- **WHEN** the recorded requests are cleared
- **AND** the clock advances by 60.0 s
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com"
- **AND** no request was sent to "tile.opentopomap.org"

#### Scenario: Deleting the downloading region starts the next waiting one
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the user goes back
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **AND** the text of "region-1-status" is "Waiting"
- **WHEN** the user taps "region-2-delete"
- **AND** the user taps "delete-dialog-confirm"
- **AND** the app settles
- **THEN** 1 entries "region" are shown
- **AND** the text of "region-1-status" contains "Downloading"

#### Scenario: A deletion interrupted by the end of the process is completed at the next start
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **WHEN** the user taps "region-1-delete"
- **AND** the user taps "delete-dialog-confirm"
- **AND** the app's process ends
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the app settles
- **THEN** "region-1" is not shown
- **AND** the text of "no-regions" is "No offline regions yet"

### Requirement: OFF-20 Shared tiles survive (apps only)
Deleting a region MUST NOT remove any tile that another region uses; such tiles SHALL stay in that region. The deleted region's other tiles MUST become browsed tiles with their last use unchanged, which the browsed limit then trims, least recently used first (STORE-2).

#### Scenario: Tiles shared with another region stay in it
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the user goes back
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **WHEN** the user taps "region-1-delete"
- **AND** the user taps "delete-dialog-confirm"
- **AND** the user goes back
- **AND** the app settles
- **AND** the user taps "clear-browsed-button"
- **AND** the app settles
- **THEN** the elevation tile "10/528/356" is stored
- **AND** the map tile "6/33/22" is stored
- **WHEN** the user taps "settings-offline-maps"
- **THEN** the text of "region-1-status" is "2025-12-21 · 0 MiB"

#### Scenario: The tiles of a deleted region become browsed tiles
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **WHEN** the user taps "region-1-delete"
- **AND** the user taps "delete-dialog-confirm"
- **AND** the app settles
- **THEN** the elevation tile "10/528/356" is stored
- **WHEN** the user goes back
- **AND** the app settles
- **AND** the user taps "clear-browsed-button"
- **AND** the app settles
- **THEN** the elevation tile "10/528/356" is not stored
- **AND** the map tile "6/33/22" is not stored

### Requirement: OFF-21 Freshness of stored tiles (apps only)
A stored tile or 404 record, browsed or of a region, MUST be used and revalidated as NET-7 specifies. A changed tile (HTTP 200) MUST replace the stored one and keep its region memberships. Without network, or when the revalidation fails for any reason, the stored tile or record MUST be used whatever its age.

#### Scenario: An expired tile is used when its revalidation fails
- **PLATFORMS** @android @ios
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the clock advances by 691200.0 s
- **AND** the server "tiles.mapterhorn.com" answers every request with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent
- **AND** the text of "details-altitude" is "Altitude 568 m"

#### Scenario: An expired tile is used without network
- **PLATFORMS** @android @ios
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the clock advances by 691200.0 s
- **AND** the device is offline
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 568 m"
- **AND** the text of "sunshine-headline" is not "Sunshine unknown"

#### Scenario: A changed tile replaces the stored one
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "12/2137/1445" is stored, received 700000.0 s ago with the headers "Cache-Control: max-age=604800; ETag: \"v1\""
- **AND** the elevation tile "12/2137/1445" is served as a flat tile at 1500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" carried the header "If-None-Match: \"v1\""
- **AND** the text of "details-altitude" is "Altitude 1500 m"
- **WHEN** the user closes the app
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 1500 m"

### Requirement: OFF-22 Storage usage (apps only)
The Offline page MUST show the size of all stored tiles, regions and browsed together, per kind, as `Map tiles: <n> MiB` and `Elevation tiles: <n> MiB` (STORE-3), measured again each time the page is shown; a removal of tiles MUST show in its kind's number within 10 s (±1 MiB). Below them it MUST show `Browsed tiles are kept up to <n> MiB each for map and elevation; the least recently used are removed first.`, with the chosen `Browsed tiles limit`.

#### Scenario: The storage lines show the stored tiles per kind
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-LAU-O" are stored on the device
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" is "Elevation tiles: 37 MiB"
- **AND** the text of "storage-map" is "Map tiles: 0 MiB"

#### Scenario: The limit sentence names the chosen limit
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Browsed tiles limit" is "1024 MiB"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-limit-note" is "Browsed tiles are kept up to 1024 MiB each for map and elevation; the least recently used are removed first."

#### Scenario: A removal shows in the storage lines within 10 s
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the text of "storage-elevation" is "Elevation tiles: 27 MiB"
- **AND** the user goes back
- **AND** the app settles
- **WHEN** the user taps "clear-browsed-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "storage-elevation" becomes "Elevation tiles: 0 MiB" within 10.0 s

### Requirement: OFF-23 Offline use of a region (apps only)
Without network, inside the area of a complete region, the app MUST work as online: the map MUST show no blank tile at map zooms 5 to 17; the altitude MUST be known wherever it is known online; horizon profiles MUST be complete wherever they are complete online; and the overlay MUST show the same state for every cell as online, at map zoom 11 or more.

#### Scenario: Inside a complete region the app works offline as online
- **PLATFORMS** @android @ios
- **GIVEN** every map tile is served as a plain white tile
- **AND** the notification dialog will be answered with "allowed"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **AND** the text of "region-1-status" is "2025-12-21 · 0 MiB"
- **AND** the user closes the app
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"
- **AND** the text of "sunshine-headline" is not "Sunshine unknown"
- **AND** the pixel at 50, 500 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the overlay is drawn "sun" at 150 pt right and 75 pt down from the crosshair
- **AND** "overlay-notice" is not shown
- **WHEN** the user taps "overlay-option-off"
- **AND** the map is centred on 46.5935, 7.9091 at zoom 11
- **AND** the app settles
- **THEN** the pixel at 170, 425 pt has the colour "#FFFFFF" within 2 per channel
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 5
- **AND** the app settles
- **THEN** the pixel at 170, 425 pt has the colour "#FFFFFF" within 2 per channel

### Requirement: OFF-24 Clear browsed tiles (apps only)
The button `Clear browsed tiles` in the Settings page's Storage section MUST remove, without asking for confirmation, every browsed map and elevation tile, including the records of unpublished browsed elevation tiles, and MUST keep region tiles. The line below it MUST then read `Browsed tiles cleared`, or `Browsed tiles could not be cleared` when some could not be removed; the others are removed all the same and stay removed.

#### Scenario: Clearing removes the browsed tiles
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the app settles
- **WHEN** the user taps "clear-browsed-button"
- **AND** the app settles
- **THEN** the text of "clear-browsed-message" is "Browsed tiles cleared"
- **AND** "choice-dialog" is not shown
- **AND** "delete-dialog" is not shown
- **AND** the elevation tile "14/8549/5783" is not stored
- **AND** the elevation tile "12/2137/1445" is not stored
- **AND** the map tile "13/4274/2891" is not stored

#### Scenario: Clearing removes the records of unpublished browsed tiles
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "14/8549/5783" is answered with status 404
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the elevation tile "14/8549/5783" is stored as not published
- **AND** the user taps "settings-button"
- **AND** the app settles
- **AND** the user taps "clear-browsed-button"
- **AND** the app settles
- **WHEN** the user closes the app
- **AND** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/14/8549/5783.webp" was sent 2 times

#### Scenario: Clearing keeps region tiles
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the app settles
- **AND** the user goes back
- **AND** the app settles
- **WHEN** the user taps "clear-browsed-button"
- **AND** the app settles
- **THEN** the text of "clear-browsed-message" is "Browsed tiles cleared"
- **AND** the elevation tile "10/528/356" is stored
- **AND** the map tile "6/33/22" is stored

#### Scenario: A tile that cannot be removed is reported and the other tiles stay removed
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tiles of the set "T-INT" are stored on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the stored elevation tile "14/8549/5783" cannot be removed
- **AND** the user taps "settings-button"
- **AND** the app settles
- **WHEN** the user taps "clear-browsed-button"
- **AND** the app settles
- **THEN** the text of "clear-browsed-message" is "Browsed tiles could not be cleared"
- **AND** the elevation tile "12/2137/1445" is not stored
- **AND** the map tile "13/4274/2891" is not stored
- **WHEN** the user closes the app
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **THEN** the elevation tile "12/2137/1445" is not stored

### Requirement: OFF-25 No clearing while regions download (apps only)
While any region is not complete (downloading, waiting or incomplete), `Clear browsed tiles` MUST be disabled and the line below it MUST read `Not available while a region is downloading`; the button SHALL be enabled once every region is complete, also while the page is shown. When the Settings page opens, until the regions' state is known, the button MUST be disabled without that line.

#### Scenario: Clearing is not available while a region downloads and becomes available when it completes
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the user goes back
- **AND** the app settles
- **THEN** "clear-browsed-button" is disabled
- **AND** the text of "clear-browsed-message" is "Not available while a region is downloading"
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** "clear-browsed-button" is enabled

#### Scenario: Clearing is not available while a region waits for the network
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the device is offline
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the user goes back
- **AND** the app settles
- **THEN** "clear-browsed-button" is disabled
- **AND** the text of "clear-browsed-message" is "Not available while a region is downloading"
