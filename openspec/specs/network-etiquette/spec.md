# network-etiquette Specification

## Purpose

How the app treats the free public servers: which servers it asks, how it identifies itself, what it requests, its limits of concurrency and rate, caching, answers and timeouts, search requests, retries and server pauses. Section 5.2 of the spec, the rules NETW-1 to NETW-9.

## Requirements

### Requirement: NETW-1 Servers
The app MUST send requests only to the servers of SRC-1, over HTTPS. Links the user opens are an exception.

#### Scenario: Every request of the map, the overlay and the search goes to a server of SRC-1 over HTTPS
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
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?<name1>=<value1>&<name2>=<value2>&<name3>=<value3>&<name4>=<value4>`

#### Scenario: A link that the user opens is opened outside the app
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `OpenTopoMap` in `#attribution-map`
- THEN the address `https://opentopomap.org` is opened outside the app

### Requirement: NETW-1 Servers – the website's own origin
Web: besides the servers of SRC-1, the website MUST send requests only to its own origin, from which it loads its own files.

#### Scenario: The website asks its own origin only for its own files
@web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user searches for `eiger`
- AND the user goes back
- AND the user taps `#settings-button`
- THEN every request to the website's origin was for one of its built files

### Requirement: NETW-2 Identification
Android: every request MUST carry the User-Agent `Sunshine/<version> (Android; com.sunshine.app)`, replacing any that a library sets.

#### Scenario: Map, elevation and search requests carry the Android User-Agent
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN at least 1 request to `tile.opentopomap.org` has been sent
- AND at least 1 request to `tiles.mapterhorn.com` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`

#### Scenario: The requests of a region download carry the Android User-Agent
@android
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 2 min pass
- THEN at least 1 map tile request of zoom 15 to 17 has been sent
- AND every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`

### Requirement: NETW-2 Identification – iOS
iOS: every request MUST carry the User-Agent `Sunshine/<version> (iOS; <bundle id>)`, replacing any that a library sets.

#### Scenario: Journey: A download over a restart and a power loss of the iPhone
@ios
- GIVEN the stored settings are:
  | setting        | value           |
  | Coordinates    | Swiss grid LV95 |
  | Details        | expanded        |
  | First-run hint | dismissed       |
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the device restarts
- AND 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 17 s and 76 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 17 s and 76 s
- WHEN the app is launched
- THEN the map centre is Rjukan
- AND the map zoom is 10
- WHEN 5 min pass
- AND the user searches for `eiger`
- THEN at least 1 map tile request of zoom 15 to 17 has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle id>)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle id>)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle id>)`
- WHEN the user taps `#search-back`
- AND the device loses power while the app stores the elevation tile `12/2146/1444`
- AND the user searches for `46.7694, 8.6918`
- AND the user taps `#search-result-1`
- THEN the device has not stored the elevation tile `12/2146/1444`
- WHEN the app is launched
- AND the user searches for `46.7694, 8.6918`
- AND the user taps `#search-result-1`
- THEN exactly 2 requests for the elevation tile `12/2146/1444` have been sent
- AND `#details-altitude` shows `Altitude 500 m`
- AND the device has stored the elevation tile `12/2146/1444`
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: NETW-2 Identification – website
Web: the browser identifies the website by its `Referer` and `Origin` headers, which the website MUST NOT suppress; it MUST NOT add a custom header to a request.

