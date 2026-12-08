# network Specification

## Purpose

How requests are identified, limited, timed out, cached, revalidated and retried (spec/SPEC.md 5.1).

## Requirements

### Requirement: NET-1 App identification (apps only)
Every request of the apps to a tile server or to Photon MUST carry the User-Agent header `Sunshine/<version> (<platform>; <application id>)`, replacing any User-Agent a library would set: on Android `Sunshine/<versionName> (Android; com.sunshine.app)` with the version name of AND-2, on iOS `Sunshine/<version> (iOS; <bundle identifier>)` (IOS-2).

#### Scenario: The Android app identifies itself to every server
- **PLATFORMS** @android
- **GIVEN** the app's version name is "0.1.0"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** every request to "tile.opentopomap.org" carried the header "User-Agent: Sunshine/0.1.0 (Android; com.sunshine.app)"
- **AND** every request to "tiles.mapterhorn.com" carried the header "User-Agent: Sunshine/0.1.0 (Android; com.sunshine.app)"
- **AND** every request to "photon.komoot.io" carried the header "User-Agent: Sunshine/0.1.0 (Android; com.sunshine.app)"

#### Scenario: The iOS app identifies itself to every server
- **PLATFORMS** @ios
- **GIVEN** the app's version name is "0.1.0"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent
- **AND** every request to "tile.opentopomap.org" carried the header "User-Agent: Sunshine/0.1.0 (iOS; com.sunshine.app)"
- **AND** every request to "tiles.mapterhorn.com" carried the header "User-Agent: Sunshine/0.1.0 (iOS; com.sunshine.app)"
- **AND** every request to "photon.komoot.io" carried the header "User-Agent: Sunshine/0.1.0 (iOS; com.sunshine.app)"

### Requirement: NET-2 Website identification
The website MUST let the browser identify it by the `Referer` and `Origin` request headers, which name its origin, and MUST NOT suppress them, for example with a `no-referrer` policy on its pages or on requests to the servers of NET-3. It MUST NOT add custom request headers to tile or Photon requests, which would require a cross-origin preflight.

#### Scenario: The website's requests name its origin and need no preflight
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** every request to "tile.opentopomap.org" carried a header named "Referer"
- **AND** every request to "tiles.mapterhorn.com" carried a header named "Referer"
- **AND** every request to "photon.komoot.io" carried a header named "Referer"
- **AND** every request to "tiles.mapterhorn.com" carried a header named "Origin"
- **AND** every request to "photon.komoot.io" carried a header named "Origin"
- **AND** no preflight request was sent to "tile.opentopomap.org"
- **AND** no preflight request was sent to "tiles.mapterhorn.com"
- **AND** no preflight request was sent to "photon.komoot.io"

### Requirement: NET-3 Servers
The apps and the website MUST send requests only to `tile.opentopomap.org` (map tiles), `tiles.mapterhorn.com` (elevation tiles) and `photon.komoot.io` (place search), over HTTPS, in the forms of Appendix A and SRCH-8. The only exceptions SHALL be the website's own origin, for its own files, and links the user opens.

#### Scenario: Browsing, the overlay and a search reach only the three servers
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** every request went to a server of NET-3
- **AND** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"
- **AND** every request to "tiles.mapterhorn.com" matches "https://tiles.mapterhorn.com/<z>/<x>/<y>.webp"
- **AND** every request to "photon.komoot.io" matches "https://photon.komoot.io/api/?q=<text>&lat=<text>&lon=<text>&limit=10"

#### Scenario: A region download reaches only the two tile servers
- **PLATFORMS** @android @ios
- **GIVEN** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** every request went to a server of NET-3
- **AND** no request was sent to "photon.komoot.io"

### Requirement: NET-4 Requests only when needed
Elevation tiles MUST be requested only for a location the app evaluates (altitude, horizon, overlay) or, in the apps, for a region download; map tiles only for showing the map or a region download. In the apps a fresh stored tile (NET-7) MUST NOT be requested. A tile that several computations need at the same time MUST be requested once.

