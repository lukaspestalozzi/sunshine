# The self-test of the steps of the network and the servers (openspec/STEPS.md 6.2: steps 5 and 7
# to 19) and of the harness's HTTP cache (4.6 item 14). Written by hand, in the generator's format;
# the stub page sends its requests through its own network (the platform's `net.get`) and shows
# what it got (stage/network-tools.js); the request checks of 6.13 count what reached the servers.
Feature: network

@web @stage-network-tools @stage-network-taps
Scenario: The device goes offline and online again, and the page hears it
Given the app is launched
Then `#offline-notice` shows `online after 0 events`
When the user taps `#search-back`
Then `#search-notice` shows `200 cache-control: max-age=3600, 0 places`
When the device goes offline
Then `#offline-notice` shows `offline after 1 events`
When the user taps `#search-back`
Then `#search-notice` shows `failed: network`
When the device goes online
Then `#offline-notice` shows `online after 2 events`
When the user taps `#search-back`
Then `#search-notice` shows `200 cache-control: max-age=3600, 0 places`
And exactly 2 search requests have been sent

@web @stage-network-tools @stage-network-taps
Scenario: A device that is offline at the launch reports it, and its requests fail at once
Given the device is offline
And the app is launched
Then `#offline-notice` shows `offline after 0 events`
When the user taps `#search-back`
Then `#search-notice` shows `failed: network`
And exactly 1 search request has been sent
And the first request for the search `tap` was sent at 1 s

@web @stage-network-tools @stage-network-load
Scenario: A request in progress fails when the device goes offline
Given every search is not answered
And the app is launched
When 10 s pass
Then `#search-attribution` shows `waiting`
When the device goes offline
Then `#search-attribution` shows `failed: network`

@web @stage-network-tools @stage-network-taps
Scenario: Without internet access the browser stays online and every request fails
Given the app is launched
When the device goes connected to a network without internet access
Then `#offline-notice` shows `online after 0 events`
When the user taps `#search-back`
Then `#search-notice` shows `failed: network`
When the device is online
And the user taps `#search-back`
Then `#search-notice` shows `200 cache-control: max-age=3600, 0 places`
And `#offline-notice` shows `online after 0 events`

@web @stage-network-tools @stage-network-load
Scenario: A device without internet access at the launch fails every request
Given the device is connected to a network without internet access
And the app is launched
Then `#search-attribution` shows `failed: network`
And `#coordinates-text` shows `failed: network`

@web @stage-network-tools @stage-network-taps
Scenario: A status with a header that the page cannot read, once, then the default
Given the next request to `photon.komoot.io` is answered with HTTP 429 and the header `Retry-After: 30`
And the app is launched
When the user taps `#search-back`
Then `#search-notice` shows `429`
When the user taps `#search-back`
Then `#search-notice` shows `200 cache-control: max-age=3600, 0 places`

@web @stage-network-tools @stage-network-taps
Scenario: A status with a header that the page can read
Given every search is answered with HTTP 404 and the header `Content-Language: de`
And the app is launched
When the user taps `#search-back`
Then `#search-notice` shows `404 content-language: de`

@web @stage-network-tools @stage-network-load
Scenario: An answer comes after its delay of S
Given the search for `load` is answered after 2 s
And the app is launched
When 900 ms pass
Then `#search-attribution` shows `waiting`
When 99 ms pass
Then `#search-attribution` shows `waiting`
When 1 ms passes
Then `#search-attribution` shows `200, 0 places`
And `#coordinates-text` shows `200, 512 × 512, 500 m`

@web @stage-network-tools @stage-network-load
Scenario: Held requests are answered when the server lets them go
Given every request to `photon.komoot.io` is not answered
And the app is launched
When 30 s pass
Then `#search-attribution` shows `waiting`
When the held requests to `photon.komoot.io` are answered
Then `#search-attribution` shows `200, 0 places`

@web @stage-network-tools @stage-network-load
Scenario: A request that is not accepted waits like a held one, and its rule can be taken back
Given the elevation tile `12/2137/1445` is not accepted
And the app is launched
Then `#coordinates-text` shows `waiting`
And `#overlay-notice` shows `200, 256 × 256`
When the held requests to `tile.opentopomap.org` are answered
Then `#coordinates-text` shows `waiting`
When the elevation tile `12/2137/1445` is answered normally again
And the held requests to `tiles.mapterhorn.com` are answered
Then `#coordinates-text` shows `200, 512 × 512, 500 m`

@web @stage-network-tools @stage-network-load
Scenario: A held request is answered by its other rules
Given every search is answered with HTTP 503
And every search is not answered
And the app is launched
When the held requests to `photon.komoot.io` are answered
Then `#search-attribution` shows `503`

@web @stage-network-tools @stage-network-taps
Scenario: The next requests fail with a network error, then the default answers
Given the next 2 requests to `tile.opentopomap.org` fail with a network error
And the app is launched
When the user taps `#search-clear`
Then `#search-none-found` shows `failed: network`
When the user taps `#search-clear`
Then `#search-none-found` shows `failed: network`
When the user taps `#search-clear`
Then `#search-none-found` shows `200, 256 × 256`
And exactly 3 map tile requests have been sent

