# network-etiquette Specification

## Purpose

How the apps and the website treat the three free servers they use: identification, the allowed
servers, requests only when needed, limits per server, timeouts, caching and revalidation of tiles,
saved Photon answers, the handling of HTTP answers, retries and pauses that a server asks for.
Implements section 5.1 of spec/SPEC.md (NET-1 to NET-11).

## Requirements

### Requirement: NET-1 App identification (apps only)
Every request of the apps to a tile server or to Photon MUST carry the User-Agent header
`Sunshine/<version> (<platform>; <application id>)`, replacing any User-Agent a library would set.

#### Scenario: Every request of the apps names Sunshine and its version
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN every request to `tile.opentopomap.org` carried a header `User-Agent` that starts with `Sunshine/<version> (`
- AND every request to `tiles.mapterhorn.com` carried a header `User-Agent` that starts with `Sunshine/<version> (`
- AND every request to `photon.komoot.io` carried a header `User-Agent` that starts with `Sunshine/<version> (`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND at least 1 search request has been sent

### Requirement: NET-1 App identification (apps only) – Android
Android: the User-Agent header MUST be `Sunshine/<versionName> (Android; com.sunshine.app)`, where
`<versionName>` is the app's version name (AND-2).

#### Scenario: The Android app identifies itself on map tiles, elevation tiles and searches
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND at least 1 search request has been sent

### Requirement: NET-1 App identification (apps only) – iOS
iOS: the User-Agent header MUST be `Sunshine/<version> (iOS; <bundle identifier>)` (IOS-2).

#### Scenario: The iOS app identifies itself on map tiles, elevation tiles and searches
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle identifier>)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle identifier>)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle identifier>)`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND at least 1 search request has been sent

### Requirement: NET-2 Website identification (website only)
Web: the website MUST let the browser identify it by the `Referer` request header, on every
request, and the `Origin` header, where the browser sends it; both name the website's origin. It
MUST NOT suppress them, for example with a `no-referrer` referrer policy on its pages or on requests
to the servers of NET-3. It MUST NOT add custom request headers to tile or Photon requests, which
would require a cross-origin preflight that the servers may refuse.

#### Scenario: Tile and search requests name the website's origin
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN every request to `tile.opentopomap.org` carried a header `Referer` that starts with `<origin>`
- AND every request to `tiles.mapterhorn.com` carried a header `Referer` that starts with `<origin>`
- AND every request to `photon.komoot.io` carried a header `Referer` that starts with `<origin>`
- AND every request to `tiles.mapterhorn.com` carried the header `Origin: <origin>`
- AND every request to `photon.komoot.io` carried the header `Origin: <origin>`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND at least 1 search request has been sent

#### Scenario: Tile and search requests need no cross-origin preflight
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- AND the user searches for `eiger`
- THEN no request to `tile.opentopomap.org` needed a CORS preflight
- AND no request to `tiles.mapterhorn.com` needed a CORS preflight
- AND no request to `photon.komoot.io` needed a CORS preflight
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND at least 1 search request has been sent

### Requirement: NET-3 Servers
The apps and the website MUST send requests only to these servers, over HTTPS:
`tile.opentopomap.org` for map tiles (OpenTopoMap; Appendix A, tile zooms of DOM-7 and OFF-9),
`tiles.mapterhorn.com` for elevation tiles (Mapterhorn; Appendix A, zooms of ELEV-3 and OFF-10)
and `photon.komoot.io` for the place search (komoot's public Photon; SRCH-8). The only exceptions
are the website's own origin, from which it loads its own files (WEB-6), and the links that the
user opens (ABOUT-2).

#### Scenario: Every request goes to one of the three servers in its request form
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?q=<q>&lat=<lat>&lon=<lon>&limit=10`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND at least 1 search request has been sent

#### Scenario: Tile requests stay within the published zooms at both zoom limits of the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN no map tile requests of zoom 18 to 30 have been sent
- AND no elevation tile requests of zoom 15 to 30 have been sent
- AND at least 1 map tile request of zoom 17 has been sent
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 5
- THEN no map tile requests of zoom 0 to 5 have been sent
- AND no elevation tile requests of zoom 0 to 9 have been sent
- AND at least 1 map tile request of zoom 6 has been sent