#### Scenario: A pan within the elevation tiles already loaded makes no elevation request
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user drags the map by 10 pt right and 0 pt down
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is not "Sunshine …"
- **AND** no request was sent to "tiles.mapterhorn.com"

#### Scenario: A tile that the altitude and the horizon both need is requested once
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 1 times

#### Scenario: No map tile is requested while a page covers the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "settings-button"
- **AND** the app settles
- **THEN** no request was sent to "tile.opentopomap.org"

### Requirement: NET-5 Concurrent requests and pacing per server
Requests in progress MUST NOT exceed: 20 per server for map tiles while browsing; 5 per server for elevation tiles for browsing, altitude, horizon and overlay; for region downloads (apps), per server at most 5 starts in any 1-second window and 2 in progress, in addition to browsing; 1 for Photon. Browsing requests MUST NOT wait for region requests. Web: the limits of WEB-22 apply on top.

#### Scenario: At most 20 map tile requests are in progress
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the server "tile.opentopomap.org" answers every request after 0.5 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 20 requests to "tile.opentopomap.org" were in progress at once
- **AND** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent

#### Scenario: At most 5 elevation tile requests are in progress
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 0.5 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** at most 5 requests to "tiles.mapterhorn.com" were in progress at once
- **AND** the text of "sunshine-headline" is not "Sunshine …"

#### Scenario: At most 1 Photon request is in progress
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request after 2.0 s
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eig" into "search-field"
- **AND** the clock advances by 0.5 s
- **AND** the user types "e"
- **AND** the clock advances by 0.5 s
- **AND** the user types "r"
- **AND** the clock advances by 3.0 s
- **AND** the app settles
- **THEN** at most 1 requests to "photon.komoot.io" were in progress at once
- **AND** the request "https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=8.2&limit=10" was sent

#### Scenario: A region download keeps at most 2 requests in progress per server
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tile.opentopomap.org" answers every request after 0.5 s
- **AND** the server "tiles.mapterhorn.com" answers every request after 0.5 s
- **AND** the recorded requests are cleared
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** at most 2 requests to "tile.opentopomap.org" were in progress at once
- **AND** at most 2 requests to "tiles.mapterhorn.com" were in progress at once

#### Scenario: A region download starts at most 5 requests per second per server
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the app settles
- **THEN** at most 5 requests to "tiles.mapterhorn.com" were started in any 1.0 s
- **AND** at most 5 requests to "tile.opentopomap.org" were started in any 1.0 s
- **AND** the elevation tile "10/528/356" was requested

#### Scenario: Browsing requests do not wait for region requests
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
- **AND** the user goes back
- **AND** the user goes back
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the elevation tile "12/2137/1445" was requested

### Requirement: NET-6 Timeouts
A request MUST count as failed (NET-9) when it exceeds its limit: a map tile with no connection within 10 s or no data for 10 s; an elevation tile with no connection within 10 s or no data for 20 s; Photon without a complete answer within 10 s. An elevation tile server that accepts the connection and sends nothing SHALL make the request fail, and the tile unavailable, after 20 s (±1 s).

#### Scenario: An elevation tile server that sends nothing makes the altitude unknown after 20 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" accepts every connection and sends nothing
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the clock advances by 19.0 s
- **THEN** the text of "details-altitude" is "Altitude …"
- **AND** the text of "details-altitude" becomes "Altitude unknown" within 2.0 s

#### Scenario: A Photon request without an answer fails after 10 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" accepts every connection and sends nothing
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the clock advances by 9.5 s
- **THEN** the text of "search-notice" is "Searching…"
- **AND** the text of "search-notice" becomes "Search unavailable · showing saved places" within 1.0 s

#### Scenario: A map tile server that sends nothing makes the request fail after 10 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tile.opentopomap.org" accepts every connection and sends nothing
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the clock advances by 9.5 s
- **AND** the user drags the map by 1 pt right and 0 pt down
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 1 times
- **WHEN** the clock advances by 1.0 s
- **AND** the user drags the map by 1 pt right and 0 pt down
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 2 times