#### Scenario: The website's requests keep the browser's Referer and Origin and carry no custom header
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN at least 1 request to `tile.opentopomap.org` has been sent
- AND at least 1 request to `tiles.mapterhorn.com` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tile.opentopomap.org` carried a header `Referer` that starts with `<origin>`
- AND every request to `tiles.mapterhorn.com` carried a header `Referer` that starts with `<origin>`
- AND every request to `photon.komoot.io` carried a header `Referer` that starts with `<origin>`
- AND every request to `tiles.mapterhorn.com` carried the header `Origin: <origin>`
- AND every request to `photon.komoot.io` carried the header `Origin: <origin>`
- AND no request to `tile.opentopomap.org` needed a CORS preflight
- AND no request to `tiles.mapterhorn.com` needed a CORS preflight
- AND no request to `photon.komoot.io` needed a CORS preflight

### Requirement: NETW-3 Only what is needed
Elevation tiles MUST be requested only for a location the app evaluates, and map tiles only to show the map. A tile that several computations need at the same time MUST be requested once.

#### Scenario: With the overlay off, elevation tiles are requested only around the crosshair
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 elevation tile request has been sent
- AND at most 9 different elevation tiles of zoom 14 have been sent

#### Scenario: With Sun & shade on, elevation tiles are requested only for the crosshair and the visible area
@android @ios @web
- GIVEN the terrain is the pinned tile sets `T-INT` and `T-INT-O`
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN at least 10 different elevation tiles of zoom 14 have been sent
- AND at most 54 different elevation tiles of zoom 14 have been sent

#### Scenario: No elevation tile is requested for the user's position
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 1 s passes
- AND the device reports the position Grindelwald
- AND 5 s pass
- THEN the app has taken exactly 1 position
- AND no elevation tile requests have been sent between 1.5 s and 7 s

#### Scenario: Map tiles are requested only at the zoom the map shows, and none for search results
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title |
  | Eiger |
- AND at least 1 map tile request of zoom 13 has been sent
- AND no map tile requests of zoom 14 to 17 have been sent
- AND no map tile requests have been sent between 0.5 s and 2 s

#### Scenario: A tile that the altitude, the horizon and the overlay need at the same time is requested once
@android @ios @web
- GIVEN every elevation tile is answered after 2 s
- AND every elevation tile is answered with the header `Cache-Control: max-age=86400`
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND 3 min pass
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5783` has been sent

### Requirement: NETW-3 Only what is needed – region downloads and stored tiles of the apps
Apps: map and elevation tiles MUST also be requested for a region download. A stored tile that is fresh MUST NOT be requested.

#### Scenario: A region download requests map tiles that the map does not show
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 2 min pass
- THEN at least 1 map tile request of zoom 15 to 17 has been sent

#### Scenario: A region download requests elevation tiles that no location on the map needs
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN 5 min pass
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent

#### Scenario: Stored tiles that are fresh are used without a request
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 1 day ago
- AND the device has stored the map tile `13/4274/2891`, received 1 day ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no requests for the elevation tile `12/2137/1445` have been sent
- AND no requests for the map tile `13/4274/2891` have been sent

### Requirement: NETW-4 Concurrency and rate
Requests in progress MUST never exceed these limits, per server: map tiles for the map, 20 in progress; elevation tiles for altitude, horizon and overlay, 5 in progress; Photon, 1 in progress (FIND-2).
A request over a limit waits until it may be sent; it has not failed, and a result that waits for it is not unknown. A waiting request that is no longer needed MUST be dropped unsent.

#### Scenario: At most 20 map tile requests are in progress, and the waiting ones are sent later
@android @web
- GIVEN the window is 820 × 1180 pt
- AND every map tile is answered after 2 s
- AND the app is launched showing Interlaken at map zoom 12.6
- WHEN 60 s pass
- THEN at least 21 map tile requests have been sent
- AND at most 20 requests to `tile.opentopomap.org` were in progress at the same time
- AND the map shows no pixel of the colour #E1E6EB

#### Scenario: At most 5 elevation tile requests are in progress, and results that wait are loading, not unknown
@android @ios @web
- GIVEN every elevation tile is answered after 1.5 s
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#sunshine-headline` shows `Sunshine …`
- AND `#overlay-notice` shows `Computing sun and shade …`
- WHEN 3 min pass
- THEN at least 6 elevation tile requests have been sent
- AND at most 5 requests to `tiles.mapterhorn.com` were in progress at the same time
- AND the state badge is sun

#### Scenario: At most 1 search request is in progress
@android @ios @web
- GIVEN every search is answered after 3 s
- AND the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.5 s after the first request for the search `eig`
- AND the user types `er`
- AND 5 s pass
- THEN exactly 2 search requests have been sent
- AND at most 1 requests to `photon.komoot.io` were in progress at the same time

#### Scenario: Elevation requests that wait for a free place are dropped unsent when the map moves on
@android @ios @web
- GIVEN every elevation tile is answered with the header `Cache-Control: max-age=86400`
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 13
- WHEN every elevation tile is not answered
- AND the user searches for `40.0000, 15.0000`
- AND the user taps `#search-result-1`
- AND the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the map centre is 46.6863° N, 7.8632° E
- AND at least 1 elevation tile request has been sent between 1.5 s and 6 s
- AND at most 5 elevation tile requests have been sent between 1.5 s and 6 s