#### Scenario: A link that the user opens is no request of the app
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#about-elevation-attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app

### Requirement: NET-4 Requests only when needed
Elevation tiles MUST be requested only for a location the app evaluates (altitude, horizon,
overlay) or, in the apps, for a region download. Map tiles MUST be requested only for showing the
map or, in the apps, for a region download. When several computations need the same elevation tile
at the same time, it MUST be requested once.

#### Scenario: A move within the elevation tiles already loaded requests no elevation tile
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the horizon at 46.6863° N, 7.8635° E is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps the map at the map position 46.6863° N, 7.8635° E
- THEN the map centre is 46.6863° N, 7.8635° E
- AND exactly 1 elevation tile request has been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: Map tiles are requested only for the visible area
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN at most 8 map tile requests of zoom 13 have been sent
- AND no map tile requests of zoom 14 to 17 have been sent

#### Scenario: The horizon and the overlay that need the same tile at the same time request it once
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `14/8549/5783` is answered after 3 s
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 s pass
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent between 0 s and 3 s

### Requirement: NET-4 Requests only when needed – fresh stored tiles
In the apps, a stored tile that is fresh (NET-7) MUST NOT be requested.

#### Scenario: Fresh stored tiles at the crosshair are not requested
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 1 day ago
- AND the device has stored the elevation tile `12/2137/1445`, received 1 day ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the map tile `13/4274/2891` have been sent
- AND no requests for the elevation tile `12/2137/1445` have been sent
- AND at least 1 map tile request has been sent

### Requirement: NET-5 Concurrent requests and pacing per server
The number of requests in progress MUST NOT exceed these limits: 20 map tile requests for browsing
per server; 5 elevation tile requests for browsing, altitude, horizon and overlay per server; 1
Photon request, sent and cancelled as SRCH-5 specifies.

#### Scenario: At most 20 map tile requests are in progress at once
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND every map tile is answered after 3 s
- AND the app is launched showing Interlaken at map zoom 12.5
- WHEN 60 s pass
- THEN at most 20 requests to `tile.opentopomap.org` were in progress at the same time
- AND at least 21 map tile requests have been sent

#### Scenario: At most 5 elevation tile requests are in progress at once
@android @ios @web
- GIVEN every elevation tile is answered after 2 s
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- THEN at most 5 requests to `tiles.mapterhorn.com` were in progress at the same time
- AND at least 6 elevation tile requests have been sent

#### Scenario: A changed search text leaves at most one Photon request in progress
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND 2 s pass
- AND the user types `e`
- AND 2 s pass
- THEN at most 1 requests to `photon.komoot.io` were in progress at the same time
- AND exactly 1 request for the search `eig` has been sent
- AND exactly 1 request for the search `eige` has been sent

### Requirement: NET-5 Concurrent requests and pacing per server – region downloads
Region downloads (apps only) MUST be limited, per server, to at most 5 starts in any 1-second
window and at most 2 requests in progress, in addition to the browsing requests. Browsing requests
MUST NOT wait for region requests. The apps have no rate limits beyond NET-5's table.

#### Scenario: A region download starts at most 5 requests per second per server
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 30 s pass
- THEN at most 150 requests to `tile.opentopomap.org` have been sent between 6 s and 35.999 s
- AND at most 150 requests to `tiles.mapterhorn.com` have been sent between 6 s and 35.999 s
- AND at most 5 requests to `tile.opentopomap.org` have been sent between 20 s and 20.999 s
- AND at most 5 requests to `tiles.mapterhorn.com` have been sent between 20 s and 20.999 s

#### Scenario: A region download keeps at most 2 requests per server in progress
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND every map tile is answered after 2 s
- AND every elevation tile is answered after 2 s
- AND the user taps `#download-button`
- AND 30 s pass
- THEN at most 2 requests to `tile.opentopomap.org` have been sent between 10 s and 11.99 s
- AND at most 2 requests to `tiles.mapterhorn.com` have been sent between 10 s and 11.99 s
- AND at most 2 requests to `tile.opentopomap.org` have been sent between 20 s and 21.99 s
- AND at most 2 requests to `tiles.mapterhorn.com` have been sent between 20 s and 21.99 s

