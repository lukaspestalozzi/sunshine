Feature: selftest-network

  # The network's steps of package 05 against the stub (design D6.2, GEN-13): the device's network
  # (5 to 7), the servers' answer rules (8 to 19) and the request checks (163 to 176, 262), each
  # passing and failing. The stub shows what it receives through the platform: the answers'
  # status, headers, size and decoded image, and the network as an app reads it. The stage is
  # stages/network.json. The launch (σ) puts S at 1 s.

  # --- 5 to 7: the device's network ---

  @android @stage-network
  Scenario: Step 5 takes the device offline and online again: the platform reports it and requests fail at once
    Given the app is launched
    Then `#search-notice` shows `net: online`
    When the device goes offline
    Then `#search-notice` shows `net: online offline`
    When the user taps `#overlay-toggle`
    Then `#offline-notice` shows `offline`
    When the user taps `#now-button`
    Then `#sunshine-headline` shows `log map:failed reason=offline`
    And exactly 1 request to `tile.opentopomap.org` has been sent
    When the device goes online
    And the user taps `#now-button`
    And the user taps `#overlay-toggle`
    Then `#search-notice` shows `net: online offline online`
    And `#offline-notice` shows `online`
    And `#sunshine-headline` shows `log map:failed reason=offline map:connected map:200`

  @android @stage-network
  Scenario: Step 5 before the launch: an app that starts offline gets no network
    Given the device is offline
    And the app is launched
    When the user taps `#overlay-toggle`
    Then `#offline-notice` shows `offline`
    And `#search-notice` shows `net:`
    When the device goes online
    Then `#search-notice` shows `net: online`

  # fails with: the device is already online, so it cannot go online
  @android @stage-network @fails-at-2
  Scenario: Step 5 fails when the device goes online and is online
    Given the app is launched
    When the device goes online

  # fails with: the device is already offline, so it cannot go offline
  @android @stage-network @fails-at-2
  Scenario: Step 5 fails when the device goes offline and is offline
    Given the device is offline
    When the device goes offline

  @android @stage-network
  Scenario: Step 6 puts the device on mobile data: online and metered
    Given the device is online through mobile data
    And the app is launched
    When the user taps `#overlay-toggle`
    And the user taps `#now-button`
    Then `#offline-notice` shows `online metered`
    And `#search-notice` shows `net: online metered`
    And `#sunshine-headline` shows `log map:connected map:200`
    When the device goes online
    Then `#search-notice` shows `net: online metered online`

  # fails with: the device is already online through mobile data, so it cannot go online through mobile data
  @android @stage-network @fails-at-2
  Scenario: Step 6 fails when the device goes onto mobile data and is on it
    Given the device is online through mobile data
    When the device goes online through mobile data

  @android @stage-network
  Scenario: Step 7 connects the device to a network without internet access: not online, and requests fail at once
    Given the app is launched
    When the device goes connected to a network without internet access
    And the user taps `#overlay-toggle`
    And the user taps `#now-button`
    Then `#search-notice` shows `net: online offline`
    And `#offline-notice` shows `offline`
    And `#sunshine-headline` shows `log map:failed reason=no internet access`
    When the device goes online
    And the user taps `#now-button`
    Then `#search-notice` shows `net: online offline online`
    And `#sunshine-headline` shows `log map:failed reason=no internet access map:connected map:200`

  # fails with: the device is already connected to a network without internet access
  @android @stage-network @fails-at-2
  Scenario: Step 7 fails when the device goes onto a network without internet access and is on one
    Given the device is connected to a network without internet access
    When the device goes connected to a network without internet access

  # --- 8 to 19: the servers' answer rules ---

  @android @stage-network
  Scenario: Step 8 answers the next request with a status and its header, then the default again
    Given the next request to `tile.opentopomap.org` is answered with HTTP 503 and the header `Retry-After: 30`
    And the app is launched
    When the user taps `#search-clear`
    And the user taps `#search-clear`
    Then `#selected-time` shows `map m:503 retry-after=30 content-type=text/plain image=none m:200 retry-after=none content-type=image/png image=256x256`

  @android @stage-network
  Scenario: Step 8 answers every search with a status
    Given every search is answered with HTTP 404
    And the app is launched
    When the user taps `#details-toggle`
    And the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log search:404 places=none search:404 places=none`

  # fails with: HTTP 99 is no final status of HTTP (200 to 599)
  @android @stage-network @fails-at-1
  Scenario: Step 8 fails on a status that HTTP has not
    Given every map tile is answered with HTTP 99

  @android @stage-network
  Scenario: Step 9 delays the answer: until then the request is in progress
    Given every map tile is answered after 2 s
    And the app is launched
    When the user taps `#now-button`
    And 1.999 s pass
    Then `#sunshine-headline` shows `log map:connected`
    When 1 ms passes
    Then `#sunshine-headline` shows `log map:connected map:200`

  # fails with: `the next 0 requests` names no request
  @android @stage-network @fails-at-1
  Scenario: Step 9 fails on no requests
    Given the next 0 requests to `tile.opentopomap.org` are answered after 2 s

  @android @stage-network
  Scenario: Steps 10 and 13 hold requests until they are released, then answer them by their other rules
    Given every map tile is answered with HTTP 500
    And every map tile is not answered
    And the app is launched
    When the user taps `#now-button`
    And 60 s pass
    Then `#sunshine-headline` shows `log map:connected`
    When the held requests to `tile.opentopomap.org` are answered
    Then `#sunshine-headline` shows `log map:connected map:500`
    When every map tile is answered normally again
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log map:connected map:500 map:connected map:200`

  # fails with: `the next 0 requests` names no request
  @android @stage-network @fails-at-1
  Scenario: Step 10 fails on no requests
    Given the next 0 requests to `photon.komoot.io` are not answered

  # fails with: `photon.komoot.io` has held no request in this scenario (step 10), so there is nothing to answer
  @android @stage-network @fails-at-2
  Scenario: Step 13 fails when the server has held no request
    Given the app is launched
    When the held requests to `photon.komoot.io` are answered

  @android @stage-network
  Scenario: Step 11 accepts no connection: the request gets nothing at all
    Given every map tile is not accepted
    And the app is launched
    When the user taps `#now-button`
    And 60 s pass
    Then `#sunshine-headline` shows `log`
    And exactly 1 map tile request has been sent

  # fails with: `the next 0 requests` names no request
  @android @stage-network @fails-at-1
  Scenario: Step 11 fails on no requests
    Given the next 0 requests to `tile.opentopomap.org` are not accepted

  @android @stage-network
  Scenario: Step 12 fails the next request at once with a network error
    Given the next request to `tile.opentopomap.org` fails with a network error
    And the app is launched
    When the user taps `#now-button`
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log map:failed reason=network error map:connected map:200`

  # fails with: `the next 0 requests` names no request
  @android @stage-network @fails-at-1
  Scenario: Step 12 fails on no requests
    Given the next 0 requests to `tile.opentopomap.org` fail with a network error

  @android @stage-network
  Scenario: Step 14 removes the rules given before for the requests it names
    Given every map tile is answered with HTTP 500
    And the app is launched
    When the user taps `#now-button`
    And the map tile `13/4274/2891` is answered normally again
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log map:connected map:500 map:connected map:200`

  # fails with: no rule given before applies to every search, so none can be removed
  @android @stage-network @fails-at-1
  Scenario: Step 14 fails when no rule was given for the requests
    Given every search is answered normally again

  @android @stage-network
  Scenario: Step 15 answers with defects that the app finds only in the body
    Given every elevation tile is answered with an unreadable body
    And the app is launched
    When the user taps `#storage-map`
    And every elevation tile is answered with an undecodable file
    And the user taps `#storage-map`
    Then `#details-day-length` shows `file f:200 content-type=image/webp image=none pixel=none f:200 content-type=image/webp image=none pixel=none`
    When every elevation tile is answered with an image of 256 × 256 px
    And the user taps `#storage-map`
    And every elevation tile is answered with a pixel of -1001 m
    And the user taps `#storage-map`
    And every elevation tile is answered with a pixel of 15383.5 m
    And the user taps `#storage-map`
    Then `#details-day-length` shows `file f:200 content-type=image/webp image=none pixel=none f:200 content-type=image/webp image=none pixel=none f:200 content-type=image/webp image=256x256 pixel=500 f:200 content-type=image/webp image=512x512 pixel=-1001 f:200 content-type=image/webp image=512x512 pixel=15383.5`

  @android @stage-network
  Scenario: Step 15 answers map tiles with an undecodable file
    Given every map tile is answered with an undecodable file
    And the app is launched
    When the user taps `#search-clear`
    Then `#selected-time` shows `map m:200 retry-after=none content-type=image/png image=none`

  # fails with: an undecodable file is a defect of tiles, not of every search
  @android @stage-network @fails-at-1
  Scenario: Step 15 fails on a defect that the requests cannot have
    Given every search is answered with an undecodable file

  @android @stage-network
  Scenario: Step 16 adds headers to the answers, and a conditional request that names the ETag gets 304
    Given the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
    And the elevation tile `12/2137/1445` is answered with the header `Cache-Control: max-age=60`
    And the map tile `13/4274/2891` is answered with the header `Last-Modified: Sat, 13 Dec 2025 10:00:00 GMT`
    And the app is launched
    When the user taps `#settings-button`
    Then `#details-altitude` shows `elev e:200 etag="v1" last-modified=none cache-control=max-age=60`
    When the user taps `#attribution-button`
    And the user taps `#storage-elevation`
    Then `#coordinates-text` shows `cond c:304 etag="v1" ims:304 last-modified=Sat, 13 Dec 2025 10:00:00 GMT`

  # fails with: the header `ETag` has no value: a server sends `Name: value`
  @android @stage-network @fails-at-1
  Scenario: Step 16 fails on a header without a value
    Given every map tile is answered with the header `ETag`

  @android @stage-network
  Scenario: Step 17 answers with valid images padded to the size
    Given the elevation tile `12/2137/1445` is answered with files of 400 KiB
    And the app is launched
    When the user taps `#download-button`
    Then `#download-info` shows `size z:200 size=409600 image=512x512`

  # fails with: files of a size are tiles (step 17), not every search
  @android @stage-network @fails-at-1
  Scenario: Step 17 fails for searches
    Given every search is answered with files of 10 KiB

  @android @stage-network
  Scenario: Step 18 answers a search with the places of the table, in order
    Given the search for `eiger` is answered with these places:
      | osm       | lat     | lon    | name  | key     | value | countrycode |
      | N31664302 | 46.5775 | 8.0053 | Eiger | natural | peak  | CH          |
      | N2        | 46.5584 | 7.9970 | Mönch | natural | peak  |             |
    And the app is launched
    When the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log search:200 places=2 Eiger,Mönch`

  @android @stage-network
  Scenario: Step 18 with a header row alone answers with no places
    Given every search is answered with these places:
      | osm | lat | lon |
    And the app is launched
    When the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log search:200 places=0`

  # fails with: the places cannot be read: the places need the column `lat`
  @android @stage-network @fails-at-1
  Scenario: Step 18 fails on places without a latitude
    Given every search is answered with these places:
      | osm | lon |
      | N1  | 8.0 |

  # The plain's tile is 32 bytes; changed, 68: the extended header (18) and the change's chunk (18) added.
  @android @stage-network
  Scenario: Step 19 changes a tile and its validators, so that the conditional request gets 200
    Given the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
    And the app is launched
    When the user taps `#attribution-button`
    And the user taps `#download-button`
    Then `#coordinates-text` shows `cond c:304 etag="v1"`
    When the elevation tile `12/2137/1445` changes on the server
    And the user taps `#attribution-button`
    And the user taps `#download-button`
    Then `#coordinates-text` shows `cond c:304 etag="v1" c:200 etag="v1.c1"`
    And `#download-info` shows `size z:200 size=32 image=512x512 z:200 size=68 image=512x512`

  # fails with: the elevation tile `12/2137/1445` is answered with HTTP 404, so it is not published and cannot change
  @android @stage-network @fails-at-2
  Scenario: Step 19 fails on a tile that is not published
    Given the elevation tile `12/2137/1445` is answered with HTTP 404
    When the elevation tile `12/2137/1445` changes on the server

  # --- 163 to 176 and 262: the request checks ---

  @android @stage-network
  Scenario: Step 163 counts the requests of a kind, also within a range with both ends included
    Given the app is launched
    When the user taps `#sun-symbol`
    And 2 s pass
    And the user taps `#now-button`
    Then exactly 4 requests to `tile.opentopomap.org` have been sent
    And exactly 4 map tile requests of zoom 13 have been sent
    And no map tile requests of zoom 14 to 24 have been sent
    And exactly 3 different map tiles of zoom 13 have been sent
    And exactly 2 requests for the map tile `13/4274/2891` have been sent
    And exactly 3 requests to `tile.opentopomap.org` have been sent between 0 s and 1 s
    And exactly 1 request to `tile.opentopomap.org` has been sent between 1.001 s and 3 s
    And exactly 4 map tile requests have been sent between 1 s and 3 s
    And exactly 1 request for the map tile `13/4274/2891` has been sent between 0 s and 1 s after the first request for the map tile `13/4276/2891`
    And no search requests have been sent

  # fails with: 4 such requests have been sent, expected exactly 3
  @android @stage-network @fails-at-5
  Scenario: Step 163 fails when the count differs
    Given the app is launched
    When the user taps `#sun-symbol`
    And 2 s pass
    And the user taps `#now-button`
    Then exactly 3 requests to `tile.opentopomap.org` have been sent

  # fails with: names a request that has not been sent, so the instant is unknown
  @android @stage-network @fails-at-3
  Scenario: Step 163 fails on a range from a request that has not been sent
    Given the app is launched
    When the user taps `#now-button`
    Then no requests to `tile.opentopomap.org` have been sent between 0 s and 1 s after the first request to `photon.komoot.io`

  @android @stage-network
  Scenario: Step 164 finds a request with exactly that address
    Given the app is launched
    When the user taps `#details-toggle`
    Then a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent

  # fails with: no request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9` has been sent
  @android @stage-network @fails-at-3
  Scenario: Step 164 fails when no request has exactly that address
    Given the app is launched
    When the user taps `#details-toggle`
    Then a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9` has been sent

  @android @stage-network
  Scenario: Step 165 holds every address to its form
    Given the app is launched
    When the user taps `#sun-symbol`
    And the user taps `#details-toggle`
    Then every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
    And every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?<name1>=<value1>&<name2>=<value2>&<name3>=<value3>&<name4>=<value4>`

  # fails with: 1 of 2 requests to `tile.opentopomap.org` have another address than the form
  @android @stage-network @fails-at-4
  Scenario: Step 165 fails on an address of another form
    Given the app is launched
    When the user taps `#now-button`
    And the user taps `#time-tape`
    Then every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

  # fails with: no request to `photon.komoot.io` has been sent, so none has an address of the form
  @android @stage-network @fails-at-2
  Scenario: Step 165 fails when no request was sent
    Given the app is launched
    Then every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?<name>=<value>`

  @android @stage-network
  Scenario: Step 166 reads a request's address
    Given the app is launched
    When the user taps `#sun-symbol`
    Then the first request to `tile.opentopomap.org` was `https://tile.opentopomap.org/13/4274/2891.png`
    And the last request to `tile.opentopomap.org` was `https://tile.opentopomap.org/13/4276/2891.png`

  # fails with: the last request to `tile.opentopomap.org` was `https://tile.opentopomap.org/13/4276/2891.png`, expected `https://tile.opentopomap.org/13/4274/2891.png`
  @android @stage-network @fails-at-3
  Scenario: Step 166 fails on another address
    Given the app is launched
    When the user taps `#sun-symbol`
    Then the last request to `tile.opentopomap.org` was `https://tile.opentopomap.org/13/4274/2891.png`

  # fails with: the first request to `photon.komoot.io` has not been sent
  @android @stage-network @fails-at-2
  Scenario: Step 166 fails on a request that has not been sent
    Given the app is launched
    Then the first request to `photon.komoot.io` was `https://photon.komoot.io/api/?q=eiger`

  @android @stage-network
  Scenario: Step 167 reads when a request was sent, exactly or within a tolerance
    Given the app is launched
    When the user taps `#now-button`
    And 0.25 s pass
    And the user taps `#date-button`
    Then the first request to `tile.opentopomap.org` was sent at 1 s
    And the first request to `tile.opentopomap.org` was sent at 2025-12-21 12:00:01
    And the first request to `tiles.mapterhorn.com` was sent at 1.25 s
    And the first request to `tiles.mapterhorn.com` was sent at 1 s (±250 ms)
    And the first request to `tiles.mapterhorn.com` was sent at 0.25 s after the first request to `tile.opentopomap.org`

  # fails with: the first request to `tiles.mapterhorn.com` was sent at 1.25 s, expected 1.5 s (±0.2 s)
  @android @stage-network @fails-at-5
  Scenario: Step 167 fails outside the tolerance
    Given the app is launched
    When the user taps `#now-button`
    And 0.25 s pass
    And the user taps `#date-button`
    Then the first request to `tiles.mapterhorn.com` was sent at 1.5 s (±0.2 s)

  @android @stage-network
  Scenario: Step 168 orders requests, at one instant by the order of sending
    Given the app is launched
    When the user taps `#sun-symbol`
    And 2 s pass
    And the user taps `#now-button`
    Then the first request for the map tile `13/4275/2891` was sent at least 0 s after the first request for the map tile `13/4274/2891`
    And the last request for the map tile `13/4274/2891` was sent at least 2 s after the first request for the map tile `13/4276/2891`

  # fails with: was sent at the same instant and before the first request for the map tile `13/4275/2891`
  @android @stage-network @fails-at-3
  Scenario: Step 168 fails on a request sent before the other at the same instant
    Given the app is launched
    When the user taps `#sun-symbol`
    Then the first request for the map tile `13/4274/2891` was sent at least 0 s after the first request for the map tile `13/4275/2891`

  # fails with: was sent 2 s after the first request for the map tile `13/4276/2891`
  @android @stage-network @fails-at-5
  Scenario: Step 168 fails on a request sent too soon after the other
    Given the app is launched
    When the user taps `#sun-symbol`
    And 2 s pass
    And the user taps `#now-button`
    Then the last request for the map tile `13/4274/2891` was sent at least 2.5 s after the first request for the map tile `13/4276/2891`

  @android @stage-network
  Scenario: Step 169 holds the gaps between a tile's requests growing
    Given the app is launched
    When the user taps `#sun-line`
    And 6 s pass
    Then exactly 4 requests for the map tile `13/4274/2891` have been sent
    And the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before

  # fails with: the requests for the map tile `13/4274/2891` were sent with the gaps 1 s, 1 s: gap 2 is not longer than the one before
  @android @stage-network @fails-at-4
  Scenario: Step 169 fails on gaps that do not grow
    Given the app is launched
    When the user taps `#debug-box`
    And 2 s pass
    Then the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before

  # fails with: the requests for the map tile `13/4274/2891` were sent with the gaps 1 s, 2 s, 3 s: gap 1 is shorter than 2 s
  @android @stage-network @fails-at-4
  Scenario: Step 169 fails on a gap that is too short
    Given the app is launched
    When the user taps `#sun-line`
    And 6 s pass
    Then the requests for the map tile `13/4274/2891` were sent at least 2 s apart, each gap longer than the one before

  # fails with: 1 request for the map tile `13/4274/2891` was sent, so there is no gap between them
  @android @stage-network @fails-at-3
  Scenario: Step 169 fails on a single request
    Given the app is launched
    When the user taps `#now-button`
    Then the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before

  @android @stage-network
  Scenario: Step 170 checks a header on every request or on none, with the app's version and id
    Given the app is launched
    When the user taps `#details-toggle`
    And the user taps `#now-button`
    Then every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
    And every request to `tile.opentopomap.org` carried the header `user-agent`
    And no request to `photon.komoot.io` carried the header `Cookie`
    And no request to `tile.opentopomap.org` carried the header `User-Agent: Mozilla/5.0`
    And no request to `tiles.mapterhorn.com` carried the header `User-Agent`

  # fails with: 1 of 1 requests to `tile.opentopomap.org` did not carry the header `Referer`
  @android @stage-network @fails-at-3
  Scenario: Step 170 fails when a request lacks the header
    Given the app is launched
    When the user taps `#now-button`
    Then every request to `tile.opentopomap.org` carried the header `Referer`

  # fails with: 1 of 1 requests to `photon.komoot.io` carried the header `User-Agent`, expected none
  @android @stage-network @fails-at-3
  Scenario: Step 170 fails when a request carries the header
    Given the app is launched
    When the user taps `#details-toggle`
    Then no request to `photon.komoot.io` carried the header `User-Agent`

  # fails with: no request to `tiles.mapterhorn.com` has been sent, so none carried the header
  @android @stage-network @fails-at-2
  Scenario: Step 170 fails on every request when none was sent
    Given the app is launched
    Then every request to `tiles.mapterhorn.com` carried the header `User-Agent`

  @android @stage-network
  Scenario: Step 171 checks the start of a header on every request
    Given the app is launched
    When the user taps `#details-toggle`
    Then every request to `photon.komoot.io` carried a header `User-Agent` that starts with `Sunshine/<version> (Android;`

  # fails with: 1 of 1 requests to `photon.komoot.io` carried no header `User-Agent` that starts with `Mozilla/`
  @android @stage-network @fails-at-3
  Scenario: Step 171 fails when the header starts otherwise
    Given the app is launched
    When the user taps `#details-toggle`
    Then every request to `photon.komoot.io` carried a header `User-Agent` that starts with `Mozilla/`

  @android @stage-network
  Scenario: Step 172 checks a header of one request
    Given the app is launched
    When the user taps `#details-toggle`
    And the user taps `#attribution-button`
    Then the first request to `photon.komoot.io` carried the header `User-Agent`
    And the first request to `photon.komoot.io` carried no header `If-None-Match`
    And the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
    And the last request for the elevation tile `12/2137/1445` carried no header `If-None-Match: "v2"`

  # fails with: the last request for the elevation tile `12/2137/1445` carried `If-None-Match: "v1"`, expected no header `If-None-Match`
  @android @stage-network @fails-at-3
  Scenario: Step 172 fails when the request carried the header
    Given the app is launched
    When the user taps `#attribution-button`
    Then the last request for the elevation tile `12/2137/1445` carried no header `If-None-Match`

  @android @stage-network
  Scenario: Step 174 counts the requests in progress at once, by the order of the events
    Given the app is launched
    When the user taps `#sun-symbol`
    And the user taps `#date-button`
    And the user taps `#date-button`
    Then at most 3 requests to `tile.opentopomap.org` were in progress at the same time
    And at most 1 requests to `tiles.mapterhorn.com` were in progress at the same time

  # fails with: 3 requests to `tile.opentopomap.org` were in progress at the same time, expected at most 2
  @android @stage-network @fails-at-3
  Scenario: Step 174 fails when more were in progress
    Given the app is launched
    When the user taps `#sun-symbol`
    Then at most 2 requests to `tile.opentopomap.org` were in progress at the same time

  @android @stage-network
  Scenario: Step 175 counts the requests sent in any window, its end not included
    Given the app is launched
    When the user taps `#crosshair`
    And 1 s passes
    Then exactly 6 requests to `tiles.mapterhorn.com` have been sent
    And at most 3 requests to `tiles.mapterhorn.com` were sent in any 1 s window

  # fails with: 6 requests to `tiles.mapterhorn.com` were sent in a window of 1.001 s from 1 s, expected at most 5
  @android @stage-network @fails-at-4
  Scenario: Step 175 fails when a window holds more
    Given the app is launched
    When the user taps `#crosshair`
    And 1 s passes
    Then at most 5 requests to `tiles.mapterhorn.com` were sent in any 1.001 s window

  # On the emulator only: the JVM tells launches apart by the app's object graph, which the stub does
  # not build (`LocalGraphTest` covers it there); the driver tells them apart by the app's process.
  @android @emulator @stage-network
  Scenario: Step 175 counts within each launch
    Given the app is launched
    And the user taps `#now-button`
    When the app's process ends
    And the app is launched
    And the user taps `#now-button`
    Then exactly 2 requests to `tile.opentopomap.org` have been sent
    And at most 1 requests to `tile.opentopomap.org` were sent in any 60 min window

  @android @stage-network
  Scenario: Step 176 allows a coordinate with one decimal
    Given the app is launched
    When the user taps `#details-toggle`
    Then no request contained the coordinates of Interlaken

  # fails with: contained a coordinate of Interlaken (46.6863, 7.8632): its address holds `46.6863`
  @android @stage-network @fails-at-3
  Scenario: Step 176 fails on a request with the position's coordinates
    Given the app is launched
    When the user taps `#coordinates-label`
    Then no request contained the coordinates of Interlaken

  @android @stage-network
  Scenario: Step 262 compares the query parameters, numbers as numbers
    Given the app is launched
    When the user taps `#details-toggle`
    Then the first request for the search `eiger` had the query parameters:
      | name  | value |
      | lat   | 46.70 |
      | q     | eiger |
      | lon   | 7.9   |
      | limit | 10    |

  # fails with: `limit=10` is not expected
  @android @stage-network @fails-at-3
  Scenario: Step 262 fails on a parameter that the table has not
    Given the app is launched
    When the user taps `#details-toggle`
    Then the first request for the search `eiger` had the query parameters:
      | name | value |
      | q    | eiger |
      | lat  | 46.7  |
      | lon  | 7.9   |

  # fails with: no `lang` (expected `en`)
  @android @stage-network @fails-at-3
  Scenario: Step 262 fails on a parameter that the address has not
    Given the app is launched
    When the user taps `#details-toggle`
    Then the first request for the search `eiger` had the query parameters:
      | name  | value |
      | q     | eiger |
      | lat   | 46.7  |
      | lon   | 7.9   |
      | limit | 10    |
      | lang  | en    |