### Requirement: NETW-4 Concurrency and rate – region downloads
Apps: region downloads MUST have at most 2 requests in progress and 5 started in any second, per server, on top of the limits for the map and the elevation; map and elevation requests for browsing MUST never wait for them.

#### Scenario: A region download keeps to 2 requests in progress and 5 started in any second
@android @ios
- GIVEN every map tile is answered after 0.3 s
- AND every elevation tile is answered after 0.3 s
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the device has stored the offline region of Grindelwald at map zoom 17, incomplete at 0 %
- AND the app is launched showing Interlaken at map zoom 17
- WHEN 2 min pass
- THEN at least 6 elevation tile requests have been sent
- AND at most 2 requests to `tiles.mapterhorn.com` were in progress at the same time
- AND at most 2 requests to `tile.opentopomap.org` were in progress at the same time
- AND at most 5 requests to `tiles.mapterhorn.com` were sent in any 1 s window
- AND at most 5 requests to `tile.opentopomap.org` were sent in any 1 s window

#### Scenario: Requests for browsing do not wait for a region download
@android @ios
- GIVEN every map tile is not answered
- AND every elevation tile is not answered
- AND the device has stored the offline region of Grindelwald at map zoom 17, incomplete at 0 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 3 map tile requests have been sent
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND at most 22 requests to `tile.opentopomap.org` were in progress at the same time
- AND at most 7 requests to `tiles.mapterhorn.com` were in progress at the same time

### Requirement: NETW-4 Concurrency and rate – request limits of the website
Web: in addition, each browser tab MUST start at most these requests, counted from the page load, whether the server or the browser's cache answers them: to `tile.opentopomap.org` 150 in any 10 s and 3000 in any 60 min; to `tiles.mapterhorn.com` 400 in any 10 s and 2000 in any 60 min; to `photon.komoot.io` 10 in any 10 s, 1 in any second and 120 in any 60 min.
A request over a limit waits until it may be sent; a waiting request that is no longer needed is dropped unsent.

#### Scenario: The website starts at most 150 map tile requests in any 10 s and loads the rest later
@web
- GIVEN the window is 1600 × 1200 pt
- AND the app is launched showing Interlaken at map zoom 12.6
- WHEN the user double-taps the map at the crosshair
- AND the user double-taps the map at the crosshair
- AND the user double-taps the map at the crosshair
- AND 12 s pass
- THEN the map zoom is 15.6 (±0.01)
- AND at most 150 requests to `tile.opentopomap.org` were sent in any 10 s window
- AND the map shows no pixel of the colour #E1E6EB

#### Scenario: Map tile requests that the browser's cache answers count towards the website's limit
@web
- GIVEN the window is 1600 × 1200 pt
- AND every map tile is answered with the header `Cache-Control: max-age=86400`
- AND the app is launched showing Interlaken at map zoom 12.6
- AND the app is closed
- WHEN the app is launched showing Interlaken at map zoom 12.6
- AND the user double-taps the map at the crosshair
- AND the user double-taps the map at the crosshair
- AND the user double-taps the map at the crosshair
- THEN at most 87 map tile requests have been sent between 1 s and 5 s

#### Scenario: The website starts at most 400 elevation tile requests in any 10 s and computes the overlay when the rest arrive
@web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND 15 s pass
- THEN at most 400 requests to `tiles.mapterhorn.com` were sent in any 10 s window
- AND the overlay shows sun in the whole visible area

#### Scenario: The website starts at most 2000 elevation tile requests in any 60 min, and the overlay waits for the rest
@web
- GIVEN the window is 1600 × 1200 pt
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND 30 s pass
- AND the user drags the map from 550 pt below the crosshair to 550 pt above the crosshair
- AND 30 s pass
- AND the user drags the map from 550 pt below the crosshair to 550 pt above the crosshair
- AND 30 s pass
- AND the user drags the map from 550 pt below the crosshair to 550 pt above the crosshair
- AND 30 s pass
- AND the user drags the map from 550 pt below the crosshair to 550 pt above the crosshair
- AND 30 s pass
- THEN at most 2000 requests to `tiles.mapterhorn.com` were sent in any 60 min window
- AND at most 400 requests to `tiles.mapterhorn.com` were sent in any 10 s window
- AND `#overlay-notice` shows `Computing sun and shade …`

