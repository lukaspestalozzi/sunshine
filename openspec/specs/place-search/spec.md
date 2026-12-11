# place-search Specification

## Purpose

Place search with Photon: the search pill and the Search page, the handling of the typed text, the requests, the results and their entries, saved places and saved answers, coordinates typed as search text, choosing a result and clearing the saved places. Implements section 3.10 of the spec, SRCH-1 to SRCH-29.

## Requirements

### Requirement: SRCH-1 Search entry
The search pill (MAP-9) MUST show a search icon to the left of the coordinates (place in UI-12, UI-14 and UI-17, symbol in UI-37). Icon and coordinates together MUST be one touch target; a tap anywhere on it MUST open the search page, online and offline.

#### Scenario: The search icon lies left of the coordinates in the pill
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-search-icon` is shown
- AND `#coordinates-text` is shown
- AND `#coordinates-search-icon` lies left of `#coordinates-text`

#### Scenario: A tap on the search icon opens the search page
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-search-icon`
- THEN `#search-page` is shown

#### Scenario: A tap on the coordinates opens the search page while offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-text`
- THEN `#search-page` is shown

### Requirement: SRCH-3 Search page
The search page MUST fill the window as UI-26 specifies, with the elements and layout of UI-31. The search field's placeholder MUST be `Search places or coordinates`; its clear button, shown while the field is not empty, empties it.

#### Scenario: The search page fills the window and shows the placeholder
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is 402 × 874 pt
- AND `#search-field` shows `Search places or coordinates`
- AND `#search-back` lies left of `#search-field`

#### Scenario: The notice, the entries and their parts are laid out as UI-31 says
@android @ios @web
- GIVEN every search is not answered
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-notice` shows `Searching…`
- AND `#search-notice` lies above `#search-result-1`
- AND `#search-result-1-title` lies above `#search-result-1-line`
- AND `#search-result-1-distance` lies right of `#search-result-1-title`
- AND `#search-result-1-distance` lies right of `#search-result-1-line`

#### Scenario: The clear button is shown only while the field is not empty and empties it
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-clear` is not shown
- WHEN the user types `46.6863, 7.8632`
- THEN `#search-clear` is shown
- AND `#search-result-1` is shown
- WHEN the user taps `#search-clear`
- THEN `#search-field` shows `Search places or coordinates`
- AND `#search-clear` is not shown
- AND `#search-result-1` is not shown

### Requirement: SRCH-3 Search page – attribution
While the list shows at least one entry, it MUST end with the attribution line `Search: Photon by komoot, © OpenStreetMap contributors`, in which `Photon` links to https://photon.komoot.io/ and `OpenStreetMap` to https://www.openstreetmap.org/copyright. The About section MUST credit Photon as ABOUT-2 specifies.

#### Scenario: The attribution line ends the list only while it shows an entry
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value       | type   | name         |
  | N31664302 | 46.57763 | 8.00547 | natural | peak        |        | Eiger        |
  | W1003     | 46.68377 | 7.84393 | highway | residential | street | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-attribution` is not shown
- WHEN the user types `eig`
- AND 2 s pass
- THEN `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#search-attribution` lies below `#search-result-2`
- WHEN the user replaces the text of `#search-field` with `xyz`
- AND 2 s pass
- THEN `#search-none-found` shows `No places found`
- AND `#search-attribution` is not shown
- WHEN the user replaces the text of `#search-field` with `46.6863, 7.8632`
- THEN `#search-attribution` lies below `#search-result-1`

#### Scenario: The attribution line links Photon and OpenStreetMap
@android @ios @web
- GIVEN the search for `eiger` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- WHEN the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#search-page` is shown
- WHEN the user taps `OpenStreetMap` in `#search-attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app

#### Scenario: The About section credits Photon with a link
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- WHEN the user taps `#about-search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app

### Requirement: SRCH-4 Opening and leaving the page
Each time the search page opens, the field MUST be empty and focused, with the keyboard shown. Leaving the page and rotating the device MUST follow UI-2, UI-3 and UI-6.

#### Scenario: The field is empty and focused each time the page opens
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` has the keyboard focus
- AND `#search-field` shows `Search places or coordinates`
- WHEN the user types `46.6863, 7.8632`
- AND the user taps `#search-back`
- THEN `#map-screen` is shown
- AND the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12 (±0.02)
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` has the keyboard focus
- AND `#search-field` shows `Search places or coordinates`
- AND `#search-result-1` is not shown

#### Scenario: The keyboard is shown each time the page opens
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- WHEN the user taps `#search-back`
- THEN `#map-screen` is shown
- AND the on-screen keyboard is not shown
- WHEN the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown

#### Scenario: A rotation keeps the page, its text and its results
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value       | type   | name         |
  | N31664302 | 46.57763 | 8.00547 | natural | peak        |        | Eiger        |
  | W1003     | 46.68377 | 7.84393 | highway | residential | street | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eig`
- WHEN the device is rotated to landscape
- AND 2 s pass
- THEN `#search-page` is shown
- AND `#search-field` shows `eig`
- AND the search results are:
  | title        |
  | Eigerstrasse |
  | Eiger        |
- AND exactly 1 search request has been sent

### Requirement: SRCH-4 Opening and leaving the page – the page's crosshair
In this section, the crosshair MUST be the centre of the page's area (UI-4): every search on the page uses it for the location bias, the distances and the order.

#### Scenario: Each opening of the page searches around the map centre of that moment
@android @ios @web
- GIVEN every search is answered with these places:
  | osm   | lat     | lon    | key     | value  | name        |
  | N2001 | 46.6863 | 7.8632 | leisure | park   | Höhematte   |
  | N2002 | 46.9480 | 7.4474 | place   | square | Bundesplatz |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user searches for `eig`
- THEN the search results are:
  | title       |
  | Höhematte   |
  | Bundesplatz |
- WHEN the user taps `#search-back`
- AND the user pans the map to Bern
- AND the user searches for `eig`
- THEN the search results are:
  | title       |
  | Bundesplatz |
  | Höhematte   |
- AND a request to `https://photon.komoot.io/api/?q=eig&lat=46.7&lon=7.9&limit=10` has been sent
- AND a request to `https://photon.komoot.io/api/?q=eig&lat=46.9&lon=7.4&limit=10` has been sent

### Requirement: SRCH-5 Handling the text
After every change of the text, and after every change between online and offline (DOM-29) while the page is shown, the page MUST handle the current text as follows. Field empty or only spaces: no entries. Text recognised as coordinates (SRCH-22): the coordinates entry only (SRCH-25), no request. Otherwise, at once: the saved matches (SRCH-19).

#### Scenario: A text of spaces only lists nothing and sends nothing
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `   `
- AND 2 s pass
- THEN `#search-result-1` is not shown
- AND no search request has been sent

#### Scenario: Coordinates list only the coordinates entry and send no request
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `46.6863, 7.8632`
- AND 2 s pass
- THEN the search results are:
  | title                 | line        |
  | 46.6863° N, 7.8632° E | coordinates |
- AND no search request has been sent

#### Scenario: A name lists the saved matches at once, then the answer replaces them
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm   | lat      | lon     | key     | value       | type   | name         |
  | W1003 | 46.68377 | 7.84393 | highway | residential | street | Eigerstrasse |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- THEN the search results are:
  | title |
  | Eiger |
- AND no search request has been sent
- WHEN 1 s passes
- THEN exactly 1 request for the search `eig` has been sent
- AND the search results are:
  | title        |
  | Eigerstrasse |

#### Scenario: The return of the network handles the current text again
@android @ios @web
- GIVEN the device is offline
- AND the search for `eig` is answered with these places:
  | osm   | lat      | lon     | key     | value       | type   | name         |
  | W1003 | 46.68377 | 7.84393 | highway | residential | street | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND 2 s pass
- THEN no search request has been sent
- AND `#search-result-1` is not shown
- WHEN the device goes online
- AND 2 s pass
- THEN exactly 1 request for the search `eig` has been sent
- AND the search results are:
  | title        |
  | Eigerstrasse |

#### Scenario: Going offline during a request shows the saved matches at once
@android @ios @web
- GIVEN every search is not answered
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-notice` shows `Searching…`
- WHEN the device goes offline
- THEN `#search-notice` shows `Offline · showing saved places`
- AND the search results are:
  | title |
  | Eiger |

### Requirement: SRCH-5 Handling the text – request after the pause
Then, only while online and when the normalized text (SRCH-8) has at least 3 characters (spaces between words count), once the text has not changed for a pause from 250 ms to 1 s that the agent chooses (PROJ-14), the page MUST show the entries of a reusable saved answer (SRCH-21), or else send a request to Photon, whose answer's entries replace the saved matches (SRCH-17).