#### Scenario: Map tiles for browsing do not wait behind a running region download
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND every map tile is answered after 30 s
- AND the user taps `#download-button`
- AND the app is closed
- AND the app is launched showing Bern at map zoom 12
- THEN at least 1 request for the map tile `13/4265/2883` has been sent between 6 s and 7 s

### Requirement: NET-5 Concurrent requests and pacing per server – website
Web: on top of these limits, the website MUST limit the requests it starts to each server as WEB-22
specifies.

#### Scenario: The website starts a second search at least 1 s after the first
@web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND 2 s pass
- THEN the first request for the search `eige` was sent at least 1 s after the first request for the search `eig`
- AND exactly 2 search requests have been sent

### Requirement: NET-6 Timeouts
A map tile request MUST count as failed (NET-9) once no data, headers included, has arrived for
10 s, and an elevation tile request once none has arrived for 20 s. A Photon request MUST fail when
its answer is not complete within 10 s.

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

#### Scenario: Map tile requests that send nothing fail after 10 s and free their places
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND every map tile is not answered
- AND the app is launched showing Interlaken at map zoom 12.5
- WHEN the clock reaches 9.9 s after the first request to `tile.opentopomap.org`
- THEN no map tile requests have been sent between 1 s after the first request to `tile.opentopomap.org` and 9.9 s after the first request to `tile.opentopomap.org`
- WHEN the clock reaches 10.1 s after the first request to `tile.opentopomap.org`
- THEN at least 1 map tile request has been sent between 10 s after the first request to `tile.opentopomap.org` and 10.1 s after the first request to `tile.opentopomap.org`

#### Scenario: A search that is not answered fails after 10 s
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- AND the clock reaches 9.9 s after the first request for the search `eiger`
- THEN `#search-notice` shows `Searching…`
- WHEN 0.2 s pass
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`

### Requirement: NET-6 Timeouts – connection timeout
In the apps, a map or elevation tile request MUST also fail when no connection is made within 10 s.

#### Scenario: An elevation tile without a connection fails after 10 s in the apps
@android @ios
- GIVEN every elevation tile is not accepted
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 9.9 s after the first request for the elevation tile `12/2137/1445`
- THEN `#details-altitude` shows `Altitude …`
- WHEN 0.2 s pass
- THEN `#details-altitude` shows `Altitude unknown`

### Requirement: NET-7 Caching and revalidation of tiles
The apps MUST keep tiles (OFF-1) and decide the freshness of a stored tile, browsed or of a region,
and of a stored 404, by the caching headers of the server's last response for it: fresh for
`Cache-Control: max-age`, else until `Expires`, else for 7 days. While a tile is fresh, it MUST be
used without a request.

#### Scenario: Stored tiles without caching headers are fresh for 7 days
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 6 days ago
- AND the device has stored the elevation tile `12/2137/1445`, received 6 days ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the map tile `13/4274/2891` have been sent
- AND no requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: A stored tile without caching headers is requested again after 7 days
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: Cache-Control max-age keeps a stored tile fresh beyond 7 days
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `Cache-Control: max-age=1209600`
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: Cache-Control max-age makes a stored tile expire before 7 days
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 2 min ago with the header `Cache-Control: max-age=60`
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent

#### Scenario: Expires keeps a stored tile fresh beyond 7 days
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `Expires: Wed, 31 Dec 2025 00:00:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: Expires makes a stored tile expire before 7 days
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 1 day ago with the header `Expires: Sat, 20 Dec 2025 18:00:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: A stored 404 record is fresh for 7 days and then asked again
@android @ios
- GIVEN the device has stored the elevation tile `14/8549/5783` as not published, received 1 day ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN no requests for the elevation tile `14/8549/5783` have been sent
- WHEN the app is closed
- AND 7 days pass
- AND the app is launched
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent

