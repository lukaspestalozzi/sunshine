# The self-test of the steps 5 to 19 and of the request checks (STEPS 6.2 and 6.13, design D6.7).
# The stub's `request <url>` sends a GET, with the header after the address if one is written;
# `#stub-answer` shows how the last answer went: `connected`, the status with the size, or the failure.
Feature: network

@ios
Scenario: Step 5 takes the network away and gives it back
Given the device is offline
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `failed: offline`
When the device goes online
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: found `failed: offline`
Scenario: Step 5 is seen when a request fails offline
Given the app is launched
When the device goes offline
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
Scenario: Step 6 is online
Given the device is online through mobile data
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: found `200, 42 bytes`
Scenario: Step 6 is seen when offline is expected
Given the device is offline
And the app is launched
When the device goes online through mobile data
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `failed: offline`

@ios
Scenario: Step 7 fails every request with a network error
Given the device is connected to a network without internet access
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `failed: network`

@ios
@expect-fail: found `failed: network`
Scenario: Step 7 is seen when a request must succeed
Given the app is launched
When the device goes connected to a network without internet access
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
Scenario: Step 8 answers with a status, for the requests it names
Given the elevation tile `12/2137/1445` is answered with HTTP 404
And every map tile of zoom 12 to 13 is answered with HTTP 503 and the header `Retry-After: 30`
And the app is launched
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `404, 0 bytes`
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then `#stub-answer` shows `503, 0 bytes`
When the stub does `request https://tile.opentopomap.org/14/8549/5783.png`
Then `#stub-answer` shows `200, 2955 bytes`

@ios
Scenario: Step 8 answers the next requests only
Given the next 2 requests to `photon.komoot.io` are answered with HTTP 429
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `429, 0 bytes`
When the stub does `request https://photon.komoot.io/api/?q=eige`
Then `#stub-answer` shows `429, 0 bytes`
When the stub does `request https://photon.komoot.io/api/?q=eiger`
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: found `500, 0 bytes`
Scenario: Step 8 is seen when an error comes
Given every search is answered with HTTP 500
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
Scenario: Step 9 answers at its instant and not before
Given every search is answered after 1.5 s
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And 1499 ms pass
Then `200, 42 bytes` is not shown
When 1 ms passes
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: found `200, 42 bytes`
Scenario: Step 9 is seen when an answer comes too early
Given every search is answered after 1 s
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And 1 s passes
Then `#stub-answer` shows `connected`

@ios
Scenario: Step 10 takes the request and sends nothing
Given every map tile is not answered
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And 1 h passes
Then `#stub-answer` shows `connected`

@ios
@expect-fail: found `connected`
Scenario: Step 10 is seen when an answer must come
Given the map tile `13/4274/2891` is not answered
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then `#stub-answer` shows `200, 2955 bytes`

@ios
Scenario: Step 11 makes no connection, and step 13 does not make one
Given every search is not accepted
And the app is launched
When the stub does `text stub-answer nothing`
And the stub does `request https://photon.komoot.io/api/?q=eig`
And the held requests to `photon.komoot.io` are answered
And 1 h passes
Then `#stub-answer` shows `nothing`

@ios
@expect-fail: found `nothing`
Scenario: Step 11 is seen when a connection must stand
Given every search is not accepted
And the app is launched
When the stub does `text stub-answer nothing`
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `connected`

@ios
Scenario: Step 12 fails the request at once
Given every elevation tile fails with a network error
And the app is launched
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `failed: network`

@ios
@expect-fail: found `failed: network`
Scenario: Step 12 is seen when an answer must come
Given every elevation tile of zoom 12 fails with a network error
And the app is launched
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `404, 0 bytes`

@ios
Scenario: Step 13 answers the held requests by their other rules, and leaves the rule
Given every search is answered with HTTP 503
And every search is not answered
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And 2 s pass
Then `#stub-answer` shows `connected`
When the held requests to `tiles.mapterhorn.com` are answered
Then `#stub-answer` shows `connected`
When the held requests to `photon.komoot.io` are answered
Then `#stub-answer` shows `503, 0 bytes`
When the stub does `request https://photon.komoot.io/api/?q=eige`
Then `#stub-answer` shows `connected`

@ios
@expect-fail: found `200, 42 bytes`
Scenario: Step 13 is seen when the request must stay held
Given every search is not answered
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And the held requests to `photon.komoot.io` are answered
Then `#stub-answer` shows `connected`

@ios
Scenario: Step 14 removes the rules before it for the requests that it names
Given every elevation tile is answered with HTTP 500
And every elevation tile of zoom 14 is answered normally again
And the app is launched
When the stub does `request https://tiles.mapterhorn.com/14/8549/5783.webp`
Then `500, 0 bytes` is not shown
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `500, 0 bytes`