#### Scenario: The request waits for a pause of at least 250 ms and at most 1 s after the last change
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND 0.2 s pass
- AND the user types `e`
- AND 0.24 s pass
- THEN no search request has been sent
- WHEN 0.76 s pass
- THEN exactly 1 search request has been sent
- AND exactly 1 request for the search `eige` has been sent

#### Scenario: Fewer than 3 characters send no request, and a space between words counts
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `ei`
- AND 2 s pass
- THEN no search request has been sent
- WHEN the user replaces the text of `#search-field` with ` ab `
- AND 2 s pass
- THEN no search request has been sent
- WHEN the user replaces the text of `#search-field` with `a b`
- AND 2 s pass
- THEN a request to `https://photon.komoot.io/api/?q=a%20b&lat=46.7&lon=7.9&limit=10` has been sent
- AND exactly 1 search request has been sent

#### Scenario: No request is sent while offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND 5 s pass
- THEN no search request has been sent

### Requirement: SRCH-5 Handling the text – cancellation
Each change MUST cancel the handling of the previous one, including a request in progress, whose answer MUST NOT be shown; so at most one request is in progress (NET-5). A failed request MUST NOT be retried (NET-10).

#### Scenario: A change cancels the request in progress and its answer is never shown
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the search for `eig` is answered after 5 s
- AND the search for `eige` is answered with these places:
  | osm   | lat      | lon       | key     | value   | name           |
  | W1002 | 46.5684555 | 7.9882042 | natural | glacier | Eigergletscher |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND the clock reaches 0.1 s after the first request for the search `eig`
- AND the user types `e`
- AND 10 s pass
- THEN the search results are:
  | title          |
  | Eigergletscher |
- AND at most 1 requests to `photon.komoot.io` were in progress at the same time
- AND exactly 1 request for the search `eige` has been sent

#### Scenario: A failed request is not sent again
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND 30 s pass
- THEN exactly 1 search request has been sent
- AND `#search-notice` shows `Search unavailable · showing saved places`

### Requirement: SRCH-6 Notices and the empty result
The notice line and `No places found` MUST follow the table of SRCH-6; the notice line is empty in every other situation. With the field empty or only spaces (no entries), and with coordinates (the coordinates entry), the notice line MUST be `Offline · showing saved places` when offline, else none, and `No places found` MUST NOT be shown.

#### Scenario: An empty field and coordinates show the offline notice only while offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-none-found` is not shown
- WHEN the user types `46.6863, 7.8632`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-none-found` is not shown
- AND `#search-result-1-line` shows `coordinates`
- WHEN the device goes online
- THEN `#search-notice` is not shown
- AND `#search-none-found` is not shown
- WHEN the user replaces the text of `#search-field` with `   `
- THEN `#search-notice` is not shown
- AND `#search-none-found` is not shown

### Requirement: SRCH-6 Notices and the empty result – name text
For a name text, right after the change, the entries MUST be the saved matches, the notice line `Offline · showing saved places` when offline, else none, and `No places found` shown only when offline and there is no saved match. Online, while a request is in progress, the entries MUST be the saved matches, the notice line `Searching…`, and `No places found` not shown.

#### Scenario: A name typed offline shows the saved matches or No places found
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-result-1-title` shows `Eiger`
- AND `#search-none-found` is not shown
- WHEN the user replaces the text of `#search-field` with `xyz`
- AND 2 s pass
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

#### Scenario: A name typed online shows neither a notice nor No places found before a request
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `ei`
- AND 2 s pass
- THEN `#search-notice` is not shown
- AND `#search-none-found` is not shown
- AND `#search-result-1` is not shown
- WHEN the user types `g`
- THEN `#search-notice` is not shown
- AND `#search-none-found` is not shown

#### Scenario: Searching… is shown with the saved matches while the request is in progress
@android @ios @web
- GIVEN every search is not answered
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-notice` shows `Searching…`
- AND `#search-result-1-title` shows `Eiger`
- AND `#search-none-found` is not shown
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown
- AND `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

### Requirement: SRCH-6 Notices and the empty result – answers
Online, with 3 characters or more, after the pause of SRCH-5, a reusable saved answer MUST show the saved answer's entries and an answered request the answer's entries, with no notice line; `No places found` MUST be shown when the answer has no entries (no result left after SRCH-11).

#### Scenario: An answer whose results are all left out shows No places found
@android @ios @web
- GIVEN the search for `alp` is answered with these places:
  | osm   | lat     | lon    | key   | value    | city       |
  | N2101 | 46.6963 | 7.8632 | place | locality | Interlaken |
- AND the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `alp`
- THEN `#search-none-found` shows `No places found`
- AND `#search-notice` is not shown
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `eig`
- AND 2 s pass
- THEN `#search-result-1-title` shows `Eiger`
- AND `#search-none-found` is not shown
- AND `#search-notice` is not shown

#### Scenario: A reused empty answer shows No places found without a request
@android @ios @web
- GIVEN the app has saved the answer to `xyz` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat | lon |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `xyz`
- AND 1 s passes
- THEN `#search-none-found` shows `No places found`
- AND `#search-notice` is not shown
- AND no search request has been sent

### Requirement: SRCH-6 Notices and the empty result – failed request
When the request failed (NET-6, NET-9), the entries MUST be the saved matches and the notice line `Search unavailable · showing saved places`; `No places found` MUST be shown when there is no saved match.

#### Scenario: A failed request shows the saved matches with the unavailable notice
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND 1 s passes
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-result-1-title` shows `Eiger`
- AND `#search-none-found` is not shown

#### Scenario: An unreadable answer without a saved match shows No places found
@android @ios @web
- GIVEN every search is answered with an unreadable body
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `xyz`
- AND 1 s passes
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

#### Scenario: A request without an answer fails after 10 s
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND the clock reaches 9.9 s after the first request for the search `eig`
- THEN `#search-notice` shows `Searching…`
- WHEN 0.2 s pass
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`

### Requirement: SRCH-8 Request form
A request MUST be an HTTPS GET of `https://photon.komoot.io/api/?q=<text>&lat=<lat>&lon=<lon>&limit=10`, with no other parameters (no language). `<text>` is the normalized text: trimmed, every run of whitespace replaced by one space, lower case (independent of the device language), percent-encoded as UTF-8, a space as `%20`.

#### Scenario: The request carries the normalized text and the rounded crosshair
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for ` Eiger  `
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent

#### Scenario: Letters beyond ASCII and spaces are percent-encoded as UTF-8
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `Blüemlisalp  Hütte`
- THEN exactly 1 request for the search `blüemlisalp hütte` has been sent
- AND the first request for the search `blüemlisalp hütte` was `https://photon.komoot.io/api/?q=bl%C3%BCemlisalp%20h%C3%BCtte&lat=46.7&lon=7.9&limit=10`

#### Scenario: An ampersand in the text is percent-encoded
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `Café & Bar`
- THEN the first request for the search `café & bar` was `https://photon.komoot.io/api/?q=caf%C3%A9%20%26%20bar&lat=46.7&lon=7.9&limit=10`

#### Scenario: The text is lower-cased the same way in every device language
@android @ios @web
- GIVEN the device's language is `Turkish (Turkey)`
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `INTERLAKEN`
- THEN the first request for the search `interlaken` was `https://photon.komoot.io/api/?q=interlaken&lat=46.7&lon=7.9&limit=10`
- AND exactly 1 search request has been sent

### Requirement: SRCH-8 Request form – rounded crosshair
`<lat>` and `<lon>` MUST be the crosshair's latitude and longitude rounded half up (DOM-33) to one decimal, written with one decimal and a dot: the rounded crosshair. The exact crosshair MUST NOT be sent.

#### Scenario: A crosshair in the south and west gives negative rounded values
@android @ios @web
- GIVEN the app is launched showing 32.68° S, 70.62° W at map zoom 12
- WHEN the user searches for `eiger`
- THEN the first request for the search `eiger` was `https://photon.komoot.io/api/?q=eiger&lat=-32.7&lon=-70.6&limit=10`

#### Scenario: A crosshair that rounds to zero is sent without a minus sign
@android @ios @web
- GIVEN the app is launched showing 0.04° S, 0.04° W at map zoom 12
- WHEN the user searches for `eiger`
- THEN the first request for the search `eiger` was `https://photon.komoot.io/api/?q=eiger&lat=0.0&lon=0.0&limit=10`

#### Scenario: The exact crosshair is never sent
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for `eiger`
- AND the user replaces the text of `#search-field` with `jungfrau`
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- AND no request contained the coordinates of 46.6863° N, 7.8632° E