### Requirement: NET-7 Caching and revalidation of tiles – revalidation
An expired tile needed while the network is connected MUST be revalidated with a conditional
request: `If-None-Match` with the stored ETag when there is one (then without
`If-Modified-Since`), else `If-Modified-Since` with the stored `Last-Modified`; a tile with neither
is requested again.

#### Scenario: An expired tile with an ETag is revalidated with If-None-Match alone
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `ETag: "v1"`
- AND the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND the first request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
- AND the first request for the elevation tile `12/2137/1445` carried no header `If-Modified-Since`
- AND `#details-altitude` shows `Altitude <m> m` where:
  | placeholder | value            |
  | m           | any whole number |
- WHEN the app is closed
- AND 1 day passes
- AND the app is launched
- THEN exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: An expired tile with only Last-Modified is revalidated with If-Modified-Since
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 8 days ago with the header `Last-Modified: Mon, 01 Dec 2025 10:00:00 GMT`
- AND the map tile `13/4274/2891` is answered with the header `Last-Modified: Mon, 01 Dec 2025 10:00:00 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- AND the first request for the map tile `13/4274/2891` carried the header `If-Modified-Since: Mon, 01 Dec 2025 10:00:00 GMT`
- AND the first request for the map tile `13/4274/2891` carried no header `If-None-Match`

#### Scenario: An expired tile without validators is requested without conditions
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 8 days ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- AND the first request for the map tile `13/4274/2891` carried no header `If-None-Match`
- AND the first request for the map tile `13/4274/2891` carried no header `If-Modified-Since`

### Requirement: NET-7 Caching and revalidation of tiles – answers to a revalidation
On `304 Not Modified` the stored tile MUST be used and is fresh again by the new response's headers
(a 304 without validators keeps the stored ones); on `200` the new tile MUST replace the stored one
(OFF-21 keeps its region memberships).

#### Scenario: A 304 makes the stored tile fresh again
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 8 days ago with the header `ETag: "m1"`
- AND the map tile `13/4274/2891` is answered with the header `ETag: "m1"`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND 6 days pass
- AND the app is launched
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- AND the device has stored the map tile `13/4274/2891`

#### Scenario: A 304 without validators keeps the stored ETag
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `ETag: "v1"`
- AND the elevation tile `12/2137/1445` is answered with HTTP 304
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the elevation tile `12/2137/1445` is answered normally again
- AND 8 days pass
- AND the app is launched
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`

#### Scenario: A changed tile replaces the stored one with its new validator
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 8 days ago with the header `ETag: "v1"`
- AND the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
- AND the elevation tile `12/2137/1445` changes on the server
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND 8 days pass
- AND the app is launched
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match`
- AND the last request for the elevation tile `12/2137/1445` carried no header `If-None-Match: "v1"`

### Requirement: NET-7 Caching and revalidation of tiles – no unconditional download
A tile with a stored validator MUST NOT be downloaded again unconditionally while browsing. Region
downloads do not revalidate stored tiles (OFF-12).

#### Scenario: An expired stored tile with a validator is never fetched unconditionally while browsing
@android @ios
- GIVEN the device has stored the map tile `13/4274/2891`, received 30 days ago with the header `ETag: "m1"`
- AND the map tile `13/4274/2891` is answered with the header `ETag: "m1"`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- AND the user drags the map 300 pt right
- THEN at least 1 request for the map tile `13/4274/2891` has been sent
- AND the first request for the map tile `13/4274/2891` carried the header `If-None-Match: "m1"`
- AND the last request for the map tile `13/4274/2891` carried the header `If-None-Match: "m1"`

#### Scenario: A region download does not revalidate an expired stored tile
@android @ios
- GIVEN the device has stored the map tile `17/68398/46268`, received 8 days ago
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 120 s pass
- THEN no requests for the map tile `17/68398/46268` have been sent
- AND at least 1 map tile request of zoom 17 has been sent

### Requirement: NET-7 Caching and revalidation of tiles – website
Web: the website MUST leave the caching of tiles to the browser's HTTP cache, as STORE-6 specifies.

#### Scenario: The website asks for tiles without cache-busting and without skipping the cache
@web
- GIVEN every map tile is answered with the header `Cache-Control: max-age=3600`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- THEN every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND no request to `tile.opentopomap.org` carried the header `Cache-Control`
- AND no request to `tiles.mapterhorn.com` carried the header `Cache-Control`

### Requirement: NET-8 Photon answers
Photon sends no validators: no conditional request MUST be sent to it. A saved answer for the same
normalized text and the same crosshair rounded half up to 0.1° (SRCH-8) that arrived less than
`Reuse searches for` ago (SET-5) MUST be used without a request, also beyond Photon's own `max-age`
of 1 hour. While the device is online, an older saved answer MUST be replaced by a new request.

#### Scenario: A saved answer 2 hours old is reused without a request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 2 h ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN no search requests have been sent
- AND the search results are:
  | title | line                               | distance |
  | Eiger | peak · Grindelwald, Bern/Berne, CH | 16 km    |

#### Scenario: A saved answer exactly as old as the reuse period is replaced by a request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 30 days ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent
- AND exactly 1 search request has been sent
- AND `#search-none-found` shows `No places found`
- WHEN the user goes back
- AND the user searches for `eiger`
- THEN exactly 1 search request has been sent