### Requirement: NET-7 Caching and revalidation of tiles
The apps MUST decide the freshness of a stored tile, browsed or of a region, and of a stored 404, by the server's last caching headers for it: fresh for `Cache-Control: max-age`, else until `Expires`, else for 7 days. A fresh tile MUST be used without a request. An expired tile needed while connected MUST be revalidated with `If-None-Match` and the stored ETag when there is one (then without `If-Modified-Since`), else `If-Modified-Since` and the stored `Last-Modified`. Web: STORE-6.

#### Scenario: A tile is fresh for its max-age
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 30.0 s ago with the headers "Cache-Control: max-age=60"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was not sent

#### Scenario: A tile past its max-age is requested again
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 90.0 s ago with the headers "Cache-Control: max-age=60"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 1 times

#### Scenario: Without max-age a tile is fresh until Expires
- **PLATFORMS** @android @ios
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the map tile "13/4274/2891" is stored, received 3600.0 s ago with the headers "Expires: Sun, 21 Dec 2025 12:00:00 GMT"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was not sent

#### Scenario: A tile past its Expires is requested again
- **PLATFORMS** @android @ios
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the map tile "13/4274/2891" is stored, received 3600.0 s ago with the headers "Expires: Sun, 21 Dec 2025 10:30:00 GMT"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 1 times

#### Scenario: Without max-age and Expires a tile is fresh for 7 days
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "12/2137/1445" is stored, received 518400.0 s ago with the headers "ETag: \"v1\""
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was not sent

#### Scenario: After 7 days without caching headers a tile is revalidated with its ETag only
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "12/2137/1445" is stored, received 691200.0 s ago with the headers "ETag: \"v1\"; Last-Modified: Mon, 01 Dec 2025 00:00:00 GMT"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" carried the header "If-None-Match: \"v1\""
- **AND** no request to "tiles.mapterhorn.com" carried a header named "If-Modified-Since"

#### Scenario: Without an ETag an expired tile is revalidated with its Last-Modified
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 90.0 s ago with the headers "Cache-Control: max-age=60; Last-Modified: Mon, 01 Dec 2025 00:00:00 GMT"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" carried the header "If-Modified-Since: Mon, 01 Dec 2025 00:00:00 GMT"
- **AND** no request to "tile.opentopomap.org" carried a header named "If-None-Match"

#### Scenario: Web: the website leaves tile caching to the browser
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"
- **AND** every request to "tiles.mapterhorn.com" matches "https://tiles.mapterhorn.com/<z>/<x>/<y>.webp"
- **AND** no request to "tile.opentopomap.org" carried a header named "Cache-Control"
- **AND** no request to "tiles.mapterhorn.com" carried a header named "Cache-Control"

### Requirement: NET-7 Caching and revalidation of tiles: answers to a revalidation
On `304 Not Modified` the stored tile MUST be used and SHALL be fresh again by the new response's headers, a 304 without validators keeping the stored ones; on `200` the new tile MUST replace the stored one (OFF-21 keeps its region memberships). A tile with a stored validator MUST NOT be downloaded again unconditionally while browsing. Region downloads do not revalidate stored tiles (OFF-12).

#### Scenario: A 304 makes the stored tile fresh again by the new headers
- **PLATFORMS** @android @ios
- **GIVEN** every map tile is served as a plain white tile
- **AND** the map tile "13/4274/2891" is stored, received 90.0 s ago with the headers "Cache-Control: max-age=60; ETag: \"v1\""
- **AND** the server "tile.opentopomap.org" answers every conditional request with status 304
- **AND** the server "tile.opentopomap.org" adds the header "Cache-Control: max-age=3600" to every answer
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the request "https://tile.opentopomap.org/13/4274/2891.png" carried the header "If-None-Match: \"v1\""
- **WHEN** the user closes the app
- **AND** the clock advances by 600.0 s
- **AND** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 1 times
- **AND** the map tile "13/4274/2891" is stored