### Requirement: SRCH-11 Results of an answer
The app MUST read Photon's results in their order. From each it uses: `name`, `street`, `housenumber`, `osm_type` with `osm_id` (together the place's key, e.g. `N31664302`), `osm_key`, `osm_value`, `type`, `city`, `county`, `state`, `countrycode`, the position (longitude, latitude) and, when present, `extent` (west, north, east, south). Empty or blank values count as missing.

#### Scenario: Empty and blank values count as missing
@android @ios @web
- GIVEN the search for `alp` is answered with these places:
  | osm   | lat     | lon    | key   | value    | type  | name    | street | housenumber | city    | county    | state   | countrycode |
  | N3101 | 46.6963 | 7.8632 | place | house    | house | <blank> | Alpweg | 3           |         |           |         |             |
  | N3102 | 46.7063 | 7.8632 | place | locality |       | Alpstein |       |             | <empty> | Appenzell | <blank> | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `alp`
- THEN the search results are:
  | title    | line                     |
  | Alpweg 3 | address                  |
  | Alpstein | locality · Appenzell, CH |

### Requirement: SRCH-11 Results of an answer – left-out results
A result MUST be left out when it has neither a name nor a street, or when its latitude is beyond the Web-Mercator limit (DOM-2). Every kind of place MUST be listed (peaks, huts, lakes, settlements, stations, streets, addresses and any other).

#### Scenario: Results without a name and a street, or beyond the latitude limit, are left out
@android @ios @web
- GIVEN the search for `alp` is answered with these places:
  | osm   | lat     | lon    | key   | value    | name          | street  | city       |
  | N3201 | 46.6963 | 7.8632 | place | locality |               |         | Interlaken |
  | N3202 | 46.7063 | 7.8632 | place | locality | <empty>       | <blank> |            |
  | N3203 | 85.06   | 7.8632 | place | locality | Alp North     |         |            |
  | N3204 | -85.06  | 7.8632 | place | locality | Alp South     |         |            |
  | N3205 | 46.7163 | 7.8632 | place | locality | Alp Near      |         |            |
  | N3206 | 85.05   | 7.8632 | place | locality | Alp Far North |         |            |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `alp`
- THEN the search results are:
  | title         |
  | Alp Near      |
  | Alp Far North |

#### Scenario: Every kind of place is listed
@android @ios @web
- GIVEN the search for `int` is answered with these places:
  | osm   | lat     | lon    | key      | value       | type   | name            | street  | housenumber |
  | N3301 | 46.6963 | 7.8632 | natural  | peak        |        | Harder          |         |             |
  | N3302 | 46.7063 | 7.8632 | tourism  | alpine_hut  |        | Lobhornhütte    |         |             |
  | R3303 | 46.7163 | 7.8632 | natural  | water       |        | Brienzersee     |         |             |
  | R3304 | 46.7263 | 7.8632 | place    | town        |        | Interlaken      |         |             |
  | N3305 | 46.7363 | 7.8632 | railway  | station     |        | Interlaken Ost  |         |             |
  | W3306 | 46.7463 | 7.8632 | highway  | residential | street | Jungfraustrasse |         |             |
  | N3307 | 46.7563 | 7.8632 | place    | house       | house  |                 | Höheweg | 41          |
  | N3308 | 46.7663 | 7.8632 | amenity  | bench       |        | Bank            |         |             |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `int`
- THEN the search results are:
  | title           | line       |
  | Harder          | peak       |
  | Lobhornhütte    | alpine hut |
  | Brienzersee     | water      |
  | Interlaken      | town       |
  | Interlaken Ost  | station    |
  | Jungfraustrasse | street     |
  | Höheweg 41      | address    |
  | Bank            | bench      |

### Requirement: SRCH-12 Entry title
An entry's title MUST be the result's name; without a name, its street, a space and its house number, or the street alone when there is no house number.

#### Scenario: The title is the name, else the street with its house number, else the street
@android @ios @web
- GIVEN the search for `eiger` is answered with these places:
  | osm   | lat     | lon    | key     | value       | type   | name        | street       | housenumber |
  | N4101 | 46.6963 | 7.8632 | tourism | hotel       | house  | Hotel Eiger | Eigerweg     | 3           |
  | N4102 | 46.7063 | 7.8632 | place   | house       | house  |             | Eigerplatz   | 5           |
  | W4103 | 46.7163 | 7.8632 | highway | residential | street |             | Eigerstrasse |             |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title        |
  | Hotel Eiger  |
  | Eigerplatz 5 |
  | Eigerstrasse |

### Requirement: SRCH-13 Type label
An entry's type label MUST be, the first rule that applies: `address` for a result without a name but with a house number; `street` when `osm_key` is `highway` and `type` is `street`; `osm_key` with `_` replaced by spaces when `osm_value` is `yes`; `osm_value` with `_` replaced by spaces.

#### Scenario: The type label follows the first rule that applies
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm   | lat     | lon    | key      | value       | type   | name            | street       | housenumber |
  | N4201 | 46.6963 | 7.8632 | building | yes         | house  |                 | Eigerweg     | 7           |
  | W4202 | 46.7063 | 7.8632 | highway  | residential | street | Eigerstrasse    |              |             |
  | W4203 | 46.7163 | 7.8632 | highway  | track       | street |                 | Alpweg       |             |
  | N4204 | 46.7263 | 7.8632 | highway  | bus_stop    | house  | Interlaken West |              |             |
  | W4205 | 46.7363 | 7.8632 | building | yes         | house  | Hotel Victoria  | Höheweg      | 41          |
  | N4206 | 46.7463 | 7.8632 | man_made | yes         | house  | Aussichtsturm   |              |             |
  | N4207 | 46.7563 | 7.8632 | tourism  | alpine_hut  | house  | Mittellegihütte |              |             |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN the search results are:
  | title           | line       |
  | Eigerweg 7      | address    |
  | Eigerstrasse    | street     |
  | Alpweg          | street     |
  | Interlaken West | bus stop   |
  | Hotel Victoria  | building   |
  | Aussichtsturm   | man made   |
  | Mittellegihütte | alpine hut |

### Requirement: SRCH-14 Second line
An entry's second line MUST be its type label, then `·` and its place, region and country code joined by a comma and a space (`, `), each left out when missing; the label alone when all three are missing. The place is the result's `city`, else its `county`; the region is its `state`; the country code is its `countrycode` (two letters, as Photon gives it).

#### Scenario: The Eiger's second line gives its place, region and country code
@android @ios @web
- GIVEN the search for `eiger` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-result-1-title` shows `Eiger`
- AND `#search-result-1-line` shows `peak · Grindelwald, Bern/Berne, CH`

#### Scenario: Missing parts of the second line are left out
@android @ios @web
- GIVEN the search for `horn` is answered with these places:
  | osm   | lat     | lon    | key     | value | name           | city          | county               | state      | countrycode |
  | N4301 | 46.6963 | 7.8632 | natural | peak  | Mönch          |               | Interlaken-Oberhasli | Bern/Berne | CH          |
  | N4302 | 46.7063 | 7.8632 | natural | peak  | Jungfrau       | Lauterbrunnen | Interlaken-Oberhasli | Bern/Berne | CH          |
  | N4303 | 46.7163 | 7.8632 | natural | peak  | Schreckhorn    |               |                      | Bern/Berne |             |
  | N4304 | 46.7263 | 7.8632 | natural | peak  | Finsteraarhorn |               |                      |            | CH          |
  | N4305 | 46.7363 | 7.8632 | natural | peak  | Aletschhorn    | Fieschertal   |                      |            |             |
  | N4306 | 46.7463 | 7.8632 | natural | peak  | Bietschhorn    |               |                      |            |             |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `horn`
- THEN the search results are:
  | title          | line                                        |
  | Mönch          | peak · Interlaken-Oberhasli, Bern/Berne, CH |
  | Jungfrau       | peak · Lauterbrunnen, Bern/Berne, CH        |
  | Schreckhorn    | peak · Bern/Berne                           |
  | Finsteraarhorn | peak · CH                                   |
  | Aletschhorn    | peak · Fieschertal                          |
  | Bietschhorn    | peak                                        |

### Requirement: SRCH-15 Distance
An entry's distance MUST be the great-circle distance (DOM-3) from the crosshair to the entry's position, written as DOM-32 specifies and rounded half up (DOM-33): when it rounds to less than 1000 m in tens of metres, whole tens of metres; else when it rounds to less than 10.0 km in tenths of a kilometre, kilometres with one decimal; else whole kilometres (REF-80).