#### Scenario: The reuse period follows Reuse searches for
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value |
  | Reuse searches for | 1 day |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 25 h ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 request for the search `eiger` has been sent

#### Scenario: A saved answer for another rounded crosshair is not reused
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.8, received 10 min ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent

#### Scenario: An expired saved answer is asked again without conditional headers
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 31 days ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 request for the search `eiger` has been sent
- AND no request to `photon.komoot.io` carried the header `If-None-Match`
- AND no request to `photon.komoot.io` carried the header `If-Modified-Since`

### Requirement: NET-9 HTTP answers
Answers MUST be handled as NET-9's table specifies. Only HTTP 404 means "not published": any other
error status, such as 401, 403, 429 or 503, MUST NOT be recorded as missing. A failed elevation
tile MUST be requested again at its next need (ELEV-11, HOR-10), not before NET-10 and NET-11
allow.

#### Scenario: A 403 for the altitude's tile is not recorded as missing
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 403
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the elevation tile `12/2137/1445` is answered normally again
- AND the device goes offline
- AND the device goes online
- AND 5 s pass
- THEN `#details-altitude` shows `Altitude 500 m`

### Requirement: NET-9 HTTP answers – map tiles
A map tile answered with 200 MUST be shown, and kept in the apps; a 304 to a conditional request
MUST use the stored tile, fresh again; a 404 MUST leave its area blank; any other status, a
timeout, a network error or an unreadable answer MUST use the stored tile whatever its age, else
leave its area blank.

#### Scenario: Map tiles answered with 200 are shown
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN the map shows no pixel of the colour #E1E6EB

#### Scenario: Map tiles answered with 200 are kept in the apps
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the map tile `13/4274/2891`

#### Scenario: Map tiles answered with 404 leave the map blank
@android @ios @web
- GIVEN every map tile is answered with HTTP 404
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN the map shows no pixel of the colour #FFFFFF

#### Scenario: Unreadable map tiles leave the map blank
@android @ios @web
- GIVEN every map tile is answered with an unreadable body
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN the map shows no pixel of the colour #FFFFFF

### Requirement: NET-9 HTTP answers – elevation tiles
An elevation tile answered with 200 MUST be used, and kept in the apps; a 304 to a conditional
request MUST use the stored tile, fresh again; a 404 MUST be recorded as not published, the next
coarser published zoom being used above zoom 12 and the result unknown at zoom 12 and below; any
other status, a timeout, a network error or an unreadable answer MUST use the stored tile whatever
its age, else the tile is unavailable and the result unknown.

#### Scenario: Elevation tiles answered with 200 are used and kept in the apps
@android @ios
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the device has stored the elevation tile `12/2137/1445`

#### Scenario: A 404 at zoom 14 falls back to zoom 13
@android @ios @web
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 request for the elevation tile `13/4274/2891` has been sent
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: A 503 at zoom 14 makes the tile unavailable without a fallback
@android @ios @web
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 503
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- AND no elevation tile requests of zoom 13 have been sent