#### Scenario: A second search request waits until 1 s after the first
@web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND 2 s pass
- THEN the first request for the search `eige` was sent at least 1 s after the first request for the search `eig`
- AND exactly 2 search requests have been sent

#### Scenario: A search request that waits for the limit is dropped unsent when the text changes
@web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND the clock reaches 0.6 s after the first request for the search `eig`
- AND the user types `r`
- AND 2 s pass
- THEN no requests for the search `eige` have been sent
- AND exactly 1 request for the search `eiger` has been sent
- AND the first request for the search `eiger` was sent at least 1 s after the first request for the search `eig`

### Requirement: NETW-5 Caching
Apps: a stored tile, or a stored 404, MUST be fresh for its `Cache-Control: max-age`, else until its `Expires`, else for 7 days. For max-age, its age is the answer's `Age` header plus the time since it was received (RFC 9111).

#### Scenario: A stored tile is fresh for its max-age and expired after it
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 50 s ago with the header `Cache-Control: max-age=60`
- AND the device has stored the map tile `13/4274/2891`, received 70 s ago with the header `Cache-Control: max-age=60`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no requests for the elevation tile `12/2137/1445` have been sent
- AND exactly 1 request for the map tile `13/4274/2891` has been sent

#### Scenario: Without max-age a stored tile is fresh until its Expires
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 8 days ago with the header `Expires: Sun, 21 Dec 2025 11:30:00 GMT`
- AND the device has stored the elevation tile `12/2137/1445`, received 1 h ago with the header `Expires: Sun, 21 Dec 2025 10:59:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the map tile `13/4274/2891` have been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: Without max-age and Expires a stored tile is fresh for 7 days, then fetched again
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 6 days ago
- AND the device has stored the map tile `13/4274/2891`, received 8 days ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the elevation tile `12/2137/1445` have been sent
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- AND the first request for the map tile `13/4274/2891` carried no header `If-None-Match`
- AND the first request for the map tile `13/4274/2891` carried no header `If-Modified-Since`

#### Scenario: A stored 404 that is fresh stands for the open sea without a request
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445` as not published, received 6 days ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 0 m`
- AND no requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: A stored 404 older than 7 days is asked for again
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445` as not published, received 8 days ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: The answer's Age header counts towards the age of a stored tile
@android @ios
- GIVEN the elevation tile `12/2137/1445` is answered with the header `Cache-Control: max-age=60`
- AND the elevation tile `12/2137/1445` is answered with the header `Age: 30`
- AND the app is launched showing Interlaken at map zoom 12
- AND the app is closed
- WHEN 20 s pass
- AND the app is launched
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- WHEN the app is closed
- AND 20 s pass
- AND the app is launched
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: A max-age decides before a later Expires
@android @ios
- GIVEN the elevation tile `12/2137/1445` is answered with the header `Cache-Control: max-age=60`
- AND the elevation tile `12/2137/1445` is answered with the header `Expires: Mon, 22 Dec 2025 11:00:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- AND the app is closed
- WHEN 90 s pass
- AND the app is launched
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent

### Requirement: NETW-5 Caching – revalidation
Apps: an expired tile needed while online MUST be revalidated with a conditional request (`If-None-Match` with its ETag, else `If-Modified-Since` with its `Last-Modified`); one without either is fetched again. A `304` makes the stored tile fresh again; a `200` replaces it. Region downloads MUST NOT revalidate tiles already stored.

#### Scenario: An expired tile with an ETag is revalidated with If-None-Match, and a 304 makes it fresh again
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `ETag: "v1"`
- AND the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND the first request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN the app is closed
- AND the app is launched
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: An expired tile with only a Last-Modified is revalidated with If-Modified-Since
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 8 days ago with the header `Last-Modified: Sat, 13 Dec 2025 10:00:00 GMT`
- AND the map tile `13/4274/2891` is answered with the header `Last-Modified: Sat, 13 Dec 2025 10:00:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- AND the first request for the map tile `13/4274/2891` carried the header `If-Modified-Since: Sat, 13 Dec 2025 10:00:00 GMT`
- AND the first request for the map tile `13/4274/2891` carried no header `If-None-Match`