@ios
@expect-fail: found `200, 42 bytes`
Scenario: Step 14 is seen when the rule must hold on
Given every search is answered with HTTP 500
And the app is launched
When every search is answered normally again
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `500, 0 bytes`

@ios
Scenario: Step 15 answers with each defect
Given every search is answered with an unreadable body
And the map tile `13/4274/2891` is answered with an image of 1 × 1 px
And every elevation tile of zoom 12 is answered with an undecodable file
And every elevation tile of zoom 13 is answered with a pixel of 15384 m
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 40 bytes`
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then `#stub-answer` shows `200, 82 bytes`
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `200, 38 bytes`
When the stub does `request https://tiles.mapterhorn.com/13/4274/2891.webp`
Then `#stub-answer` shows `200, 60 bytes`

@ios
@expect-fail: found `200, 40 bytes`
Scenario: Step 15 is seen when the answer must be whole
Given every search is answered with an unreadable body
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: only an elevation tile has a pixel of a height
Scenario: Step 15 refuses a defect that the answer cannot have
Given every map tile is answered with a pixel of 9000 m

@ios
Scenario: Step 16 gives validators, which answer a conditional request with 304
Given the elevation tile `12/2137/1445` is answered with the header `ETag: "v1"`
And the map tile `13/4274/2891` is answered with the header `Last-Modified: Sat, 13 Dec 2025 10:00:00 GMT`
And the app is launched
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp If-None-Match: "v1"`
Then `#stub-answer` shows `304, 0 bytes`
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp If-None-Match: "v2"`
Then `304, 0 bytes` is not shown
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png If-Modified-Since: Sat, 13 Dec 2025 10:00:00 GMT`
Then `#stub-answer` shows `304, 0 bytes`
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png If-Modified-Since: Sat, 13 Dec 2025 09:59:59 GMT`
Then `#stub-answer` shows `200, 2955 bytes`

@ios
@expect-fail: found `304, 0 bytes`
Scenario: Step 16 is seen when a tile must come again
Given every map tile is answered with the header `ETag: "v1"`
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png If-None-Match: "v1"`
Then `#stub-answer` shows `200, 2955 bytes`

@ios
Scenario: Step 17 answers with files of the size
Given every map tile is answered with files of 716 KiB
And the elevation tile `12/2137/1445` is answered with files of 10240 KiB
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then `#stub-answer` shows `200, 733184 bytes`
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `200, 10485760 bytes`

@ios
@expect-fail: found `200, 733184 bytes`
Scenario: Step 17 is seen when the tile must be small
Given every map tile is answered with files of 716 KiB
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then `#stub-answer` shows `200, 2955 bytes`

@ios
Scenario: Step 18 answers with the places, and with none for a header alone
Given every search is answered with these places:
| osm       | lat      | lon     | name  | city    |
| N31664302 | 46.57763 | 8.00547 | Eiger | <empty> |
And the search for `eig` is answered with these places:
| osm | lat | lon |
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eiger`
Then `#stub-answer` shows `200, 194 bytes`
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: found `200, 177 bytes`
Scenario: Step 18 is seen when no place must come
Given every search is answered with these places:
| osm | lat      | lon     | name  |
| W2  | 46.57763 | 8.00547 | Eiger |
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eiger`
Then `#stub-answer` shows `200, 42 bytes`

@ios
Scenario: Step 19 gives a tile a new validator
Given every map tile is answered with the header `ETag: "v1"`
And the app is launched
When the map tile `13/4274/2891` changes on the server
And the stub does `request https://tile.opentopomap.org/13/4274/2892.png If-None-Match: "v1"`
Then `#stub-answer` shows `304, 0 bytes`
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png If-None-Match: "v1"`
Then `#stub-answer` shows `200, 2955 bytes`

@ios
@expect-fail: found `200, 2955 bytes`
Scenario: Step 19 is seen when the tile must be unchanged
Given the map tile `13/4274/2891` is answered with the header `ETag: "v1"`
And the app is launched
When the map tile `13/4274/2891` changes on the server
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png If-None-Match: "v1"`
Then `#stub-answer` shows `304, 0 bytes`

# The pair that isolation.feature leaves to step 10 (D6.5 point 3): the first scenario leaves a
# request that a server holds, the second fails when it sees anything of it.
@ios
Scenario: A request is held by a server
Given every search is not answered
And the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `connected`