#### Scenario: A 404 at zoom 12 makes the altitude unknown
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 404
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: An unreadable elevation tile makes the altitude unknown
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with an unreadable body
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A failed revalidation uses the stored elevation tile whatever its age
@android @ios
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 30 days ago
- AND the elevation tile `12/2137/1445` is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 request for the elevation tile `12/2137/1445` has been sent
- AND `#details-altitude` shows `Altitude <m> m` where:
  | placeholder | value            |
  | m           | any whole number |

### Requirement: NET-9 HTTP answers – Photon
A Photon answer with 200 MUST list its entries and save its places and the answer; a 404, any other
status, a timeout, a network error or an unreadable answer MUST count as failed and be handled as
SRCH-6 specifies. No conditional request is sent to Photon (NET-8).

#### Scenario: A Photon answer with 200 is listed and saved
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title | line                               | distance |
  | Eiger | peak · Grindelwald, Bern/Berne, CH | 16 km    |
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`

#### Scenario: A Photon answer with 404 is a failed search
@android @ios @web
- GIVEN every search is answered with HTTP 404
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND the app has not saved an answer to `eiger`

#### Scenario: A Photon answer with 500 is a failed search
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`

#### Scenario: An unreadable Photon answer is a failed search
@android @ios @web
- GIVEN every search is answered with an unreadable body
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`

#### Scenario: A Photon request that fails with a network error is a failed search
@android @ios @web
- GIVEN every search fails with a network error
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`

### Requirement: NET-9 HTTP answers – region downloads
For a region download (apps only), a map or elevation tile answered with 404 MUST count as
obtained; a tile answered with any other status, a timeout, a network error or an unreadable answer
MUST NOT count as obtained.

#### Scenario: A region map tile answered with 404 counts as obtained
@android @ios
- GIVEN the map tile `17/68398/46268` is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 120 s pass
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A region map tile answered with 500 is not obtained
@android @ios
- GIVEN the map tile `17/68398/46268` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 120 s pass
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- AND the device has not stored the map tile `17/68398/46268`

#### Scenario: A region elevation tile that fails with a network error is not obtained
@android @ios
- GIVEN the elevation tile `12/2137/1445` fails with a network error
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 120 s pass
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- AND the device has not stored the elevation tile `12/2137/1445`

### Requirement: NET-10 Retrying failed requests
Failed requests MUST NOT be repeated in a loop. Elevation tiles for browsing: a failed tile MUST NOT
be requested again for the same need until the need changes or the network connection returns.
The altitude's and the horizon's need change when the camera comes to rest with the crosshair at
another location (DOM-12; a zoom alone changes neither), and the overlay's when the camera rests on
another visible area (SHADE-11).

#### Scenario: A failed horizon tile is requested again only when the network returns
@android @ios @web
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent
- WHEN the user performs the accessibility action `Zoom in` on `#map`
- AND 5 s pass
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent
- WHEN the device goes offline
- AND the device goes online
- AND 5 s pass
- THEN exactly 2 requests for the elevation tile `14/8549/5783` have been sent

#### Scenario: A failed horizon tile is requested again when the crosshair rests elsewhere
@android @ios @web
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- AND the user drags the map 20 pt right
- AND 5 s pass
- THEN exactly 2 requests for the elevation tile `14/8549/5783` have been sent

#### Scenario: A failed overlay tile is requested again only for another visible area
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `14/8549/5786` is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND 60 s pass
- THEN exactly 1 request for the elevation tile `14/8549/5786` has been sent
- WHEN the user drags the map 100 pt up
- AND 5 s pass
- THEN exactly 2 requests for the elevation tile `14/8549/5786` have been sent

### Requirement: NET-10 Retrying failed requests – map tiles
Map tiles for browsing: while a failed tile is still needed, the app MUST request it again by
itself, after a back-off of at least 1 s that grows with repeated failures and never shrinks,
within the limits of NET-5 and WEB-22. It is also requested again when it is needed again (the map
moves or the network connection returns).