#### Scenario: A tile with an ETag and a Last-Modified is revalidated with its ETag
@android @ios
- GIVEN the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
- AND the elevation tile `12/2137/1445` is answered with the header `Last-Modified: Sat, 13 Dec 2025 10:00:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- AND the app is closed
- WHEN 8 days pass
- AND the app is launched
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
- AND the last request for the elevation tile `12/2137/1445` carried no header `If-Modified-Since`

#### Scenario: A 200 to a conditional request replaces the stored tile and its validator
@android @ios
- GIVEN the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
- AND the app is launched showing Interlaken at map zoom 12
- AND the app is closed
- WHEN the elevation tile `12/2137/1445` changes on the server
- AND 8 days pass
- AND the app is launched
- THEN the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
- WHEN the app is closed
- AND 8 days pass
- AND the app is launched
- THEN exactly 3 requests for the elevation tile `12/2137/1445` have been sent
- AND the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match`
- AND the last request for the elevation tile `12/2137/1445` carried no header `If-None-Match: "v1"`

#### Scenario: A region download does not revalidate an expired tile that is already stored
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `ETag: "v1"`
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN 2 min pass
- THEN at least 1 map tile request of zoom 15 to 17 has been sent
- AND no requests for the elevation tile `12/2137/1445` have been sent

### Requirement: NETW-5 Caching – the browser's cache
Web: tiles MUST live only in the browser's HTTP cache; the website MUST NOT bypass it, for example with cache-busting parameters.

#### Scenario: Tiles that the browser has cached are not requested from the servers
@web
- GIVEN the browser has cached the elevation tile `12/2137/1445`, received 10 min ago with the header `Cache-Control: max-age=3600`
- AND the browser has cached the map tile `13/4274/2891`, received 10 min ago with the header `Cache-Control: max-age=3600`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the pixel at (-12, -12) pt from the crosshair is #FFFFFF
- AND no requests for the elevation tile `12/2137/1445` have been sent
- AND no requests for the map tile `13/4274/2891` have been sent

#### Scenario: A tile that the browser may not store is requested again after a reload, without added parameters
@web
- GIVEN every elevation tile is answered with the header `Cache-Control: no-store`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user reloads the page
- THEN at least 1 request for the elevation tile `12/2137/1445` has been sent between 1 s and 2 s
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

### Requirement: NETW-6 Answers and timeouts
For a tile, only a 404 MUST mean "not published" (TERR-2); every other error status, such as 401, 403, 429 or 503, a timeout, a network error or an unreadable answer is a failure, and MUST never be recorded as missing. For Photon every error is a failure. On a failure, a stored tile is used whatever its age; without one, a map tile stays blank and an elevation tile is unavailable.

#### Scenario: An elevation tile answered with 401 is unavailable
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 401
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A map tile answered with 403 stays blank
@android @web
- GIVEN every map tile is answered with HTTP 403
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at (-12, -12) pt from the crosshair is #E1E6EB

#### Scenario: An elevation tile answered with 429 is not taken as missing and is read once the server answers
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 429
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the elevation tile `12/2137/1445` is answered normally again
- AND the device goes offline
- AND the device goes online
- AND 6 s pass
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: An elevation tile answered with 503 is not stored as not published
@android @ios
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 503
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND the device has not stored the elevation tile `12/2137/1445` as not published

#### Scenario: Elevation tiles that fail with a network error make the altitude and the sun periods unknown
@android @ios @web
- GIVEN every elevation tile fails with a network error
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: Tiles with an unreadable answer are failures
@android @web
- GIVEN every elevation tile is answered with an unreadable body
- AND every map tile is answered with an unreadable body
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND the pixel at (-12, -12) pt from the crosshair is #E1E6EB

#### Scenario: A 404 from Photon is a failure, not an empty answer
@android @ios @web
- GIVEN every search is answered with HTTP 404
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`

#### Scenario: An unreadable answer from Photon is a failure
@android @ios @web
- GIVEN every search is answered with an unreadable body
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`