@ios
Scenario: The next scenario has no held request, no rule and no request in its log
Given the app is launched
When the stub does `text stub-answer nothing`
And the held requests to `photon.komoot.io` are answered
And 1 min passes
Then `#stub-answer` shows `nothing`
And no search requests have been sent
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
Scenario: Step 163 counts by kind, by key and between instants
Given the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And the stub does `request https://tile.opentopomap.org/12/2137/1445.png`
And 2 s pass
And the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
And the stub does `request https://photon.komoot.io/api/?q=kleine%20scheidegg`
Then exactly 3 requests to `tile.opentopomap.org` have been sent
And exactly 2 different map tiles have been sent
And exactly 1 map tile request of zoom 10 to 12 has been sent
And at least 1 elevation tile request has been sent
And at most 2 requests for the map tile `13/4274/2891` have been sent
And exactly 1 request for the search `kleine scheidegg` has been sent
And no map tile requests have been sent between 2 s and 3 s
And exactly 1 elevation tile request has been sent between 3 s and 3 s
And exactly 1 search request has been sent between 2 s after the first request to `tile.opentopomap.org` and 9 s

@ios
@expect-fail: found 2, not exactly 1
Scenario: Step 163 fails for another count
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And the stub does `request https://photon.komoot.io/api/?q=eige`
Then exactly 1 search request has been sent

@ios
@expect-fail: found 1 from 1.000 s to 2.000 s, not exactly 0
Scenario: Step 163 fails for a request at the end of the range
Given the app is launched
When 1 s passes
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then no search requests have been sent between 1 s and 2 s

@ios
Scenario: Step 164 finds an address
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=kleine%20scheidegg`
Then a request to `https://photon.komoot.io/api/?q=kleine%20scheidegg` has been sent

@ios
@expect-fail: no request has that address
Scenario: Step 164 compares the address as it was sent
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=kleine%20scheidegg`
Then a request to `https://photon.komoot.io/api/?q=kleine scheidegg` has been sent

@ios
Scenario: Step 165 passes when every address has the form
Given the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And the stub does `request https://tile.opentopomap.org/6/33/22.png`
Then every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

@ios
@expect-fail: a request had the address https://tile.opentopomap.org/6/33/22.png?v=1
Scenario: Step 165 fails for one address of another form
Given the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And the stub does `request https://tile.opentopomap.org/6/33/22.png?v=1`
Then every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

@ios
@expect-fail: nothing to check
Scenario: Step 165 fails without a request
Given the app is launched
Then every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

@ios
Scenario: Step 166 reads the first and the last request
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And the stub does `request https://photon.komoot.io/api/?q=eiger`
Then the first request to `photon.komoot.io` was `https://photon.komoot.io/api/?q=eig`
And the last request to `photon.komoot.io` was `https://photon.komoot.io/api/?q=eiger`

@ios
@expect-fail: it was https://photon.komoot.io/api/?q=eig
Scenario: Step 166 fails for another address
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then the first request to `photon.komoot.io` was `https://photon.komoot.io/api/?q=eiger`

@ios
Scenario: Step 167 compares the instant, with and without a tolerance
Given the app is launched
When 1500 ms pass
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then the first request for the search `eig` was sent at 2.5 s
And the first request for the search `eig` was sent at 2 s (±500 ms)
And the first request for the search `eig` was sent at 2025-12-21 12:00:02 (±0.5 s)

@ios
@expect-fail: it was sent at 1.000 s, not 1.001 s
Scenario: Step 167 is exact without a tolerance
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then the first request for the search `eig` was sent at 1.001 s

@ios
Scenario: Step 168 compares two requests
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And 1 s passes
And the stub does `request https://photon.komoot.io/api/?q=eige`
Then the first request for the search `eige` was sent at least 1 s after the first request for the search `eig`

@ios
@expect-fail: it was sent 999 ms after it
Scenario: Step 168 fails for a shorter time
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And 999 ms pass
And the stub does `request https://photon.komoot.io/api/?q=eige`
Then the first request for the search `eige` was sent at least 1 s after the first request for the search `eig`

@ios
Scenario: Step 169 passes for gaps that grow
Given the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And 1 s passes
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And 1001 ms pass
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before

@ios
@expect-fail: the gaps are 2000 ms, 2000 ms
Scenario: Step 169 fails for gaps that stay
Given the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And 2 s pass
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And 2 s pass
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before

@ios
Scenario: Step 170 reads every request's headers
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And the stub does `request https://photon.komoot.io/api/?q=eige Accept: application/json`
Then every request to `photon.komoot.io` carried the header `User-Agent: stub/1`
And every request to `photon.komoot.io` carried the header `user-agent`
And no request to `photon.komoot.io` carried the header `Cookie`
And no request to `photon.komoot.io` carried the header `Accept: text/html`