#### Scenario: A failed map tile is requested again with a growing back-off
@android @ios @web
- GIVEN the map tile `13/4274/2891` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 300 s pass
- THEN at least 2 requests for the map tile `13/4274/2891` have been sent
- AND the requests for the map tile `13/4274/2891` were sent at least 1 s apart, the gaps never shrinking

### Requirement: NET-10 Retrying failed requests – Photon
Photon: a failed request MUST NOT be retried by the app; the current text is handled again when the
network connection returns or the text changes.

#### Scenario: A failed search is not retried until the network returns
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- AND 30 s pass
- THEN exactly 1 request for the search `eiger` has been sent
- AND `#search-notice` shows `Search unavailable · showing saved places`
- WHEN the device goes offline
- AND the device goes online
- AND 2 s pass
- THEN exactly 2 requests for the search `eiger` have been sent

### Requirement: NET-10 Retrying failed requests – region downloads
Region downloads (apps only): a failed tile MUST be tried again after 5 s, then after waits that
double each time up to 5 min (5, 10, 20, 40, 80, 160, 300, 300, … s), within the rate limit of
NET-5, until it is obtained or the region is deleted.

#### Scenario: A failed region tile is tried again after 5 s with waits that double up to 5 min
@android @ios
- GIVEN the map tile `17/68398/46268` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the clock reaches 1000 s after the first request for the map tile `17/68398/46268`
- THEN exactly 1 request for the map tile `17/68398/46268` has been sent between 0 s after the first request for the map tile `17/68398/46268` and 4.9 s after the first request for the map tile `17/68398/46268`
- AND at most 2 requests for the map tile `17/68398/46268` have been sent between 0 s after the first request for the map tile `17/68398/46268` and 14.9 s after the first request for the map tile `17/68398/46268`
- AND at most 4 requests for the map tile `17/68398/46268` have been sent between 0 s after the first request for the map tile `17/68398/46268` and 74.9 s after the first request for the map tile `17/68398/46268`
- AND exactly 9 requests for the map tile `17/68398/46268` have been sent

#### Scenario: A region tile is no longer tried once it is obtained
@android @ios
- GIVEN the map tile `17/68398/46268` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the clock reaches 20 s after the first request for the map tile `17/68398/46268`
- AND the map tile `17/68398/46268` is answered normally again
- AND 600 s pass
- THEN at most 4 requests for the map tile `17/68398/46268` have been sent
- AND the device has stored the map tile `17/68398/46268`

### Requirement: NET-11 Rate limiting by a server
When a server answers HTTP 429 without `Retry-After`, the apps and the website MUST NOT send any
request to that server for 5 s. This holds for every request to that server, browsing, search and
region requests alike; requests to the other servers go on. A 503 without `Retry-After` is a failed
request (NET-9) and MUST NOT pause the server.

#### Scenario: A 429 without Retry-After pauses the map server for 5 s
@android @ios @web
- GIVEN the next request to `tile.opentopomap.org` is answered with HTTP 429
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- AND the clock reaches 6 s after the first request to `tile.opentopomap.org`
- THEN no requests to `tile.opentopomap.org` have been sent between 0.1 s after the first request to `tile.opentopomap.org` and 4.9 s after the first request to `tile.opentopomap.org`
- AND at least 1 request to `tile.opentopomap.org` has been sent between 5 s after the first request to `tile.opentopomap.org` and 5.5 s after the first request to `tile.opentopomap.org`
- AND at least 1 request to `tiles.mapterhorn.com` has been sent between 1 s and 2 s

#### Scenario: A 503 without Retry-After does not pause the server
@android @ios @web
- GIVEN the next request to `tile.opentopomap.org` is answered with HTTP 503
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- THEN at least 1 request to `tile.opentopomap.org` has been sent between 1 s and 2 s

### Requirement: NET-11 Rate limiting by a server – waiting requests
A browsing or search request needed while its server is paused MUST wait until the pause ends, or
be dropped unsent when it is no longer needed; it is not a failed request (NET-9).