#### Scenario: On a failure the stored tiles are used whatever their age
@android
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 30 days ago
- AND the device has stored the map tile `13/4274/2891`, received 30 days ago
- AND every elevation tile is answered with HTTP 500
- AND every map tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND `#details-altitude` shows `Altitude 500 m`
- AND the pixel at (-12, -12) pt from the crosshair is #FFFFFF

### Requirement: NETW-6 Answers and timeouts – timeouts
A map tile request MUST fail when no data, headers included, has arrived for 10 s, an elevation tile request when none has arrived for 20 s. A Photon request MUST fail when its answer is not complete within 10 s.

#### Scenario: An elevation tile that sends nothing fails after 20 s
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 18.9 s after the first request for the elevation tile `12/2137/1445`
- THEN `#details-altitude` shows `Altitude …`
- WHEN 2.2 s pass
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A map tile that sends nothing fails after 10 s and is asked for again later
@android @ios @web
- GIVEN every map tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 10.9 s after the first request for the map tile `13/4274/2891`
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- WHEN 2 min pass
- THEN at least 2 requests for the map tile `13/4274/2891` have been sent
- AND the requests for the map tile `13/4274/2891` were sent at least 11 s apart, each gap longer than the one before

#### Scenario: A map tile whose answer takes 9 s is shown without a second request
@android @web
- GIVEN every map tile is answered after 9 s
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 9.5 s after the first request for the map tile `13/4274/2891`
- THEN the pixel at (-12, -12) pt from the crosshair is #FFFFFF
- AND exactly 1 request for the map tile `13/4274/2891` has been sent

#### Scenario: A search whose answer is not complete within 10 s fails
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- AND the clock reaches 8.9 s after the first request for the search `eiger`
- THEN `#search-notice` shows `Searching…`
- WHEN 2.2 s pass
- THEN `#search-notice` shows `Search unavailable · showing saved places`

#### Scenario: A search answer that takes 9 s is still shown
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND every search is answered after 9 s
- AND the app is launched
- WHEN the user searches for `eiger`
- AND the clock reaches 9.5 s after the first request for the search `eiger`
- THEN the search results are:
  | title |
  | Eiger |

### Requirement: NETW-6 Answers and timeouts – connection timeout of the apps
Apps: a tile request MUST also fail when no connection is made within 10 s. The apps run these timeouts themselves; a library's own timeout is only a backstop that fires later.

#### Scenario: An elevation tile request without a connection fails after 10 s
@android @ios
- GIVEN every elevation tile is not accepted
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 8.9 s after the first request for the elevation tile `12/2137/1445`
- THEN `#details-altitude` shows `Altitude …`
- WHEN 2.2 s pass
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A map tile request without a connection fails after 10 s and is asked for again later
@android @ios
- GIVEN every map tile is not accepted
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 10.9 s after the first request for the map tile `13/4274/2891`
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- WHEN 2 min pass
- THEN at least 2 requests for the map tile `13/4274/2891` have been sent
- AND the requests for the map tile `13/4274/2891` were sent at least 11 s apart, each gap longer than the one before

### Requirement: NETW-7 Search requests
A search request MUST send the text, trimmed, with its whitespace collapsed and in lower case; the map centre as bias, rounded half up to 0.1°; a limit of 10 results; and no language. Photon sends no validators, so no conditional request is sent; a saved answer is reused as FIND-5 says, also beyond Photon's own `max-age` of 1 hour.

#### Scenario: The search request carries the normalized text and the rounded map centre
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for ` Eiger  `
- THEN exactly 1 request to `photon.komoot.io` has been sent
- AND the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |

#### Scenario: The whitespace inside the search text is collapsed
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for `  Kleine   Scheidegg `
- THEN exactly 1 request to `photon.komoot.io` has been sent
- AND the first request for the search `kleine scheidegg` had the query parameters:
  | name  | value            |
  | q     | kleine scheidegg |
  | lat   | 46.7             |
  | lon   | 7.9              |
  | limit | 10               |

#### Scenario: A southern and western map centre is sent as a negative rounded bias
@android @ios @web
- GIVEN the app is launched showing 41.26° S, 72.34° W at map zoom 12
- WHEN the user searches for `osorno`
- THEN the first request for the search `osorno` had the query parameters:
  | name  | value  |
  | q     | osorno |
  | lat   | -41.3  |
  | lon   | -72.3  |
  | limit | 10     |