#### Scenario: A 304 without validators keeps the stored ETag
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 90.0 s ago with the headers "Cache-Control: max-age=60; ETag: \"v1\""
- **AND** the server "tile.opentopomap.org" answers every conditional request with status 304
- **AND** the server "tile.opentopomap.org" adds the header "Cache-Control: max-age=60" to every answer
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the request "https://tile.opentopomap.org/13/4274/2891.png" carried the header "If-None-Match: \"v1\""
- **WHEN** the user closes the app
- **AND** the clock advances by 120.0 s
- **AND** the recorded requests are cleared
- **AND** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 1 times
- **AND** the request "https://tile.opentopomap.org/13/4274/2891.png" carried the header "If-None-Match: \"v1\""

#### Scenario: A 200 to a revalidation replaces the stored tile
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "12/2137/1445" is stored, received 700000.0 s ago with the headers "Cache-Control: max-age=604800; ETag: \"v1\""
- **AND** the elevation tile "12/2137/1445" is served as a flat tile at 1500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" carried the header "If-None-Match: \"v1\""
- **AND** the text of "details-altitude" is "Altitude 1500 m"

### Requirement: NET-8 Photon answers
Photon sends no validators, so no conditional request MUST be sent to it. A saved answer for the same normalized text and the same rounded crosshair (SRCH-8) that arrived less than `Reuse searches for` ago MUST be used without a request, also beyond Photon's own `max-age` of 1 hour. While online, an older saved answer MUST be replaced by a new request.

#### Scenario: A saved answer two days old is used without a request
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547" received 2.0 days ago
- **AND** the device holds a saved answer for "eiger" around "46.8, 8.2" received 2.0 days ago, listing "N31664302"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** no request was sent to "photon.komoot.io"
- **AND** the text of "search-result-1-title" is "Eiger"

#### Scenario: A saved answer older than the reuse period is replaced by a request without validators
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds the saved place "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.57763; lon=8.00547" received 31.0 days ago
- **AND** the device holds a saved answer for "eiger" around "46.8, 8.2" received 31.0 days ago, listing "N31664302"
- **AND** the server "photon.komoot.io" adds the header "ETag: \"p1\"" to every answer
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=8.2&limit=10" was sent 1 times
- **AND** no request to "photon.komoot.io" carried a header named "If-None-Match"
- **AND** no request to "photon.komoot.io" carried a header named "If-Modified-Since"

### Requirement: NET-9 HTTP answers
Only HTTP 404 MUST mean "not published"; any other error status, such as 401, 403, 429 or 503, MUST NOT be recorded as missing. A 404 SHALL leave a map tile's area blank and be recorded for an elevation tile (the coarser zoom above 12, unknown at 12 and below); any other status, a timeout, a network error or an unreadable answer SHALL use a stored tile whatever its age, else blank or unknown; for Photon every error fails. A failed elevation tile MUST be requested again at its next need.

#### Scenario: A map tile answered with 404 leaves its area blank
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tile.opentopomap.org" answers every request with status 404
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the pixel at 50, 500 pt has the colour "#E1E6EB" within 2 per channel

#### Scenario: A 403 for an elevation tile is not taken as unpublished and is requested again at the next need
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "14/8549/5783" is answered with status 403
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "sunshine-headline" is "Sunshine unknown"
- **WHEN** the elevation tile "14/8549/5783" is served as a flat tile at 500.0 m
- **AND** the device is offline
- **AND** the device is online
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/14/8549/5783.webp" was sent 2 times
- **AND** the text of "sunshine-headline" is not "Sunshine unknown"

#### Scenario: A 503 for an elevation tile is not stored as unpublished
- **PLATFORMS** @android @ios
- **GIVEN** the elevation tile "14/8549/5783" is answered with status 503
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the elevation tile "14/8549/5783" is not stored
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

#### Scenario: A stored map tile is shown whatever its age when the server fails
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 2000000.0 s ago with the headers "Cache-Control: max-age=60"
- **AND** the server "tile.opentopomap.org" answers every request with status 503
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent
- **AND** the pixel at 50, 400 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: A Photon answer with 404 is a failed search
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request with status 404
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the text of "search-notice" is "Search unavailable · showing saved places"
- **AND** the text of "search-none-found" is "No places found"