#### Scenario: A search needed during a pause waits for its end, and a changed text drops it
@android @ios @web
- GIVEN the next request to `photon.komoot.io` is answered with HTTP 429
- AND the app is launched
- WHEN the user searches for `eig`
- AND the user types `e`
- AND 2 s pass
- AND the user types `r`
- AND 5 s pass
- THEN no requests for the search `eige` have been sent
- AND exactly 1 request for the search `eiger` has been sent
- AND the first request for the search `eiger` was sent at least 5 s after the first request for the search `eig`
- AND `#search-none-found` shows `No places found`

### Requirement: NET-11 Rate limiting by a server – Retry-After in the apps
When a server answers HTTP 429, or 503 with a `Retry-After` header (seconds or an HTTP date), the
apps MUST NOT send any request to that server before the time `Retry-After` gives.

#### Scenario: A 429 with Retry-After in seconds pauses the map server until then
@android @ios
- GIVEN the next request to `tile.opentopomap.org` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- AND the clock reaches 31 s after the first request to `tile.opentopomap.org`
- THEN no requests to `tile.opentopomap.org` have been sent between 0.1 s after the first request to `tile.opentopomap.org` and 29.9 s after the first request to `tile.opentopomap.org`
- AND at least 1 request to `tile.opentopomap.org` has been sent between 30 s after the first request to `tile.opentopomap.org` and 30.5 s after the first request to `tile.opentopomap.org`
- AND at least 1 request to `tiles.mapterhorn.com` has been sent between 1 s and 2 s

#### Scenario: A 503 with Retry-After as an HTTP date pauses the elevation server until then
@android @ios
- GIVEN the next request to `tiles.mapterhorn.com` is answered with HTTP 503 and the header `Retry-After: Sun, 21 Dec 2025 11:00:20 GMT`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- AND the clock reaches 21 s
- THEN no requests to `tiles.mapterhorn.com` have been sent between 0.1 s after the first request to `tiles.mapterhorn.com` and 19.9 s
- AND at least 1 request to `tiles.mapterhorn.com` has been sent between 20 s and 20.5 s
- AND at least 1 request to `tile.opentopomap.org` has been sent between 1 s and 2 s

### Requirement: NET-11 Rate limiting by a server – region downloads
A server's pause MUST hold for region requests too (apps only), and region downloads MUST NOT retry
sooner than NET-10 allows.

#### Scenario: A region tile answered with 429 pauses the server and waits 5 s for its retry
@android @ios
- GIVEN the map tile `17/68398/46268` is answered with HTTP 429 and the header `Retry-After: 2`
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the clock reaches 60 s after the first request for the map tile `17/68398/46268`
- THEN no requests to `tile.opentopomap.org` have been sent between 0.1 s after the first request for the map tile `17/68398/46268` and 1.9 s after the first request for the map tile `17/68398/46268`
- AND exactly 1 request for the map tile `17/68398/46268` has been sent between 0 s after the first request for the map tile `17/68398/46268` and 4.9 s after the first request for the map tile `17/68398/46268`
- AND at least 2 requests for the map tile `17/68398/46268` have been sent

### Requirement: NET-11 Rate limiting by a server – website
Web: the website MUST NOT send any request to a server before the time that a `Retry-After` header
of a 429, or of a 503, gives where the browser lets the page read it; an answer whose `Retry-After`
header the browser does not let the page read counts as an answer without `Retry-After`.

#### Scenario: A 429 whose Retry-After the page cannot read pauses the server for 5 s
@web
- GIVEN the next request to `tile.opentopomap.org` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- AND the clock reaches 6 s after the first request to `tile.opentopomap.org`
- THEN no requests to `tile.opentopomap.org` have been sent between 0.1 s after the first request to `tile.opentopomap.org` and 4.9 s after the first request to `tile.opentopomap.org`
- AND at least 1 request to `tile.opentopomap.org` has been sent between 5 s after the first request to `tile.opentopomap.org` and 5.5 s after the first request to `tile.opentopomap.org`

#### Scenario: A 503 whose Retry-After the page cannot read does not pause the server
@web
- GIVEN the next request to `tile.opentopomap.org` is answered with HTTP 503 and the header `Retry-After: 30`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- THEN at least 1 request to `tile.opentopomap.org` has been sent between 1 s and 2 s