#### Scenario: A search sends no language on a device set to German
@android @web
- GIVEN the device's language is `German (Switzerland)`
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for `eiger`
- THEN the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |

#### Scenario: A saved answer older than Photon's max-age of 1 hour is reused without a request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 2 h ago, with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for `eiger`
- THEN no search requests have been sent
- AND the search results are:
  | title |
  | Eiger |

#### Scenario: A saved answer that is too old is replaced by a request without conditions
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 31 days ago, with these places:
  | osm       | lat      | lon     | key     | value | name  | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | CH          |
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND no request to `photon.komoot.io` carried the header `If-None-Match`
- AND no request to `photon.komoot.io` carried the header `If-Modified-Since`

### Requirement: NETW-8 Retries
Failed requests MUST never be repeated in a loop.
An elevation tile is requested again only when its need changes (the camera rests at another location or another area) or the network returns.
A map tile still needed is requested again by itself, after a wait of at least 1 s that grows with each failure.
A search request is not retried; the current text is handled again when the network returns or the text changes.

#### Scenario: A failed elevation tile is requested again only at another location or when the network returns
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 min pass
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- WHEN the user drags the map 20 pt down
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- WHEN the device goes offline
- AND the device goes online
- AND 5 s pass
- THEN exactly 3 requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: A failed elevation tile of the overlay is requested again when the camera rests at another area
@android @ios @web
- GIVEN the elevation tile `14/8549/5781` is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 min pass
- THEN exactly 1 request for the elevation tile `14/8549/5781` has been sent
- WHEN the user pinches the map to zoom in by 1 level
- THEN exactly 2 requests for the elevation tile `14/8549/5781` have been sent

#### Scenario: A failed map tile that is still needed is requested again after growing waits of at least 1 s
@android @ios @web
- GIVEN every map tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 min pass
- THEN at least 3 requests for the map tile `13/4274/2891` have been sent
- AND the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before

#### Scenario: A failed map tile that is no longer needed is not requested again
@android @ios @web
- GIVEN every map tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND the user drags the map from 190 pt right of the crosshair to 190 pt left of the crosshair
- AND 5 min pass
- THEN at least 1 request for the map tile `13/4274/2891` has been sent
- AND no requests for the map tile `13/4274/2891` have been sent between 5 s and 303 s

#### Scenario: A failed search is not retried until the network returns or the text changes
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- WHEN 5 min pass
- THEN exactly 1 search request has been sent
- WHEN the device goes offline
- AND the device goes online
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- WHEN the user types `n`
- AND 2 s pass
- THEN exactly 3 search requests have been sent

### Requirement: NETW-8 Retries – region downloads
Apps: a region's tile MUST be tried again after 5 s, then after waits that double up to 5 min, until it is obtained or the region is deleted.

#### Scenario: A region's tile that fails is tried again after 5 s and then after waits that double up to 5 min
@android @ios
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 500
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN the clock reaches 4.9 s after the first request for the elevation tile `14/8549/5783`
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent
- WHEN the clock reaches 15 min after the first request for the elevation tile `14/8549/5783`
- THEN exactly 8 requests for the elevation tile `14/8549/5783` have been sent
- WHEN the clock reaches 20 min after the first request for the elevation tile `14/8549/5783`
- THEN exactly 9 requests for the elevation tile `14/8549/5783` have been sent

#### Scenario: A region's tile is tried again until it is obtained
@android @ios
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 500
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN the clock reaches 4.9 s after the first request for the elevation tile `14/8549/5783`
- AND the elevation tile `14/8549/5783` is answered normally again
- AND the clock reaches 5 min after the first request for the elevation tile `14/8549/5783`
- THEN the device has stored the elevation tile `14/8549/5783`
- AND exactly 2 requests for the elevation tile `14/8549/5783` have been sent

#### Scenario: A region's tile is not tried again after the region is deleted
@android @ios
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 500
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN the clock reaches 4.9 s after the first request for the elevation tile `14/8549/5783`
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND 30 min pass
- THEN `#no-regions` shows `No offline regions yet`
- AND exactly 1 request for the elevation tile `14/8549/5783` has been sent