#### Scenario: Distances of a kilometre or more are written in tenths or whole kilometres
@android @ios @web
- GIVEN the search for `int` is answered with these places:
  | osm       | lat        | lon     | key     | value            | type   | name         |
  | N31664302 | 46.57763   | 8.00547 | natural | peak             |        | Eiger        |
  | N5102     | 46.7760074 | 7.8632  | amenity | place_of_worship |        | Chapel       |
  | W1003     | 46.68377   | 7.84393 | highway | residential      | street | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `int`
- THEN the search results are:
  | title        | distance |
  | Eigerstrasse | 1.5 km   |
  | Chapel       | 10 km    |
  | Eiger        | 16 km    |

#### Scenario: Distances under a kilometre are written in tens of metres and 996 m as 1.0 km
@android @ios @web
- GIVEN the search for `int` is answered with these places:
  | osm   | lat        | lon    | key     | value    | name     |
  | N5104 | 46.6952573 | 7.8632 | amenity | fountain | Fountain |
  | N5105 | 46.6878172 | 7.8632 | amenity | bench    | Bench    |
  | N5106 | 46.686336  | 7.8632 | shop    | kiosk    | Kiosk    |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `int`
- THEN the search results are:
  | title    | distance |
  | Kiosk    | 0 m      |
  | Bench    | 170 m    |
  | Fountain | 1.0 km   |

#### Scenario: Great-circle distances from Interlaken to the Eiger and to Eigerstrasse
@android @ios @web
- GIVEN the case `ref-80`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SRCH-16 Merged duplicates
Going through the entries in the order SRCH-17 or SRCH-19 gives, an entry MUST be left out when an entry already kept has the same name, ignoring case and accents as SRCH-18 compares, and lies within a radius from 200 m to 500 m of it that the agent chooses (PROJ-14; great-circle distance, DOM-3). The kept entry keeps its own label, position and distance.

#### Scenario: Entries of the same name 150 m apart merge and those 600 m apart do not
@android @ios @web
- GIVEN the search for `see` is answered with these places:
  | osm   | lat        | lon    | key      | value            | name       |
  | N6101 | 46.7148085 | 7.8632 | tourism  | alpine_hut       | Bärenhütte |
  | N6102 | 46.7134595 | 7.8632 | amenity  | restaurant       | BARENHUTTE |
  | N6103 | 46.7314459 | 7.8632 | place    | locality         | Seeblick   |
  | N6104 | 46.7368419 | 7.8632 | tourism  | viewpoint        | Seeblick   |
  | N6105 | 46.6961925 | 7.8632 | amenity  | place_of_worship | Kapelle    |
  | N6106 | 46.6746088 | 7.8632 | historic | wayside_shrine   | Kapelle    |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `see`
- THEN the search results are:
  | title      | line             | distance |
  | Kapelle    | place of worship | 1.1 km   |
  | Kapelle    | wayside shrine   | 1.3 km   |
  | Bärenhütte | alpine hut       | 3.2 km   |
  | Seeblick   | locality         | 5.0 km   |
  | Seeblick   | viewpoint        | 5.6 km   |

