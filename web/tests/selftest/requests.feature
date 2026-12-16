# The self-test of the request checks (openspec/STEPS.md 6.13: steps 163 to 176, 243 and 262).
# Written by hand, in the generator's format. The stub page sends a known set of requests through
# its own network (stage/network-log.js); each check passes on it, and fails where it should.
#
# The requests, with S from the scenario's start (the launch's settle second ends at 1 s):
#   0 s     map tiles 12/2137/1445, 12/2138/1445, 13/4274/2891; elevation tiles 12/2137/1445,
#           12/2138/1445, 12/2139/1445; the search `eiger`
#   0.5 s   elevation tile 12/2140/1445
#   1 s     map tile 13/4274/2891
#   2 s     the search `eig`
#   3 s     map tile 13/4274/2891
#   6 s     map tile 13/4274/2891
# Elevation tiles are answered after 1 s, so that four are in progress at 0.5 s.
Feature: requests

@web @stage-network-tools @stage-network-log
Scenario: The request checks pass on the requests that were sent
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then exactly 6 map tile requests have been sent
And exactly 4 map tile requests of zoom 13 have been sent
And exactly 3 different map tiles have been sent
And exactly 1 different map tiles of zoom 13 have been sent
And exactly 4 elevation tile requests have been sent
And at least 4 requests to `tiles.mapterhorn.com` have been sent
And at most 2 search requests have been sent
And exactly 1 request for the search `eig` has been sent
And exactly 4 requests for the map tile `13/4274/2891` have been sent
And exactly 1 request for the elevation tile `12/2140/1445` has been sent
And exactly 3 map tile requests have been sent between 0 s and 0.9 s
And exactly 1 map tile request has been sent between 1 s and 2.9 s
And no search requests have been sent between 0.1 s and 1.9 s
And exactly 1 search request has been sent between 2025-12-21 12:00:02 and 2025-12-21 12:00:02
And exactly 2 map tile requests have been sent between 0.5 s after the first request for the search `eiger` and 3 s after the first request for the search `eiger`
And a request to `https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10` has been sent
And every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
And every request to `photon.komoot.io` has an address of the form `https://photon.komoot.io/api/?q=<q>&lat=<lat>&lon=<lon>&limit=10`
And the first request for the search `eiger` was `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10`
And the last request to `tiles.mapterhorn.com` was `https://tiles.mapterhorn.com/12/2140/1445.webp`
And the last request for the map tile `13/4274/2891` was `https://tile.opentopomap.org/13/4274/2891.png`
And the first request for the search `eig` was sent at 2 s
And the first request for the search `eig` was sent at 2.05 s (±0.1 s)
And the first request for the search `eig` was sent at 2025-12-21 12:00:02
And the last request for the elevation tile `12/2140/1445` was sent at 0.5 s after the first request for the search `eiger`
And the first request for the search `eig` was sent at least 2 s after the first request for the search `eiger`
And the requests for the map tile `13/4274/2891` were sent at least 1 s apart, each gap longer than the one before
And every request to `photon.komoot.io` carried the header `Origin: <origin>`
And every request to `tiles.mapterhorn.com` carried the header `Origin`
And no request to `photon.komoot.io` carried the header `If-None-Match`
And every request to `tile.opentopomap.org` carried a header `Referer` that starts with `<origin>`
And the first request for the search `eig` carried the header `Origin: <origin>`
And the first request for the search `eig` carried no header `Cookie`
And no request to `tile.opentopomap.org` needed a CORS preflight
And no request to `tiles.mapterhorn.com` needed a CORS preflight
And no request to `photon.komoot.io` needed a CORS preflight
And at most 4 requests to `tiles.mapterhorn.com` were in progress at the same time
And at most 3 requests to `tile.opentopomap.org` were in progress at the same time
And at most 1 requests to `photon.komoot.io` were in progress at the same time
And at most 3 requests to `tile.opentopomap.org` were sent in any 1 s window
And at most 4 requests to `tile.opentopomap.org` were sent in any 1.01 s window
And no request contained the coordinates of Interlaken
And every request to the website's origin was for one of its built files
And the first request for the search `eiger` had the query parameters:
| name | value |
| q | eiger |
| lat | 46.7 |
| lon | 7.90 |
| limit | 10 |

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A count that is not the count fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then exactly 5 map tile requests have been sent

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A count in a range that is not the count fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then exactly 1 search request has been sent between 0.1 s and 1.9 s

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A count in a range after a request that was never sent fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then no search requests have been sent between 0 s and 1 s after the first request for the search `never`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: An address that no request had fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then a request to `https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=5` has been sent

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: An address of another form fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>.png`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: Another address of a request fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eiger` was `https://photon.komoot.io/api/?q=eiger`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: The address of a request that was never sent fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `never` was `https://photon.komoot.io/api/?q=never`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: Another instant of sending fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eig` was sent at 2.001 s

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: An instant of sending outside the tolerance fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eig` was sent at 2.2 s (±0.1 s)

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A request sent too soon after another fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eig` was sent at least 2.5 s after the first request for the search `eiger`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: Gaps that are too short fail
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the requests for the map tile `13/4274/2891` were sent at least 2 s apart, each gap longer than the one before

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: One request has no gap
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the requests for the map tile `12/2137/1445` were sent at least 1 s apart, each gap longer than the one before

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A header with another value fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then every request to `photon.komoot.io` carried the header `Origin: https://elsewhere.test`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A header that every request carried is not absent
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then no request to `tile.opentopomap.org` carried the header `Origin`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A header that starts otherwise fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then every request to `tile.opentopomap.org` carried a header `Referer` that starts with `https://elsewhere.test`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A header that a request did not carry fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eig` carried the header `If-None-Match`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A header that a request carried is not absent
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the last request for the search `eig` carried no header `Origin`

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: More requests in progress than allowed fail
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then at most 3 requests to `tiles.mapterhorn.com` were in progress at the same time

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: More requests in a window than allowed fail
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then at most 2 requests to `tile.opentopomap.org` were sent in any 1 s window

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: Query parameters that are not all there fail
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eiger` had the query parameters:
| name | value |
| q | eiger |
| lat | 46.7 |
| lon | 7.9 |

@web @stage-network-tools @stage-network-log @fails-at-4
Scenario: A query parameter with another value fails
Given every elevation tile is answered after 1 s
And the app is launched
When 10 s pass
Then the first request for the search `eiger` had the query parameters:
| name | value |
| q | eiger |
| lat | 46.71 |
| lon | 7.9 |
| limit | 10 |
| lang | en |

@web @stage-network-tools @stage-network-log-faults @fails-at-3
Scenario: A request with the coordinates of a position fails
Given the app is launched
When the user taps `#search-back`
Then no request contained the coordinates of Interlaken

@web @stage-network-tools @stage-network-log-faults
Scenario: Coordinates of another position do not count
Given the app is launched
When the user taps `#search-back`
Then no request contained the coordinates of Grindelwald
And no request contained the coordinates of 46.5° N, 7.86° E

@web @stage-network-tools @stage-network-log-faults @fails-at-3
Scenario: A header that the page set needs a preflight
Given the app is launched
When the user taps `#search-clear`
Then no request to `tile.opentopomap.org` needed a CORS preflight

@web @stage-network-tools @stage-network-log-faults @fails-at-3
Scenario: A request to the origin for no built file fails
Given the app is launched
When the user taps `#now-button`
Then every request to the website's origin was for one of its built files