### Requirement: NET-10 Retrying failed requests
Failed requests MUST NOT be repeated in a loop: a failed browsing elevation tile MUST NOT be requested again for the same location until the location changes or the network returns; a failed map tile is requested again when needed again or after a growing back-off of at least 1 s; a failed Photon request MUST NOT be retried, the text being handled again when the network returns or the text changes; a failed region tile (apps) MUST be tried again after 5 s, then after doubling waits up to 5 min.

#### Scenario: A failed elevation tile is requested again only after a move or the network's return
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the elevation tile "12/2137/1445" is answered with status 503
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 60.0 s
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 1 times
- **WHEN** the device is offline
- **AND** the device is online
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times
- **WHEN** the user drags the map by 10 pt right and 0 pt down
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 3 times

#### Scenario: A failed map tile is not requested again within 1 s, but when the map moves
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tile.opentopomap.org" answers every request with status 503
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the clock advances by 0.9 s
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 1 times
- **WHEN** the user drags the map by 1 pt right and 0 pt down
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent 2 times

#### Scenario: A failed search is not retried but handled again when the network returns
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request with status 503
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **WHEN** the clock advances by 60.0 s
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=8.2&limit=10" was sent 1 times
- **WHEN** the device is offline
- **AND** the device is online
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=8.2&limit=10" was sent 2 times

#### Scenario: A failed region tile is tried again after waits doubling from 5 s up to 5 min
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 17
- **AND** the app is launched
- **AND** the app settles
- **AND** the server "tile.opentopomap.org" answers every request with status 503
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **AND** the clock advances by 1000.0 s
- **THEN** the requests "https://tile.opentopomap.org/6/33/22.png" were sent at intervals of "5, 10, 20, 40, 80, 160, 300, 300" s within 1.0 s
- **AND** the text of "region-1-status" contains "Downloading"

### Requirement: NET-11 Rate limiting by a server
After HTTP 429, or 503 with a `Retry-After` header (seconds or an HTTP date), the apps and the website MUST NOT send any request to that server before the time `Retry-After` gives, or for 5 s after a 429 without it; requests to other servers go on. A 503 without `Retry-After` SHALL be a failed request that does not pause the server. A request needed during a pause SHALL wait or be dropped unsent, not fail. Web: an unreadable `Retry-After` counts as absent.

#### Scenario: A 429 without Retry-After pauses the server for 5 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" answers every request with status 429
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the clock advances by 3.0 s
- **WHEN** the user drags the map by 10 pt right and 0 pt down
- **AND** the app settles
- **AND** the clock advances by 5.0 s
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com" from 0.5 s to 4.9 s
- **AND** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times

#### Scenario: A 503 with Retry-After in seconds pauses the server for that long
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" answers every request with status 503 and the header "Retry-After: 30"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the clock advances by 3.0 s
- **WHEN** the user drags the map by 10 pt right and 0 pt down
- **AND** the app settles
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com" from 0.5 s to 29.9 s
- **AND** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times

#### Scenario: A 503 with Retry-After as an HTTP date pauses the server until that time
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the server "tiles.mapterhorn.com" answers every request with status 503 and the header "Retry-After: Sun, 21 Dec 2025 11:00:30 GMT"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the clock advances by 3.0 s
- **WHEN** the user drags the map by 10 pt right and 0 pt down
- **AND** the app settles
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com" from 0.5 s to 29.9 s
- **AND** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times

#### Scenario: A 503 without Retry-After does not pause the server
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" answers every request with status 503
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the clock advances by 1.0 s
- **WHEN** the user drags the map by 10 pt right and 0 pt down
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times

#### Scenario: Requests to the other servers go on during a pause
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" answers every request with status 503 and the header "Retry-After: 30"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: A search needed during a pause waits for its end
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request with status 429
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger" into "search-field"
- **AND** the app settles
- **AND** the clock advances by 1.0 s
- **WHEN** the user types "x"
- **AND** the app settles
- **THEN** the text of "search-notice" is "Searching…"
- **WHEN** the clock advances by 5.0 s
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eigerx&lat=46.8&lon=8.2&limit=10" was sent 5.0 s after the request "https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=8.2&limit=10" within 0.1 s