### Requirement: SRCH-17 Entries of an answer
When the answer for the current text arrives, or its saved answer is reused, the list MUST show that answer's entries instead of the saved matches: merged going through them in Photon's order (so that the duplicate kept is Photon's first), at most 10, then sorted by distance from the crosshair (the distance itself, not its rounded text), nearest first; entries at equal distance keep Photon's order.

#### Scenario: Photon's ten results for eig become eight entries sorted by distance
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat        | lon       | key     | value       | type   | name           | city          | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak        |        | Eiger          | Grindelwald   | Bern/Berne | CH          |
  | N1001     | 46.574801  | 7.9748643 | railway | station     |        | Eigergletscher | Grindelwald   | Bern/Berne | CH          |
  | W1002     | 46.5684555 | 7.9882042 | natural | glacier     |        | Eigergletscher | Lauterbrunnen | Bern/Berne | CH          |
  | W1003     | 46.6837746 | 7.8439329 | highway | residential | street | Eigerstrasse   | Unterseen     | Bern/Berne | CH          |
  | W1004     | 46.6837633 | 7.8441848 | highway | service     | street | Eigerstrasse   | Unterseen     | Bern/Berne | CH          |
  | N1005     | 46.7095691 | 7.7293438 | place   | locality    |        | Eiget          | Sigriswil     | Bern/Berne | CH          |
  | N1006     | 46.5759874 | 7.9755618 | place   | locality    |        | Eigergletscher | Grindelwald   | Bern/Berne | CH          |
  | N1007     | 46.5781448 | 7.9935324 | natural | cliff       |        | Eiger Mushroom | Lauterbrunnen | Bern/Berne | CH          |
  | N1008     | 46.5798674 | 8.0036078 | place   | locality    |        | Eiger Nordwand | Grindelwald   | Bern/Berne | CH          |
  | N1009     | 46.6720798 | 7.6960974 | place   | locality    |        | Eigen          | Spiez         | Bern/Berne | CH          |
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user searches for `eig`
- THEN the search results are:
  | title          | line                                    | distance |
  | Eigerstrasse   | street · Unterseen, Bern/Berne, CH      | 1.5 km   |
  | Eiget          | locality · Sigriswil, Bern/Berne, CH    | 11 km    |
  | Eigen          | locality · Spiez, Bern/Berne, CH        | 13 km    |
  | Eigergletscher | station · Grindelwald, Bern/Berne, CH   | 15 km    |
  | Eiger Mushroom | cliff · Lauterbrunnen, Bern/Berne, CH   | 16 km    |
  | Eiger Nordwand | locality · Grindelwald, Bern/Berne, CH  | 16 km    |
  | Eigergletscher | glacier · Lauterbrunnen, Bern/Berne, CH | 16 km    |
  | Eiger          | peak · Grindelwald, Bern/Berne, CH      | 16 km    |

#### Scenario: The first ten entries after merging in Photon's order are kept and then sorted
@android @ios @web
- GIVEN the search for `place` is answered with these places:
  | osm    | lat       | lon    | key   | value    | name     |
  | N7101  | 46.7963   | 7.8632 | place | locality | Place 1  |
  | N7102  | 46.797649 | 7.8632 | place | locality | PLACE 1  |
  | N7103  | 46.7863   | 7.8632 | place | locality | Place 3  |
  | N7104  | 46.7763   | 7.8632 | place | locality | Place 4  |
  | N7105  | 46.7663   | 7.8632 | place | locality | Place 5  |
  | N7106  | 46.7563   | 7.8632 | place | locality | Place 6  |
  | N7107  | 46.7463   | 7.8632 | place | locality | Place 7  |
  | N7108  | 46.7363   | 7.8632 | place | locality | Place 8  |
  | N7109  | 46.7263   | 7.8632 | place | locality | Place 9  |
  | N7110  | 46.7163   | 7.8632 | place | locality | Place 10 |
  | N7111  | 46.7063   | 7.8632 | place | locality | Place 11 |
  | N7112  | 46.6963   | 7.8632 | place | locality | Place 12 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `place`
- THEN the search results are:
  | title    |
  | Place 11 |
  | Place 10 |
  | Place 9  |
  | Place 8  |
  | Place 7  |
  | Place 6  |
  | Place 5  |
  | Place 4  |
  | Place 3  |
  | Place 1  |

#### Scenario: Entries at equal distance keep Photon's order
@android @ios @web
- GIVEN the search for `hut` is answered with these places:
  | osm   | lat     | lon    | key     | value      | name      |
  | N7201 | 46.7063 | 7.8632 | tourism | alpine_hut | Zeta Hut  |
  | N7202 | 46.7063 | 7.8632 | tourism | alpine_hut | Alpha Hut |
  | N7203 | 46.6963 | 7.8632 | tourism | alpine_hut | Near Hut  |
  | N7204 | 46.7063 | 7.8632 | tourism | alpine_hut | Mid Hut   |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `hut`
- THEN the search results are:
  | title     |
  | Near Hut  |
  | Zeta Hut  |
  | Alpha Hut |
  | Mid Hut   |

### Requirement: SRCH-18 Name matching
A saved place MUST match the text when every word of the text begins a word of the place's title. Words are runs of letters and digits; any other character separates words. The words of the text may come in any order. A text without any word MUST match nothing.

#### Scenario: Every word of the text must begin a word of the title, in any order
@android @ios @web
- GIVEN the app has saved the answer to `scheidegg` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm   | lat     | lon    | key     | value    | name             |
  | N8101 | 46.6963 | 7.8632 | railway | station  | Kleine Scheidegg |
  | N8102 | 46.7063 | 7.8632 | place   | locality | Grosse Scheidegg |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `schei`
- THEN the search results are:
  | title            |
  | Kleine Scheidegg |
  | Grosse Scheidegg |
- WHEN the user replaces the text of `#search-field` with `scheid kl`
- THEN the search results are:
  | title            |
  | Kleine Scheidegg |
- WHEN the user replaces the text of `#search-field` with `egg`
- THEN `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `kleine x`
- THEN `#search-result-1` is not shown

#### Scenario: Other characters separate words, digits are part of words, and a text without words matches nothing
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm   | lat     | lon    | key     | value      | name              |
  | N8201 | 46.6963 | 7.8632 | tourism | hotel      | Hotel Eiger-Blick |
  | N8202 | 46.7063 | 7.8632 | tourism | alpine_hut | Hütte 2000        |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `blick eiger`
- THEN the search results are:
  | title             |
  | Hotel Eiger-Blick |
- WHEN the user replaces the text of `#search-field` with `eiger-bl`
- THEN the search results are:
  | title             |
  | Hotel Eiger-Blick |
- WHEN the user replaces the text of `#search-field` with `200`
- THEN the search results are:
  | title      |
  | Hütte 2000 |
- WHEN the user replaces the text of `#search-field` with `- -`
- THEN `#search-result-1` is not shown

### Requirement: SRCH-18 Name matching – folding
Text and title MUST be compared in lower case without diacritical marks: each letter is decomposed and its marks such as diaeresis, acute, grave, circumflex and tilde are removed; after lower-casing, `ß` becomes `ss`, `æ` becomes `ae` and `ø` becomes `o`, which folds `Æ` and `Ø` too.

#### Scenario: Marks on the letters of a title are ignored
@android @ios @web
- GIVEN the app has saved the answer to `alp` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm   | lat     | lon    | key     | value     | name            |
  | N8301 | 46.6963 | 7.8632 | tourism | hotel     | Hôtel des Alpes |
  | N8302 | 46.7063 | 7.8632 | natural | peak      | Pointe Percée   |
  | N8303 | 46.7163 | 7.8632 | place   | hamlet    | Crèvecoeur      |
  | N8304 | 46.7263 | 7.8632 | natural | peak      | Peña Blanca     |
  | N8305 | 46.7363 | 7.8632 | natural | peak      | Bärglistock     |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `hotel`
- THEN `#search-result-1-title` shows `Hôtel des Alpes`
- WHEN the user replaces the text of `#search-field` with `percee`
- THEN `#search-result-1-title` shows `Pointe Percée`
- WHEN the user replaces the text of `#search-field` with `creve`
- THEN `#search-result-1-title` shows `Crèvecoeur`
- WHEN the user replaces the text of `#search-field` with `pena`
- THEN `#search-result-1-title` shows `Peña Blanca`
- WHEN the user replaces the text of `#search-field` with `barg`
- THEN `#search-result-1-title` shows `Bärglistock`

#### Scenario: Case, marks in the text, ß, æ and ø are folded, and ä is not ae
@android @ios @web
- GIVEN the app has saved the answer to `alp` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm   | lat     | lon    | key     | value  | name            |
  | N8401 | 46.6963 | 7.8632 | tourism | hotel  | Hôtel des Alpes |
  | N8402 | 46.7063 | 7.8632 | highway | residential | Alte Straße |
  | N8403 | 46.7163 | 7.8632 | place   | city   | Tromsø          |
  | N8404 | 46.7263 | 7.8632 | place   | town   | ÆRØSKØBING      |
  | N8405 | 46.7363 | 7.8632 | natural | peak   | Bärglistock     |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `ALPES HÔTEL`
- THEN `#search-result-1-title` shows `Hôtel des Alpes`
- WHEN the user replaces the text of `#search-field` with `STRASSE`
- THEN `#search-result-1-title` shows `Alte Straße`
- WHEN the user replaces the text of `#search-field` with `TROMSO`
- THEN `#search-result-1-title` shows `Tromsø`
- WHEN the user replaces the text of `#search-field` with `aerosk`
- THEN `#search-result-1-title` shows `ÆRØSKØBING`
- WHEN the user replaces the text of `#search-field` with `baerg`
- THEN `#search-result-1` is not shown

### Requirement: SRCH-19 Saved matches while typing
The saved matches of a text that is not coordinates MUST be the saved places (SRCH-20) of any age whose title matches it (SRCH-18): sorted by distance from the crosshair, nearest first, then merged (SRCH-16), at most 10. They are listed at once after every change of the text (SRCH-5).

#### Scenario: Saved matches of any age are sorted by distance and then merged, the nearest kept
@android @ios @web
- GIVEN the app has saved the answer to `hütte` for the rounded crosshair 46.7, 7.9, received 400 days ago, with these places:
  | osm   | lat        | lon    | key     | value      | name        |
  | N9101 | 46.7148085 | 7.8632 | tourism | alpine_hut | Bärenhütte  |
  | N9102 | 46.7134595 | 7.8632 | amenity | restaurant | BARENHUTTE  |
  | N9103 | 46.6961925 | 7.8632 | tourism | alpine_hut | Bärglihütte |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `bä`
- THEN the search results are:
  | title       | line       |
  | Bärglihütte | alpine hut |
  | BARENHUTTE  | restaurant |
- WHEN the user types `re`
- THEN the search results are:
  | title      | line       |
  | BARENHUTTE | restaurant |

#### Scenario: At most the 10 nearest saved matches are listed
@android @ios @web
- GIVEN the app has saved the answer to `hütte` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm   | lat     | lon    | key     | value      | name     |
  | N9212 | 46.8063 | 7.8632 | tourism | alpine_hut | Hütte 12 |
  | N9211 | 46.7963 | 7.8632 | tourism | alpine_hut | Hütte 11 |
  | N9210 | 46.7863 | 7.8632 | tourism | alpine_hut | Hütte 10 |
  | N9209 | 46.7763 | 7.8632 | tourism | alpine_hut | Hütte 9  |
  | N9208 | 46.7663 | 7.8632 | tourism | alpine_hut | Hütte 8  |
  | N9207 | 46.7563 | 7.8632 | tourism | alpine_hut | Hütte 7  |
- AND the app has saved the answer to `alp hütte` for the rounded crosshair 46.7, 7.9, received 2 days ago, with these places:
  | osm   | lat     | lon    | key     | value      | name    |
  | N9206 | 46.7463 | 7.8632 | tourism | alpine_hut | Hütte 6 |
  | N9205 | 46.7363 | 7.8632 | tourism | alpine_hut | Hütte 5 |
  | N9204 | 46.7263 | 7.8632 | tourism | alpine_hut | Hütte 4 |
  | N9203 | 46.7163 | 7.8632 | tourism | alpine_hut | Hütte 3 |
  | N9202 | 46.7063 | 7.8632 | tourism | alpine_hut | Hütte 2 |
  | N9201 | 46.6963 | 7.8632 | tourism | alpine_hut | Hütte 1 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `hü`
- THEN the search results are:
  | title    |
  | Hütte 1  |
  | Hütte 2  |
  | Hütte 3  |
  | Hütte 4  |
  | Hütte 5  |
  | Hütte 6  |
  | Hütte 7  |
  | Hütte 8  |
  | Hütte 9  |
  | Hütte 10 |

### Requirement: SRCH-20 Saved places and saved answers
Every result Photon returns that SRCH-11 does not leave out MUST be saved on the device as a saved place, and every answer as a saved answer, empty answers included and whether or not it is shown, with what SRCH-17, SRCH-19, SRCH-21 and SRCH-28 need to show them later, also offline, and nothing more. Saved places and saved answers MUST be stored (STORE-1) until the user clears them (SRCH-29).

#### Scenario: Places and answers are saved and shown after a relaunch while offline
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value       | type   | name         | city        | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak        |        | Eiger        | Grindelwald | Bern/Berne | CH          |
  | W1003     | 46.68377 | 7.84393 | highway | residential | street | Eigerstrasse | Unterseen   | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eig`
- WHEN the app is closed
- AND the device goes offline
- AND the app is launched
- AND the user searches for `eiger`
- THEN the search results are:
  | title        | line                               | distance |
  | Eigerstrasse | street · Unterseen, Bern/Berne, CH | 1.5 km   |
  | Eiger        | peak · Grindelwald, Bern/Berne, CH | 16 km    |
- AND the app has saved exactly 2 places
- AND the app has saved an answer to `eig`

#### Scenario: An empty answer is saved and reused
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user searches for `xyz`
- AND the user taps `#search-back`
- WHEN the user searches for `xyz`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND `#search-none-found` shows `No places found`
- AND the app has saved an answer to `xyz`

#### Scenario: A saved place keeps its area for the zoom on choosing it offline
@android @ios @web
- GIVEN the search for `big region` is answered with these places:
  | osm   | lat  | lon | key   | value  | name       | extent                   |
  | R9301 | 46.0 | 8.0 | place | region | Big Region | -12.0, 66.0, 28.0, 26.0 |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `big region`
- AND the user taps `#search-back`
- WHEN the device goes offline
- AND the user searches for `big`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E
- AND the map zoom is 5

### Requirement: SRCH-20 Saved places and saved answers – one copy per object
A place Photon returns again MUST replace its saved copy, so that each OpenStreetMap object is saved once.

#### Scenario: A place returned again replaces its saved copy
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the search for `eiger` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  | city          | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger | Lauterbrunnen | Bern/Berne | CH          |
  | W31664302 | 46.40    | 8.00547 | highway | path  | Eiger |               |            |             |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eig`
- AND the user taps `#search-back`
- AND the user searches for `eiger`
- AND 1 s passes
- AND the user taps `#search-back`
- WHEN the device goes offline
- AND the user searches for `eige`
- THEN the search results are:
  | title | line                                 |
  | Eiger | peak · Lauterbrunnen, Bern/Berne, CH |
  | Eiger | path                                 |
- AND the app has saved exactly 2 places titled `Eiger`
- AND the app has saved exactly 2 places

### Requirement: SRCH-20 Saved places and saved answers – coordinates
Typed coordinates MUST NOT be saved.

#### Scenario: Chosen coordinates are not saved
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `46.57763, 8.00547`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the app has saved no places
- AND the app has not saved an answer to `46.57763, 8.00547`

### Requirement: SRCH-21 Reuse of saved answers
While online, a saved answer MUST be reused when its normalized text and its rounded crosshair equal those of the current search and it arrived less than the `Reuse searches for` period ago (SET-15, NET-8): its entries are shown as for an answer (SRCH-17), at the time step 4 of SRCH-5 gives, without a request.

#### Scenario: A saved answer for the same normalized text and rounded crosshair is reused after the pause
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 29 days ago, with these places:
  | osm       | lat      | lon     | key     | value      | name           |
  | N31664302 | 46.57763 | 8.00547 | natural | peak       | Eiger          |
  | N9401     | 46.20    | 8.20    | tourism | alpine_hut | Mittellegi Hut |
- AND the app is launched showing 46.70° N, 7.92° E at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types ` EIGER `
- THEN the search results are:
  | title |
  | Eiger |
- WHEN 2 s pass
- THEN the search results are:
  | title          |
  | Eiger          |
  | Mittellegi Hut |
- AND no search request has been sent
- AND `#search-notice` is not shown

#### Scenario: A saved answer for another rounded crosshair is not reused
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value      | name           |
  | N31664302 | 46.57763 | 8.00547 | natural | peak       | Eiger          |
  | N9401     | 46.20    | 8.20    | tourism | alpine_hut | Mittellegi Hut |
- AND the app is launched showing 46.76° N, 7.92° E at map zoom 12
- WHEN the user searches for `eiger`
- AND 1 s passes
- THEN a request to `https://photon.komoot.io/api/?q=eiger&lat=46.8&lon=7.9&limit=10` has been sent
- AND `#search-none-found` shows `No places found`

#### Scenario: The Reuse searches for setting decides how long an answer is reused
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value  |
  | Reuse searches for | 1 hour |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 30 min ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app has saved the answer to `mönch` for the rounded crosshair 46.7, 7.9, received 2 h ago, with these places:
  | osm   | lat     | lon    | key     | value | name  |
  | N9402 | 46.5585 | 7.9976 | natural | peak  | Mönch |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND 1 s passes
- THEN no search request has been sent
- AND `#search-result-1-title` shows `Eiger`
- WHEN the user replaces the text of `#search-field` with `mönch`
- AND 2 s pass
- THEN exactly 1 request for the search `mönch` has been sent
- AND exactly 1 search request has been sent

### Requirement: SRCH-21 Reuse of saved answers – expired and offline
A saved answer of that age or older MUST NOT be shown; a new request is sent instead, and its answer replaces the saved one. Offline, no saved answer MUST be used.

#### Scenario: An answer as old as the period is replaced by a new request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 30 days ago, with these places:
  | osm       | lat      | lon     | key     | value      | name           |
  | N31664302 | 46.57763 | 8.00547 | natural | peak       | Eiger          |
  | N9401     | 46.20    | 8.20    | tourism | alpine_hut | Mittellegi Hut |
- AND the search for `eiger` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND the search results are:
  | title |
  | Eiger |
- WHEN the user taps `#search-back`
- AND the user searches for `eiger`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND the search results are:
  | title |
  | Eiger |

#### Scenario: Offline the saved answer is not used, only the saved matches
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value      | name           |
  | N31664302 | 46.57763 | 8.00547 | natural | peak       | Eiger          |
  | N9401     | 46.20    | 8.20    | tourism | alpine_hut | Mittellegi Hut |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND 2 s pass
- THEN the search results are:
  | title |
  | Eiger |
- AND `#search-notice` shows `Offline · showing saved places`

### Requirement: SRCH-22 Coordinates as search text
Text in one of the formats of SRCH-22 (decimal degrees; degrees, minutes, seconds; Swiss grid LV95) MUST be recognised as coordinates (REF-78, REF-79), offline and online, without a request, when its values are in range (SRCH-23). Leading and trailing spaces are ignored. Other spellings of coordinates MAY be recognised too, within the ranges of SRCH-23.

#### Scenario: Coordinates are recognised offline and online without a request
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `  46.6863, 7.8632  `
- THEN the search results are:
  | title                 | line        |
  | 46.6863° N, 7.8632° E | coordinates |
- WHEN the device goes online
- AND 2 s pass
- THEN the search results are:
  | title                 | line        |
  | 46.6863° N, 7.8632° E | coordinates |
- AND no search request has been sent

### Requirement: SRCH-22 Coordinates as search text – decimal degrees
Decimal degrees MUST be recognised: two numbers, whole or with a dot and decimals, with an optional `+` or `-`, separated by a comma, spaces or both, each optionally followed by `°` and then optionally by a hemisphere letter (`N` or `S` for the latitude, `E` or `W` for the longitude, upper or lower case), with optional spaces in between.

#### Scenario: Decimal degrees with a comma, spaces or both, signs and degree signs are recognised
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `46.6863,7.8632`
- THEN `#search-result-1-title` shows `46.6863° N, 7.8632° E`
- WHEN the user replaces the text of `#search-field` with `46.6863 7.8632`
- THEN `#search-result-1-title` shows `46.6863° N, 7.8632° E`
- WHEN the user replaces the text of `#search-field` with `+46.6863 , +7.8632`
- THEN `#search-result-1-title` shows `46.6863° N, 7.8632° E`
- WHEN the user replaces the text of `#search-field` with `46.6863°, 7.8632°`
- THEN `#search-result-1-title` shows `46.6863° N, 7.8632° E`
- WHEN the user replaces the text of `#search-field` with `46 8`
- THEN `#search-result-1-title` shows `46.0000° N, 8.0000° E`
- AND `#search-result-1-line` shows `coordinates`
- WHEN 2 s pass
- THEN no search request has been sent

### Requirement: SRCH-22 Coordinates as search text – hemisphere letters
Decimal degrees MUST be read as follows: either both numbers have a hemisphere letter, one a latitude letter and the other a longitude letter, in either order, and neither has a minus sign; `S` and `W` make the value negative. Or neither has a letter; then the latitude comes first, and south and west are negative.

#### Scenario: Hemisphere letters in either order and minus signs give the same position
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `7.8632° E 46.6863° N`
- THEN `#search-result-1-title` shows `46.6863° N, 7.8632° E`
- WHEN the user replaces the text of `#search-field` with `32.68° S, 70.62° W`
- THEN `#search-result-1-title` shows `32.6800° S, 70.6200° W`
- WHEN the user replaces the text of `#search-field` with `70.62 w 32.68 s`
- THEN `#search-result-1-title` shows `32.6800° S, 70.6200° W`
- WHEN the user replaces the text of `#search-field` with `-32.68, -70.62`
- THEN `#search-result-1-title` shows `32.6800° S, 70.6200° W`
- WHEN 2 s pass
- THEN no search request has been sent

#### Scenario: Coordinates with hemisphere letters lead to their position
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `8.00547E 46.57763N`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger

### Requirement: SRCH-22 Coordinates as search text – degrees, minutes, seconds
Degrees, minutes, seconds MUST be recognised: two values, each of 1 to 3 digits of whole degrees with `°`, 1 or 2 digits of whole minutes with `′` (U+2032), `'` (U+0027), `’` (U+2019) or `‘` (U+2018), 1 or 2 digits of seconds with an optional decimal part and `″` (U+2033), `"` (U+0022), `”` (U+201D) or `“` (U+201C), and a hemisphere letter as above (required for both values); spaces between the parts and an optional comma between the values are allowed.

#### Scenario: Degrees, minutes and seconds are recognised with every allowed mark
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `46°41′10.7″ N, 7°51′47.5″ E`
- THEN `#search-result-1-title` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the user replaces the text of `#search-field` with `46°41'10.7" N 7°51'47.5" E`
- THEN `#search-result-1-title` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the user replaces the text of `#search-field` with `46°41’10.7” N 7°51’47.5” E`
- THEN `#search-result-1-title` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the user replaces the text of `#search-field` with `46° 41‘ 10.7“ N,7° 51‘ 47.5“ E`
- THEN `#search-result-1-title` shows `46°41′10.7″ N, 7°51′47.5″ E`
- AND `#search-result-1-line` shows `coordinates`
- WHEN 2 s pass
- THEN no search request has been sent

#### Scenario: Degrees, minutes and seconds lead to their position
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `46°41'10.7" N 7°51'47.5" E`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.686306° N, 7.863194° E (±0.0001°)

#### Scenario: Degrees, minutes and seconds typed as search text
@android @ios @web
- GIVEN the case `ref-78`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SRCH-22 Coordinates as search text – Swiss grid LV95
Swiss grid LV95 MUST be recognised: two numbers of 7 digits with an optional decimal part, the digits optionally grouped as 1, 3 and 3 digits by `'` or `’`, separated by a comma, spaces or both. The one starting with `2` is the easting, the one starting with `1` the northing, in either order. They are converted to WGS84 by SRCH-24.

#### Scenario: LV95 is recognised with or without groups and in either order
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `2'700'000, 1'100'000`
- THEN `#search-result-1-title` shows `2'700'000, 1'100'000`
- WHEN the user replaces the text of `#search-field` with `1170652 2632479`
- THEN `#search-result-1-title` shows `2'632'479, 1'170'652`
- WHEN the user replaces the text of `#search-field` with `2’632’479 1’170’652`
- THEN `#search-result-1-title` shows `2'632'479, 1'170'652`
- WHEN the user replaces the text of `#search-field` with `2632479,1170652`
- THEN `#search-result-1-title` shows `2'632'479, 1'170'652`
- AND `#search-result-1-line` shows `coordinates`
- WHEN 2 s pass
- THEN no search request has been sent

#### Scenario: LV95 with the northing first leads to Interlaken
@android @ios @web
- GIVEN the app is launched showing Bern at map zoom 12
- WHEN the user searches for `1170652 2632479`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.686295° N, 7.863194° E (±0.0001°)

#### Scenario: LV95 typed as search text, with separators and in either order
@android @ios @web
- GIVEN the case `ref-79`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SRCH-23 Coordinate ranges
Coordinates MUST be accepted only with latitudes within the Web-Mercator limit (DOM-2), longitudes from −180° to 180°, minutes and seconds below 60 and, for LV95, a converted position inside LV95's area of use (DOM-1). Text not recognised as coordinates, including text in these formats with values out of range, MUST be searched as a name (SRCH-5).

#### Scenario: Decimal degrees beyond the latitude limit or 180° are searched as a name
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `85.06, 7.8632`
- AND 1 s passes
- THEN exactly 1 request for the search `85.06, 7.8632` has been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `46.6863, 180.5`
- AND 2 s pass
- THEN exactly 1 request for the search `46.6863, 180.5` has been sent
- WHEN the user replaces the text of `#search-field` with `85.0511, 180`
- AND 2 s pass
- THEN `#search-result-1-title` shows `85.0511° N, 180.0000° E`
- WHEN the user replaces the text of `#search-field` with `-85.0511 -180`
- AND 2 s pass
- THEN `#search-result-1-title` shows `85.0511° S, 180.0000° W`
- AND exactly 2 search requests have been sent

#### Scenario: Minutes or seconds of 60 are searched as a name
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `46°60′00.0″ N, 7°51′47.5″ E`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `46°41′60.0″ N, 7°51′47.5″ E`
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- WHEN the user replaces the text of `#search-field` with `46°59′59.9″ N, 7°51′47.5″ E`
- AND 2 s pass
- THEN `#search-result-1-title` shows `46°59′59.9″ N, 7°51′47.5″ E`
- AND exactly 2 search requests have been sent

#### Scenario: LV95 outside its area of use is searched as a name
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `2000000 1200000`
- AND 1 s passes
- THEN exactly 1 request for the search `2000000 1200000` has been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `2600000 1200000`
- AND 2 s pass
- THEN `#search-result-1-title` shows `2'600'000, 1'200'000`
- AND exactly 1 search request has been sent

#### Scenario: LV95 is defined only inside its area of use, bounds included
@android @ios @web
- GIVEN the case `ref-76`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SRCH-24 LV95 to WGS84
Typed LV95 coordinates (easting E, northing N, in metres) MUST be converted to WGS84 with swisstopo's approximate formulas for LV95 → WGS84: y = (E − 2 600 000) / 1 000 000 and x = (N − 1 200 000) / 1 000 000; λ' = 2.6779094 + 4.728982·y + 0.791484·y·x + 0.1306·y·x² − 0.0436·y³; φ' = 16.9023892 + 3.238272·x − 0.270978·y² − 0.002528·x² − 0.0447·y²·x − 0.0140·x³; longitude = λ' · 100 / 36, latitude = φ' · 100 / 36 (degrees).

#### Scenario: Typed LV95 coordinates lead to their converted positions
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `2600000 1200000`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.951081° N, 7.438637° E (±0.0001°)
- WHEN the user searches for `2700000, 1100000`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.044127° N, 8.730499° E (±0.0001°)

#### Scenario: LV95 to WGS84 at swisstopo's reference point
@android @ios @web
- GIVEN the case `ref-74`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 to WGS84 at Interlaken
@android @ios @web
- GIVEN the case `ref-75`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: LV95 search texts are converted to WGS84
@android @ios @web
- GIVEN the case `ref-79`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SRCH-25 Coordinates entry
Recognised coordinates MUST be the list's only entry. Its second line MUST be `coordinates`, and its distance is from the crosshair (SRCH-15).

#### Scenario: The coordinates entry is the only entry, with its distance from the crosshair
@android @ios @web
- GIVEN the app has saved the answer to `route 46` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm   | lat     | lon    | key     | value   | name           |
  | W9501 | 46.6963 | 7.8632 | highway | primary | Route 46 Alp 8 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `46 8`
- THEN the search results are:
  | title                 | line        |
  | 46.0000° N, 8.0000° E | coordinates |
- WHEN the user replaces the text of `#search-field` with `46.57763, 8.00547`
- THEN the search results are:
  | title                 | line        | distance |
  | 46.5776° N, 8.0055° E | coordinates | 16 km    |
- WHEN the user replaces the text of `#search-field` with `46.68377 7.84393`
- THEN the search results are:
  | title                 | line        | distance |
  | 46.6838° N, 7.8439° E | coordinates | 1.5 km   |

### Requirement: SRCH-25 Coordinates entry – title
The entry's title MUST be the typed values in the map's format for their kind, whatever the `Coordinates` setting: decimal degrees in the `Decimal` format and degrees, minutes, seconds in the `Degrees, minutes, seconds` format of MAP-10; LV95 as the typed easting and northing, not converted back from the position, in the `Swiss grid LV95` format of MAP-10 (whole metres rounded half up, easting first).

#### Scenario: Decimal degrees and degrees, minutes, seconds keep their format whatever the setting
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `46.68630, 7.86320`
- THEN `#search-result-1-title` shows `46.6863° N, 7.8632° E`
- WHEN the user replaces the text of `#search-field` with `46°41'10.7" N 7°51'47.5" E`
- THEN `#search-result-1-title` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the user replaces the text of `#search-field` with `46°1′5″ N 7°5′7″ E`
- THEN `#search-result-1-title` shows `46°01′05.0″ N, 7°05′07.0″ E`

#### Scenario: LV95 shows the typed easting and northing, easting first
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the user types `1170652 2632479`
- THEN `#search-result-1-title` shows `2'632'479, 1'170'652`
- WHEN the user replaces the text of `#search-field` with `2632479.5 1170652.5`
- THEN `#search-result-1-title` shows `2'632'480, 1'170'653`
- WHEN the user replaces the text of `#search-field` with `2'700'000.4, 1'099'999.6`
- THEN `#search-result-1-title` shows `2'700'000, 1'100'000`

### Requirement: SRCH-27 Choosing a result
A tap anywhere on an entry MUST return to the map with the entry's position as the map centre (±0.0001°), at the zoom of SRCH-28. The map MUST be shown already there: no animated move from the previous view.

#### Scenario: A tap on any part of an entry shows the map at the entry's position
@android @ios @web
- GIVEN the search for `eiger` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- WHEN the user taps `#search-result-1-distance`
- THEN `#map-screen` is shown
- AND the map centre is Eiger
- AND the map zoom is 13
- WHEN the user drags the map 100 pt left
- AND the user searches for `eiger`
- AND the user taps `#search-result-1-line`
- THEN the map centre is Eiger
- WHEN the user drags the map 100 pt left
- AND the user searches for `eiger`
- AND the user taps `#search-result-1-title`
- THEN the map centre is Eiger

#### Scenario: The chosen place is shown without an animated move
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `46.57763, 8.00547`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 13
- AND the map has drawn no frame with another camera since the return

### Requirement: SRCH-27 Choosing a result – kept state
On choosing, the selected time and the overlay MUST stay as they were, and the search text MUST NOT be kept.

#### Scenario: Choosing keeps the selected time and the overlay and drops the text
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 03:00
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user searches for `46.57763, 8.00547`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the time under the needle is 03:00
- AND `#overlay-option-sun-shade` is selected
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` shows `Search places or coordinates`
- AND `#search-result-1` is not shown

### Requirement: SRCH-27 Choosing a result – start move
Choosing MUST count as the user moving the map: when `Start at` is `My location` and no fresh position has arrived yet since launch, the map MUST NOT move to the first position later (MAP-5).

#### Scenario: A chosen result cancels the move to the first position of My location
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- WHEN the user searches for `46.57763, 8.00547`
- AND the user taps `#search-result-1`
- AND the device reports the position Lauterbrunnen
- AND 2 s pass
- THEN the map centre is Eiger

### Requirement: SRCH-28 Zoom on choosing
The zoom after choosing MUST be: for an entry with an area (Photon's extent) that does not fit into the map at zoom 13 when the map is centred on the entry's position, the largest zoom at which it fits, but at least 5; for every other entry, coordinates included, the current zoom, but at least 13 and at most 17.

#### Scenario: Coordinates chosen at zoom 12 are shown at zoom 13
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `46.57763, 8.00547`
- AND the user taps `#search-result-1`
- THEN the map zoom is 13

#### Scenario: An entry without an area keeps a current zoom between 13 and 17
@android @ios @web
- GIVEN the search for `eiger` is answered with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 15.5
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 15.5

#### Scenario: An area that fits at zoom 13 keeps the current zoom
@android @ios @web
- GIVEN the search for `kapelle` is answered with these places:
  | osm   | lat  | lon | key     | value            | name    | extent                       |
  | W9601 | 46.0 | 8.0 | amenity | place_of_worship | Kapelle | 7.995, 46.005, 8.005, 45.995 |
- AND the app is launched showing Interlaken at map zoom 16
- WHEN the user searches for `kapelle`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E
- AND the map zoom is 16

#### Scenario: A very large area is shown at zoom 5
@android @ios @web
- GIVEN the search for `big region` is answered with these places:
  | osm   | lat  | lon | key   | value  | name       | extent                   |
  | R9301 | 46.0 | 8.0 | place | region | Big Region | -12.0, 66.0, 28.0, 26.0 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `big region`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E
- AND the map zoom is 5

#### Scenario: An area that does not fit at zoom 13 is fitted also from a lower current zoom
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the search for `area` is answered with these places:
  | osm   | lat  | lon | key      | value          | name      | extent               |
  | R9701 | 46.0 | 8.0 | boundary | administrative | Test Area | 7.5, 46.5, 8.5, 45.5 |
- AND the app is launched showing Interlaken at map zoom 6
- WHEN the user searches for `area`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E (±0.0001°)
- AND the map zoom is 8.14 (±0.01)

### Requirement: SRCH-28 Zoom on choosing – fitting the area
An area MUST count as fitting at zoom z when, in Web Mercator with a world 512 · 2^z pt wide, its edge farthest from the entry's position in each direction lies within the map's half width and half height: z_fit = min(log₂(W / 2 / (512 · dx)), log₂(H / 2 / (512 · dy))), where dx is the larger distance in normalized Mercator x (world width 1) from the entry's position to the area's west and east edges, and dy likewise to its north and south edges.

#### Scenario: An area of one degree is shown at the largest zoom at which it fits
@android @web
- GIVEN the window is 400 × 800 pt
- AND the search for `area` is answered with these places:
  | osm   | lat  | lon | key      | value          | name      | extent              |
  | R9701 | 46.0 | 8.0 | boundary | administrative | Test Area | 7.5, 46.5, 8.5, 45.5 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `area`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E (±0.0001°)
- AND the map zoom is 8.14 (±0.01)

#### Scenario: An area of one degree is fitted in a window 402 pt wide
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the search for `area` is answered with these places:
  | osm   | lat  | lon | key      | value          | name      | extent              |
  | R9701 | 46.0 | 8.0 | boundary | administrative | Test Area | 7.5, 46.5, 8.5, 45.5 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `area`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E (±0.0001°)
- AND the map zoom is 8.14 (±0.01)

### Requirement: SRCH-28 Zoom on choosing – map size
W × H in the fit MUST be the map's size in pt when the search page was opened (UI-4).

#### Scenario: The area is fitted to the map size when the page was opened, also after a rotation
@android @web
- GIVEN the window is 400 × 800 pt
- AND the search for `area` is answered with these places:
  | osm   | lat  | lon | key      | value          | name      | extent              |
  | R9701 | 46.0 | 8.0 | boundary | administrative | Test Area | 7.5, 46.5, 8.5, 45.5 |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `area`
- WHEN the device is rotated to landscape
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E (±0.0001°)
- AND the map zoom is 8.14 (±0.01)

#### Scenario: The area is fitted to the portrait map of a window 402 pt wide after a rotation
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the search for `area` is answered with these places:
  | osm   | lat  | lon | key      | value          | name      | extent              |
  | R9701 | 46.0 | 8.0 | boundary | administrative | Test Area | 7.5, 46.5, 8.5, 45.5 |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `area`
- WHEN the device is rotated to landscape
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E (±0.0001°)
- AND the map zoom is 8.14 (±0.01)

### Requirement: SRCH-29 Clear saved places
The button `Clear saved places` on the Settings page (its place in SET-2) MUST remove every saved place and every saved answer, without asking for confirmation, and the Settings page MUST then show `Saved places cleared` below the button. The line MUST stay until the user leaves the Settings page.

#### Scenario: Clear saved places removes places and answers at once and says so until the page is left
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN no dialog is shown
- AND `#clear-saved-message` shows `Saved places cleared`
- AND `#clear-saved-message` lies below `#clear-saved-button`
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`
- WHEN 60 s pass
- AND the device is rotated to landscape
- THEN `#clear-saved-message` shows `Saved places cleared`
- WHEN the user taps `#settings-back`
- AND the user taps `#settings-button`
- THEN `#clear-saved-message` is not shown

#### Scenario: Cleared places and answers are no longer used by the search
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- AND the user goes back
- AND the user taps `#coordinates-label`
- AND the user types `eiger`
- THEN `#search-result-1` is not shown
- WHEN 1 s passes
- THEN exactly 1 request for the search `eiger` has been sent
- AND `#search-none-found` shows `No places found`

### Requirement: SRCH-29 Clear saved places – failure
When the removal fails, the page MUST show `Saved places could not be cleared. Try again.` in the same place instead, and the button stays enabled.

#### Scenario: A failed removal says so and the button can be tapped again
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND removing the saved places fails
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places could not be cleared. Try again.`
- AND `#clear-saved-message` lies below `#clear-saved-button`
- AND `#clear-saved-button` is enabled
- WHEN the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- AND the app has saved no places

### Requirement: SRCH-29 Clear saved places – kept data
Map and elevation tiles, regions and settings MUST be kept.

#### Scenario: Clearing saved places keeps the settings
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- AND the app has saved no places

#### Scenario: Clearing saved places keeps the stored tiles
@android @ios
- GIVEN the device has stored the map tile `12/2137/1445`, received 1 day ago
- AND the device has stored the elevation tile `12/2137/1445`, received 1 day ago
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN the app has saved no places
- AND the device has stored the map tile `12/2137/1445`
- AND the device has stored the elevation tile `12/2137/1445`

#### Scenario: Clearing saved places keeps a downloaded region on Android
@android
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the user goes back
- AND the user taps `#clear-saved-button`
- THEN the app has saved no places
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Clearing saved places keeps a downloaded region on iOS
@ios
- GIVEN the device has 10000 MiB of free storage
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat      | lon     | key     | value | name  |
  | N31664302 | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the user goes back
- AND the user taps `#clear-saved-button`
- THEN the app has saved no places
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