@web @stage-network-tools @stage-network-load @stage-network-taps
Scenario: Answered normally again for some requests of a wider rule, and later rules apply again
Given every search is answered with HTTP 500
And the search for `tap` is answered normally again
And every search is answered with the header `Cache-Control: no-store`
And the app is launched
Then `#search-attribution` shows `500`
When the user taps `#search-back`
Then `#search-notice` shows `200 cache-control: no-store, 0 places`
When the search for `tap` is answered with HTTP 503
And the user taps `#search-back`
Then `#search-notice` shows `503`

@web @stage-network-tools @stage-network-taps
Scenario: Defects of a search, a map tile and an elevation tile
Given the elevation tile `12/2137/1445` is answered with a pixel of 15384 m
And every search is answered with an unreadable body
And every map tile is answered with an undecodable file
And the app is launched
When the user taps `#now-button`
Then `#sun-state` shows `200, 512 × 512, 15384 m`
When the user taps `#search-back`
Then `#search-notice` shows `200, no JSON`
When the user taps `#search-clear`
Then `#search-none-found` shows `200, no image`

@web @stage-network-tools @stage-network-taps
Scenario: An elevation tile that is no WebP, and tiles of another size
Given every elevation tile is answered with an undecodable file
And the app is launched
When the user taps `#now-button`
Then `#sun-state` shows `200, no WebP`
When every elevation tile is answered with an image of 256 × 256 px
And the map tile `13/4274/2891` is answered with an image of 512 × 300 px
And the user taps `#now-button`
And the user taps `#search-clear`
Then `#sun-state` shows `200, 256 × 256, 500 m`
And `#search-none-found` shows `200, 512 × 300`

@web @stage-network-tools @stage-network-taps
Scenario: A fresh tile comes from the cache, a stale one is revalidated, a changed one is new
Given the map tile `13/4274/2891` is answered with the header `Cache-Control: max-age=60`
And the map tile `13/4274/2891` is answered with the header `Last-Modified: Sat, 13 Dec 2025 10:00:00 GMT`
And the app is launched
When the user taps `#search-clear`
Then `#search-none-found` shows `200 cache-control: max-age=60 last-modified: Sat, 13 Dec 2025 10:00:00 GMT, 256 × 256`
When 59 s pass
And the user taps `#search-clear`
Then exactly 1 request for the map tile `13/4274/2891` has been sent
When 1 s passes
And the user taps `#search-clear`
Then `#search-none-found` shows `200 cache-control: max-age=60 last-modified: Sat, 13 Dec 2025 10:00:00 GMT, 256 × 256`
And exactly 2 requests for the map tile `13/4274/2891` have been sent
And the last request for the map tile `13/4274/2891` carried the header `If-Modified-Since: Sat, 13 Dec 2025 10:00:00 GMT`
When the map tile `13/4274/2891` changes on the server
And 60 s pass
And the user taps `#search-clear`
Then `#search-none-found` shows `200 cache-control: max-age=60 last-modified: Sun, 21 Dec 2025 11:01:01 GMT, 256 × 256`
And exactly 3 requests for the map tile `13/4274/2891` have been sent
And the last request for the map tile `13/4274/2891` carried the header `If-Modified-Since: Sat, 13 Dec 2025 10:00:00 GMT`
When the user taps `#settings-button`
Then exactly 4 requests for the map tile `13/4274/2891` have been sent
And the last request for the map tile `13/4274/2891` carried no header `If-Modified-Since`

@web @stage-network-tools @stage-network-taps
Scenario: A changed elevation tile gets a new ETag and new content
Given the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
And the app is launched
When the user taps `#now-button`
Then `#sun-state` shows `200, 512 × 512, 500 m`
When the elevation tile `12/2137/1445` changes on the server
And the user taps `#now-button`
Then `#sun-state` shows `200, 512 × 512, 500.00390625 m`
And exactly 2 requests for the elevation tile `12/2137/1445` have been sent
And the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
When the user taps `#now-button`
Then `#sun-state` shows `200, 512 × 512, 500.00390625 m`
And exactly 3 requests for the elevation tile `12/2137/1445` have been sent
And the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1-changed-1"`

@web @stage-network-tools @stage-network-taps
Scenario: A tile is answered with a file of a size
Given the map tile `13/4274/2891` is answered with files of 64 KiB
And the app is launched
When the user taps `#date-button`
Then `#sunshine-headline` shows `200, 65536 bytes, 256 × 256`

@web @stage-network-tools @stage-network-taps
Scenario: A search is answered with places
Given every search is answered with these places:
| osm | lat | lon | key | value | name | countrycode | extent |
| N31664302 | 46.57763 | 8.00547 | natural | peak | Eiger | CH | 7.9, 46.6, 8.1, 46.5 |
| W12 | -41.3 | -72.3 | | | <blank> | | |
And the app is launched
When the user taps `#search-back`
Then `#search-notice` shows `200 cache-control: max-age=3600, 2 places: Eiger N31664302 at 46.57763, 8.00547; W12 at -41.3, -72.3`

@web @fails-at-1
Scenario: A status that is no HTTP status fails
Given every search is answered with HTTP 99

@web @fails-at-1
Scenario: A header without a value fails
Given every map tile is answered with the header `Cache-Control`

@web @fails-at-1
Scenario: Places without a longitude fail
Given every search is answered with these places:
| osm | lat |
| N1 | 46.5 |

@web @fails-at-1
Scenario: A search is answered with no file of a size
Given every search is answered with files of 64 KiB

@web @stage-network-tools @stage-network-taps @fails-at-3
Scenario: A pixel of a height is no defect of a map tile
Given every map tile is answered with a pixel of 3 m
And the app is launched
When the user taps `#search-clear`