### Requirement: NETW-9 Server pause
When a server answers 429, or 503 with `Retry-After`, no request SHALL go to that server before the time `Retry-After` gives, or for 5 s after a 429 without it. Requests to the other servers go on. A request needed during the pause waits for its end, or is dropped when no longer needed; it has not failed.

#### Scenario: A 429 without Retry-After pauses its server for 5 s while the other servers go on
@android @ios @web
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 429
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Grindelwald
- THEN `#details-altitude` shows `Altitude …`
- AND at least 1 map tile request has been sent between 1 s and 2 s
- WHEN the clock reaches 4.9 s
- THEN `#details-altitude` shows `Altitude …`
- AND no requests to `tiles.mapterhorn.com` have been sent between 0.5 s and 4.9 s
- WHEN the clock reaches 6 s
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: A 503 without Retry-After starts no pause
@android @ios @web
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 503
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Grindelwald
- THEN `#details-altitude` shows `Altitude 500 m`
- AND at least 1 elevation tile request has been sent between 1 s and 2 s

#### Scenario: A request that is no longer needed when the pause ends is dropped
@android @ios @web
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 429
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Grindelwald
- AND the user pans the map to Interlaken
- AND the clock reaches 8 s
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no requests for the elevation tile `12/2139/1446` have been sent

#### Scenario: A 429 with Retry-After pauses its server for the seconds it gives
@android @ios
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Grindelwald
- AND the clock reaches 29.9 s
- THEN `#details-altitude` shows `Altitude …`
- AND no requests to `tiles.mapterhorn.com` have been sent between 0.5 s and 29.9 s
- WHEN the clock reaches 32 s
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: A 503 with a Retry-After date pauses its server until that time
@android @ios
- GIVEN the next request to `tile.opentopomap.org` is answered with HTTP 503 and the header `Retry-After: Sun, 21 Dec 2025 11:00:20 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 19.9 s
- THEN no map tile requests have been sent between 0.5 s and 19.9 s
- WHEN the clock reaches 120 s
- THEN at least 1 map tile request has been sent between 19.9 s and 120 s

### Requirement: NETW-9 Server pause – region downloads
Apps: region downloads MUST still wait as NETW-8 says.

#### Scenario: A region's tile answered with 429 is tried again after 5 s, not at the end of a shorter pause
@android @ios
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 429 and the header `Retry-After: 1`
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN the clock reaches 4.9 s after the first request for the elevation tile `14/8549/5783`
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent
- WHEN the clock reaches 2 min after the first request for the elevation tile `14/8549/5783`
- THEN at least 2 requests for the elevation tile `14/8549/5783` have been sent

#### Scenario: A region download sends nothing to its server during the pause that a 429 starts
@android @ios
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 12
- WHEN the clock reaches 29.9 s after the first request for the elevation tile `14/8549/5783`
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent
- AND no requests to `tiles.mapterhorn.com` have been sent between 0.5 s after the first request for the elevation tile `14/8549/5783` and 29.9 s after the first request for the elevation tile `14/8549/5783`
- WHEN the clock reaches 5 min after the first request for the elevation tile `14/8549/5783`
- THEN at least 2 requests for the elevation tile `14/8549/5783` have been sent

### Requirement: NETW-9 Server pause – a Retry-After that the page cannot read
Web: a `Retry-After` that the browser does not let the page read MUST count as absent.

#### Scenario: A 429 whose Retry-After the page cannot read pauses its server for 5 s
@web
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Grindelwald
- AND the clock reaches 4.9 s
- THEN `#details-altitude` shows `Altitude …`
- AND no requests to `tiles.mapterhorn.com` have been sent between 0.5 s and 4.9 s
- WHEN the clock reaches 6 s
- THEN `#details-altitude` shows `Altitude 500 m`
- AND at least 1 request to `tiles.mapterhorn.com` has been sent between 4.9 s and 6 s

#### Scenario: A 503 whose Retry-After the page cannot read starts no pause
@web
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 503 and the header `Retry-After: 30`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Grindelwald
- THEN `#details-altitude` shows `Altitude 500 m`
- AND at least 1 elevation tile request has been sent between 1 s and 2 s