@ios
@expect-fail: did not carry it
Scenario: Step 170 fails for one request without the header
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig Accept: application/json`
And the stub does `request https://photon.komoot.io/api/?q=eige`
Then every request to `photon.komoot.io` carried the header `Accept`

@ios
@expect-fail: carried it; its headers: Cookie: a=b, User-Agent: stub/1
Scenario: Step 170 fails for one request with a header that none may carry
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig Cookie: a=b`
Then no request to `photon.komoot.io` carried the header `Cookie`

@ios
Scenario: Step 171 compares the beginning of a header
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then every request to `photon.komoot.io` carried a header `User-Agent` that starts with `stub/`

@ios
@expect-fail: its headers: User-Agent: stub/1
Scenario: Step 171 fails for another beginning
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
Then every request to `photon.komoot.io` carried a header `User-Agent` that starts with `Sunshine/`

@ios
Scenario: Step 172 reads one request's headers
Given the app is launched
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
And the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp If-None-Match: "v1"`
Then the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v1"`
And the last request for the elevation tile `12/2137/1445` carried no header `If-None-Match: "v2"`
And the first request for the elevation tile `12/2137/1445` carried no header `If-None-Match`

@ios
@expect-fail: it did not carry it
Scenario: Step 172 fails for another value
Given the app is launched
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp If-None-Match: "v1"`
Then the last request for the elevation tile `12/2137/1445` carried the header `If-None-Match: "v2"`

@ios
@expect-fail: no such request has been sent
Scenario: Step 172 fails without the request
Given the app is launched
Then the first request to `photon.komoot.io` carried no header `Cookie`

@ios
Scenario: Step 174 counts the requests in progress, and no longer those that have ended
Given every map tile is answered after 1 s
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And the stub does `request https://tile.opentopomap.org/13/4274/2892.png`
And 1 s passes
And the stub does `request https://tile.opentopomap.org/13/4274/2893.png`
And the stub does `cancel`
And the stub does `request https://tile.opentopomap.org/13/4274/2894.png`
Then at most 2 requests to `tile.opentopomap.org` were in progress at the same time

@ios
@expect-fail: 3 were in progress when https://tile.opentopomap.org/13/4274/2893.png was sent at 2.000 s
Scenario: Step 174 fails for one too many
Given every map tile is not answered
And the app is launched
When the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
And the stub does `request https://tile.opentopomap.org/13/4274/2892.png`
And 1 s passes
And the stub does `request https://tile.opentopomap.org/13/4274/2893.png`
Then at most 2 requests to `tile.opentopomap.org` were in progress at the same time

@ios
Scenario: Step 175 counts in every window
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And 1 s passes
And the stub does `request https://photon.komoot.io/api/?q=eige`
And 1 s passes
And the stub does `request https://photon.komoot.io/api/?q=eiger`
Then at most 1 requests to `photon.komoot.io` were sent in any 1 s window
And at most 2 requests to `photon.komoot.io` were sent in any 2 s window

@ios
@expect-fail: 2 were sent in the window that begins at 1.500 s
Scenario: Step 175 fails for a window that begins between two seconds
Given the app is launched
When 500 ms pass
And the stub does `request https://photon.komoot.io/api/?q=eig`
And 999 ms pass
And the stub does `request https://photon.komoot.io/api/?q=eige`
Then at most 1 requests to `photon.komoot.io` were sent in any 1 s window

@ios
Scenario: Step 176 lets the rounded bias and the tiles pass
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10`
And the stub does `request https://tile.opentopomap.org/13/4274/2891.png`
Then no request contained the coordinates of Interlaken

@ios
@expect-fail: holds 46.69
Scenario: Step 176 fails for a latitude rounded to 2 decimals
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig&lat=46.69&lon=7.9`
Then no request contained the coordinates of Interlaken

@ios
Scenario: Step 262 compares the parameters in any order
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?limit=10&q=kleine%20scheidegg&lat=46.70&lon=-7.9`
Then the first request for the search `kleine scheidegg` had the query parameters:
| name  | value             |
| q     | kleine scheidegg  |
| lat   | 46.7              |
| lon   | -7.9              |
| limit | 10                |

@ios
@expect-fail: also `lang=de`
Scenario: Step 262 fails for a parameter more
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eiger&lang=de`
Then the first request for the search `eiger` had the query parameters:
| name  | value |
| q     | eiger |

@ios
@expect-fail: no parameter `limit`
Scenario: Step 262 fails for a parameter less
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eiger`
Then the first request for the search `eiger` had the query parameters:
| name  | value |
| q     | eiger |
| limit | 10    |
