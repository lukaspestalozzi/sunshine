# place-search Specification

## Purpose

The `Search` page: typing a place or coordinates, the notice line, the entries of the list, the saved places and answers, typed coordinates, the choice of a result and the recent entries (SPEC 3.7, FIND-1 to FIND-8).

## Requirements

### Requirement: FIND-1 Search page
The search pill MUST open `Search`, online or offline.
The field MUST be empty and focused, with the keyboard shown, and read `Search places or coordinates`; a clear button MUST appear while it holds text.
Distances, bias and order MUST use the map centre at the time the page opened.
While the list has entries for a typed text, it MUST end with the search attribution (SRC-2), linked.

#### Scenario: The search pill opens Search with an empty, focused field
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#search-field` shows `Search places or coordinates`
- AND `#search-field` has the keyboard focus
- AND `#search-clear` is not shown

#### Scenario: The on-screen keyboard is shown when Search opens
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` has the keyboard focus
- AND the on-screen keyboard is shown

#### Scenario: The search pill opens Search offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#search-field` shows `Search places or coordinates`
- AND `#search-field` has the keyboard focus

#### Scenario: Search opens with an empty field again after an earlier search
@android @ios @web
- GIVEN the app is launched
- AND the user searches for `eiger`
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- THEN `#search-field` shows `Search places or coordinates`
- AND `#search-field` has the keyboard focus
- AND `#search-result-1` is not shown
- AND `#search-none-found` is not shown

#### Scenario: A clear button appears while the field holds text
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `e`
- THEN `#search-clear` is shown
- WHEN the user presses `Backspace`
- THEN `#search-clear` is not shown
- AND `#search-field` shows `Search places or coordinates`

#### Scenario: The clear button empties the field
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- AND the user types `eiger`
- WHEN the user taps `#search-clear`
- THEN `#search-field` shows `Search places or coordinates`
- AND `#search-clear` is not shown

#### Scenario: The distance and the bias use the map centre, not the user's position
@android @ios @web
- GIVEN the app's location access is precise
- AND every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position Eiger
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title | distance |
  | Eiger | 16 km    |
- AND the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.7  |
  | lon   | 7.9   |
  | limit | 10    |

#### Scenario: The order of the saved matches uses the map centre
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eig` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value       | name         | city        | state | countrycode |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse | Interlaken  | Bern  | CH          |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger        | Grindelwald | Bern  | CH          |
- AND the app is launched showing Grindelwald at map zoom 12
- WHEN the user searches for `eig`
- THEN the search results are:
  | title        |
  | Eiger        |
  | Eigerstrasse |

#### Scenario: The list ends with the linked search attribution while it has entries
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value       | name         | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger        | Grindelwald | Bern  | CH          |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse | Interlaken  | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#search-attribution` lies below `#search-result-2`
- WHEN the user taps `Photon` in `#search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- WHEN the user taps `OpenStreetMap` in `#search-attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app

#### Scenario: The search attribution shows with saved places offline and not without entries
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#search-attribution` lies below `#search-result-1`
- WHEN the user replaces the text of `#search-field` with `zzz`
- THEN `#search-result-1` is not shown
- AND `#search-attribution` is not shown

### Requirement: FIND-1 Search page – journey
Apps: on a device the search pill MUST open `Search`, online or offline, with the field empty and focused and the keyboard shown.
Distances, bias and order MUST use the map centre at the time the page opened.

#### Scenario: Journey: Finding a place
@android @ios
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the next request to `photon.komoot.io` is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` shows `Search places or coordinates`
- AND `#search-field` has the keyboard focus
- AND the on-screen keyboard is shown
- WHEN the user types `eiger`
- AND 1 s passes
- THEN `#search-notice` shows `Searching…`
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown
- AND the search results are:
  | title | line                         | distance |
  | Eiger | peak · Grindelwald, Bern, CH | 16 km    |
- WHEN the user taps `#search-result-1`
- THEN `#search-page` is not shown
- AND the map centre is Eiger
- AND the map zoom is 13
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title | line                         |
  | Eiger | peak · Grindelwald, Bern, CH |
- WHEN the user types `2'632'479, 1'170'652`
- AND 1 s passes
- THEN the search results are:
  | title                | line        |
  | 2'632'479, 1'170'652 | coordinates |
- AND exactly 1 search request has been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is Interlaken
- WHEN the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- THEN the map centre is Lauterbrunnen
- WHEN the user searches for `46°41′10.7″ N, 7°51′47.5″ E`
- AND the user taps `#search-result-1`
- THEN the map centre is Interlaken
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-back`
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the device goes offline
- AND the user searches for `eig`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND the search results are:
  | title | distance |
  | Eiger | 16 km    |
- WHEN the user replaces the text of `#search-field` with `zzz`
- THEN `#search-none-found` shows `No places found`
- WHEN every search is answered with HTTP 500
- AND the device goes online
- AND the user replaces the text of `#search-field` with `eig`
- AND 1 s passes
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND the search results are:
  | title |
  | Eiger |
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title | line                         |
  | eig   | search                       |
  | Eiger | peak · Grindelwald, Bern, CH |
- WHEN the user goes back
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN `#search-recent-heading` is not shown
- AND `#search-recent-1` is not shown

### Requirement: FIND-2 Typing
On every change of text, and when the device goes online or offline: an empty text MUST show the recent entries (FIND-8), online or offline; coordinates (FIND-6) MUST show one entry for them, without a request; any other text MUST show the matching saved places at once, and then, online and with 3 or more characters, after a pause of 250 ms to 1 s (GEN-3), a saved answer that may be reused (FIND-5) or a new request to Photon (NETW-7).

#### Scenario: An empty text without recent entries shows nothing online
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND 1 s passes
- THEN `#search-result-1` is not shown
- AND `#search-none-found` is not shown
- AND `#search-notice` is not shown
- AND no search requests have been sent

#### Scenario: An empty text without recent entries shows nothing offline
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND 1 s passes
- THEN `#search-result-1` is not shown
- AND `#search-none-found` is not shown
- AND no search requests have been sent

#### Scenario: Deleting the whole text shows nothing again
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `e`
- THEN the search results are:
  | title |
  | Eiger |
- WHEN the user presses `Backspace`
- THEN `#search-result-1` is not shown
- AND `#search-none-found` is not shown

#### Scenario: Coordinates show one entry without a request
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46.6863, 7.8632`
- THEN the search results are:
  | line        |
  | coordinates |
- AND `#search-notice` is not shown
- AND no search requests have been sent

#### Scenario: The matching saved places show at once, before any request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- THEN the search results are:
  | title | distance |
  | Eiger | 16 km    |
- AND no search requests have been sent

#### Scenario: A request is sent after a pause of 250 ms to 1 s
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND 0.24 s pass
- THEN no search requests have been sent
- WHEN 0.76 s pass
- THEN exactly 1 request for the search `eig` has been sent

#### Scenario: A text of two characters shows the saved places and sends no request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `ei`
- AND 2 s pass
- THEN the search results are:
  | title |
  | Eiger |
- AND no search requests have been sent

#### Scenario: No request is sent offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- WHEN the user searches for `eiger`
- AND 2 s pass
- THEN no search requests have been sent

#### Scenario: A saved answer that may be reused shows after the pause, without a request
@android @ios @web
- GIVEN the app has saved the answer to `eig` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger        |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- THEN the search results are:
  | title        |
  | Eigerstrasse |
  | Eiger        |
- WHEN 1 s passes
- THEN the search results are:
  | title        |
  | Eiger        |
  | Eigerstrasse |
- AND no search requests have been sent

#### Scenario: The text is handled again when the device goes online
@android @ios @web
- GIVEN the device is offline
- AND every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-result-1` is not shown
- AND no search requests have been sent
- WHEN the device goes online
- AND 1 s passes
- THEN exactly 1 request for the search `eiger` has been sent
- AND the search results are:
  | title |
  | Eiger |

#### Scenario: The text is handled again when the device goes offline
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- WHEN the device goes offline
- THEN `#search-notice` shows `Offline · showing saved places`
- WHEN 2 s pass
- THEN `#search-notice` shows `Offline · showing saved places`
- AND exactly 1 search request has been sent

### Requirement: FIND-2 Typing – one request
Each change MUST cancel the previous one's work and request, so at most one request runs.
A failed request MUST NOT be retried.

#### Scenario: A text typed in one go sends one request, for the whole text
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND exactly 1 request for the search `eiger` has been sent

#### Scenario: A change of text during the pause sends no request for the earlier text
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND 0.2 s pass
- AND the user types `er`
- AND 0.24 s pass
- THEN no search requests have been sent
- WHEN 0.76 s pass
- THEN exactly 1 search request has been sent
- AND exactly 1 request for the search `eiger` has been sent

#### Scenario: A change of text cancels the running request
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND 1 s passes
- AND the user types `e`
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- AND exactly 1 request for the search `eige` has been sent
- AND at most 1 requests to `photon.komoot.io` were in progress at the same time

#### Scenario: The answer to an earlier text is neither shown nor saved after the text changed
@android @ios @web
- GIVEN the search for `eig` is answered after 3 s
- AND the search for `eig` is answered with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
- AND the search for `eige` is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND 1 s passes
- AND the user types `e`
- AND 2 s pass
- THEN the search results are:
  | title |
  | Eiger |
- WHEN 3 s pass
- THEN the search results are:
  | title |
  | Eiger |
- AND the app has not saved an answer to `eig`

#### Scenario: A failed search request is not retried
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- AND 60 s pass
- THEN exactly 1 search request has been sent
- AND `#search-notice` shows `Search unavailable · showing saved places`

### Requirement: FIND-3 Notice line
Offline, the notice line MUST read `Offline · showing saved places`.
While a request runs, it MUST read `Searching…`.
After a failed request, it MUST read `Search unavailable · showing saved places`.
`No places found` MUST stand where the list is empty after an answer, or offline or after a failure when no saved place matches.

#### Scenario: Offline the notice line says that saved places are shown
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND the search results are:
  | title |
  | Eiger |
- AND `#search-none-found` is not shown

#### Scenario: No places found stands offline when no saved place matches
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `zzz`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

#### Scenario: Searching… shows while the request runs and No places found after an empty answer
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- AND `#search-none-found` is not shown
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown
- AND `#search-none-found` shows `No places found`

#### Scenario: After a failed request the notice line says so and the saved places stay
@android @ios @web
- GIVEN every search fails with a network error
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND the search results are:
  | title |
  | Eiger |
- AND `#search-none-found` is not shown

#### Scenario: No places found stands after a failed request when no saved place matches
@android @ios @web
- GIVEN every search is answered with an unreadable body
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

#### Scenario: An answer with places shows neither a notice nor No places found
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-result-1` is shown
- AND `#search-notice` is not shown
- AND `#search-none-found` is not shown

#### Scenario: No places found does not stand online for a text too short for a request
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user types `zz`
- AND 2 s pass
- THEN `#search-result-1` is not shown
- AND `#search-none-found` is not shown
- AND `#search-notice` is not shown

### Requirement: FIND-4 Results
Each entry MUST show a title, a second line `<kind> · <place>, <region>, <country code>`, and the distance at the right.
The title MUST be the result's name; without a name, its street and house number, or the street alone.

#### Scenario: An entry shows its title, its second line and its distance at the right
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title | line                         | distance |
  | Eiger | peak · Grindelwald, Bern, CH | 16 km    |
- AND `#search-result-1-distance` lies right of `#search-result-1-title`
- AND `#search-result-1-distance` lies right of `#search-result-1-line`

#### Scenario: Without a name the title is the street and house number, or the street alone
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key      | value       | type   | street       | housenumber | city        | state | countrycode |
  | N11 | 46.68377 | 7.84393 | building | yes         | house  | Eigerstrasse | 12          | Interlaken  | Bern  | CH          |
  | W12 | 46.6242  | 8.0414  | highway  | residential | street | Dorfstrasse  |             | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `strasse`
- THEN `#search-result-1-title` shows `Eigerstrasse<separator>12` where:
  | placeholder | value    |
  | separator   | any text |
- AND `#search-result-2-title` shows `Dorfstrasse`
- AND `#search-result-3` is not shown

#### Scenario: An empty or blank name counts as no name
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat     | lon    | key     | value       | name    | street      | city        |
  | W21 | 46.6242 | 8.0414 | highway | residential | <empty> | Dorfstrasse | Grindelwald |
  | N22 | 46.63   | 8.05   | natural | peak        | <blank> |             | Grindelwald |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `dorf`
- THEN the search results are:
  | title       |
  | Dorfstrasse |

### Requirement: FIND-4 Results – second line
The kind MUST be `address` for a house number without a name, `street` for a street, else Photon's `osm_value` with `_` as spaces (its `osm_key` when the value is `yes`); the place MUST be the city, else the county; missing parts MUST be left out.

#### Scenario: The kind is address for a house number without a name and street for a street
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key      | value       | type   | street       | housenumber | city        | state | countrycode |
  | N11 | 46.68377 | 7.84393 | building | yes         | house  | Eigerstrasse | 12          | Interlaken  | Bern  | CH          |
  | W12 | 46.6242  | 8.0414  | highway  | residential | street | Dorfstrasse  |             | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `strasse`
- THEN the search results are:
  | line                           |
  | address · Interlaken, Bern, CH |
  | street · Grindelwald, Bern, CH |

#### Scenario: The kind of a named result is its osm_value with spaces, or its osm_key when the value is yes
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat     | lon    | key      | value      | name               | street  | housenumber | city        | state | countrycode |
  | N31 | 46.6100 | 7.9000 | tourism  | alpine_hut | Berghaus Alpenrose |         |             | Wilderswil  | Bern  | CH          |
  | W32 | 46.6242 | 8.0414 | building | yes        | Kirche Grindelwald |         |             | Grindelwald | Bern  | CH          |
  | N33 | 46.6863 | 7.8632 | tourism  | hotel      | Hotel Eiger        | Höheweg | 5           | Interlaken  | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `haus`
- THEN the search results are:
  | title              | line                              |
  | Berghaus Alpenrose | alpine hut · Wilderswil, Bern, CH |
  | Kirche Grindelwald | building · Grindelwald, Bern, CH  |
  | Hotel Eiger        | hotel · Interlaken, Bern, CH      |

#### Scenario: The place is the city, else the county, and missing parts are left out
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name        | city        | county               | state | countrycode |
  | N41 | 46.57763 | 8.00547 | natural | peak  | Eiger       | Grindelwald | Interlaken-Oberhasli | Bern  | CH          |
  | N42 | 46.5585  | 7.9973  | natural | peak  | Mönch       |             | Interlaken-Oberhasli | Bern  | CH          |
  | N43 | 46.5367  | 7.9626  | natural | peak  | Jungfrau    |             |                      | Bern  | CH          |
  | N44 | 46.5933  | 8.0733  | natural | peak  | Mittellegi  | Grindelwald |                      |       | CH          |
  | N45 | 46.6380  | 8.1150  | natural | peak  | Wetterhorn  | Grindelwald |                      | Bern  |             |
  | N46 | 46.6850  | 8.0530  | natural | peak  | Schwarzhorn |             |                      |       |             |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `peaks`
- THEN the search results are:
  | title       | line                                  |
  | Eiger       | peak · Grindelwald, Bern, CH          |
  | Mönch       | peak · Interlaken-Oberhasli, Bern, CH |
  | Jungfrau    | peak · Bern, CH                       |
  | Mittellegi  | peak · Grindelwald, CH                |
  | Wetterhorn  | peak · Grindelwald, Bern              |
  | Schwarzhorn | peak                                  |

### Requirement: FIND-4 Results – distance
The distance MUST be rounded half up and written in whole tens of metres while it rounds to less than 1000 m (`170 m`), with one decimal of a kilometre while it rounds to less than 10.0 km (`1.0 km`), else in whole kilometres (`16 km`).

#### Scenario: Distances are written in tens of metres, with one decimal of a kilometre, or in whole kilometres
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | N51 | 46.68783 | 7.8632  | place   | locality    | Near         |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger        |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `places`
- THEN the search results are:
  | title        | distance |
  | Near         | 170 m    |
  | Eigerstrasse | 1.5 km   |
  | Eiger        | 16 km    |

#### Scenario: A distance that rounds to 1000 m is written 1.0 km, and one that rounds to 10.0 km is written 10 km
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon    | key   | value    | name    |
  | N52 | 46.69524 | 7.8632 | place | locality | Alpha   |
  | N53 | 46.69526 | 7.8632 | place | locality | Bravo   |
  | N54 | 46.7757  | 7.8632 | place | locality | Charlie |
  | N55 | 46.7759  | 7.8632 | place | locality | Delta   |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `places`
- THEN the search results are:
  | title   | distance |
  | Alpha   | 990 m    |
  | Bravo   | 1.0 km   |
  | Charlie | 9.9 km   |
  | Delta   | 10 km    |

### Requirement: FIND-4 Results – dropped and merged entries
Results without a name or street, or beyond the map's latitude limit, MUST be dropped.
Two entries with the same name, ignoring case and accents, within a distance between 200 and 500 m (GEN-3) MUST be one; the first MUST be kept.

#### Scenario: A result without a name or street is dropped
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key      | value | name  | housenumber | city        |
  | N61 | 46.6242  | 8.0414  | building | yes   |       | 7           | Grindelwald |
  | N1  | 46.57763 | 8.00547 | natural  | peak  | Eiger |             | Grindelwald |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `grindelwald`
- THEN the search results are:
  | title |
  | Eiger |

#### Scenario: No places found stands when every result of an answer is dropped
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat     | lon    | key      | value | housenumber | city        |
  | N61 | 46.6242 | 8.0414 | building | yes   | 7           | Grindelwald |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `grindelwald`
- THEN `#search-result-1` is not shown
- AND `#search-none-found` shows `No places found`

#### Scenario: A result beyond the map's latitude limit is dropped
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat    | lon | key   | value    | name           |
  | N62 | 85.06  | 8.0 | place | locality | Far north      |
  | N63 | -85.06 | 8.0 | place | locality | Far south      |
  | N64 | 85.05  | 8.0 | place | locality | Near the limit |
- AND the app is launched
- WHEN the user searches for `limit`
- THEN the search results are:
  | title          |
  | Near the limit |

#### Scenario: Two entries with the same name 150 m apart are one, and the first is kept
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon    | key     | value   | name   |
  | N71 | 46.5590  | 7.8920 | place   | village | Mürren |
  | N72 | 46.56035 | 7.8920 | railway | station | MURREN |
- AND the app is launched showing Mürren at map zoom 12
- WHEN the user searches for `murren`
- THEN the search results are:
  | title  | line    |
  | Mürren | village |

#### Scenario: Two entries with the same name 600 m apart stay two
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat     | lon    | key     | value   | name   |
  | N71 | 46.5590 | 7.8920 | place   | village | Mürren |
  | N73 | 46.5644 | 7.8920 | railway | station | MURREN |
- AND the app is launched showing Mürren at map zoom 12
- WHEN the user searches for `murren`
- THEN the search results are:
  | title  | line    |
  | Mürren | village |
  | MURREN | station |

### Requirement: FIND-4 Results – order and length
The saved matches MUST be sorted by distance; an answer's results MUST replace them, in Photon's order.
The list MUST hold at most 10 entries.

#### Scenario: The saved matches are sorted by distance
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eig` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger        |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN the search results are:
  | title        | distance |
  | Eigerstrasse | 1.5 km   |
  | Eiger        | 16 km    |

#### Scenario: An answer's results replace the saved matches, in Photon's order
@android @ios @web
- GIVEN the app has saved the answer to `eigerstrasse` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
- AND the search for `eig` is answered with these places:
  | osm | lat      | lon     | key     | value       | name             |
  | N1  | 46.57763 | 8.00547 | natural | peak        | Eiger            |
  | N51 | 46.68783 | 7.8632  | tourism | guest_house | Eiger Guesthouse |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- THEN the search results are:
  | title        |
  | Eigerstrasse |
- WHEN 1 s passes
- THEN the search results are:
  | title            | distance |
  | Eiger            | 16 km    |
  | Eiger Guesthouse | 170 m    |

#### Scenario: An answer without places replaces the saved matches with No places found
@android @ios @web
- GIVEN the app has saved the answer to `eigerstrasse` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value       | name         |
  | W2  | 46.68377 | 7.84393 | highway | residential | Eigerstrasse |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- THEN the search results are:
  | title        |
  | Eigerstrasse |
- WHEN 1 s passes
- THEN `#search-result-1` is not shown
- AND `#search-none-found` shows `No places found`

#### Scenario: The list holds at most 10 entries
@android @ios @web
- GIVEN the device is offline
- AND the app has saved 12 generated places and 12 generated answers, the newest received 1 day ago
- AND the app is launched
- WHEN the user searches for `generated`
- THEN `#search-result-10` is shown
- AND `#search-result-11` is not shown

### Requirement: FIND-5 Saved places and answers
Every result of an answer that is not dropped MUST be saved as a place, once per map object, and every answer MUST be saved, empty ones included.
A saved place MUST match when every typed word starts a word of its title, in any order, ignoring case and accents.

#### Scenario: The results of an answer are saved as places, apart from the dropped ones
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key      | value       | name  | street       | housenumber |
  | N1  | 46.57763 | 8.00547 | natural  | peak        | Eiger |              |             |
  | W12 | 46.68377 | 7.84393 | highway  | residential |       | Eigerstrasse |             |
  | N61 | 46.6242  | 8.0414  | building | yes         |       |              | 7           |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the app has saved exactly 2 places
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has saved exactly 1 place titled `Eigerstrasse`
- AND the app has saved an answer to `eiger`

#### Scenario: A map object that two answers hold is saved once
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `eig`
- AND 1 s passes
- AND the user types `er`
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- AND the app has saved an answer to `eig`
- AND the app has saved an answer to `eiger`
- AND the app has saved exactly 1 place

#### Scenario: An empty answer is saved and reused
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `zermatt`
- THEN the app has saved an answer to `zermatt`
- AND the app has saved no places
- WHEN the user taps `#search-clear`
- AND the user types `zermatt` in `#search-field`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND `#search-none-found` shows `No places found`

#### Scenario: A saved place matches when every typed word starts a word of its title, in any order
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `scheidegg` for the rounded crosshair 46.6, 8.0, received 1 day ago, with these places:
  | osm | lat     | lon    | key     | value | name             |
  | N81 | 46.5853 | 7.9610 | natural | pass  | Kleine Scheidegg |
  | N82 | 46.6553 | 8.1010 | natural | pass  | Grosse Scheidegg |
- AND the app is launched showing Kleine Scheidegg at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `sch kl`
- THEN the search results are:
  | title            |
  | Kleine Scheidegg |
- WHEN the user replaces the text of `#search-field` with `scheidegg`
- THEN the search results are:
  | title            |
  | Kleine Scheidegg |
  | Grosse Scheidegg |
- WHEN the user replaces the text of `#search-field` with `eidegg`
- THEN `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `kleine gr`
- THEN `#search-result-1` is not shown

#### Scenario: A saved place matches ignoring case and accents
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `mur` for the rounded crosshair 46.6, 7.9, received 1 day ago, with these places:
  | osm | lat     | lon    | key   | value   | name   |
  | N71 | 46.5590 | 7.8920 | place | village | Mürren |
  | N91 | 46.9280 | 7.1170 | place | town    | Murten |
- AND the app is launched showing Mürren at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user types `MUR`
- THEN the search results are:
  | title  |
  | Mürren |
  | Murten |
- WHEN the user replaces the text of `#search-field` with `mürt`
- THEN the search results are:
  | title  |
  | Murten |

### Requirement: FIND-5 Saved places and answers – reuse
Online, a saved answer for the same text and bias that is younger than `Reuse searches for` (CFG-1) MUST be shown without a request; an older one MUST be replaced by a new request.
Offline, saved answers MUST NOT be used.

#### Scenario: A saved answer younger than Reuse searches for is shown without a request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 29 days ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title |
  | Eiger |
- AND `#search-notice` is not shown
- AND no search requests have been sent

#### Scenario: A saved answer older than Reuse searches for is replaced by a new request
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 31 days ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND every search is answered with these places:
  | osm | lat     | lon    | key     | value   | name           |
  | N92 | 46.5747 | 7.9736 | railway | station | Eigergletscher |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 request for the search `eiger` has been sent
- AND the search results are:
  | title          |
  | Eigergletscher |
- WHEN the user taps `#search-clear`
- AND the user types `eiger` in `#search-field`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND the search results are:
  | title          |
  | Eigergletscher |

#### Scenario: With Reuse searches for at 1 hour an answer of 2 hours is requested again
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value  |
  | Reuse searches for | 1 hour |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 2 h ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 request for the search `eiger` has been sent

#### Scenario: With Reuse searches for at 365 days an answer of 300 days is shown without a request
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value    |
  | Reuse searches for | 365 days |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 300 days ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the search results are:
  | title |
  | Eiger |
- AND no search requests have been sent

#### Scenario: A saved answer for another bias is not reused
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Lauterbrunnen at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND the first request for the search `eiger` had the query parameters:
  | name  | value |
  | q     | eiger |
  | lat   | 46.6  |
  | lon   | 7.9   |
  | limit | 10    |

#### Scenario: A saved answer is reused for a text that is sent as the same text
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for ` EIGER `
- THEN the search results are:
  | title |
  | Eiger |
- AND no search requests have been sent

#### Scenario: Online a saved answer shows a place that the text does not match as a saved place
@android @ios @web
- GIVEN the app has saved the answer to `sphinx` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat     | lon    | key     | value      | name         |
  | N93 | 46.5475 | 7.9852 | tourism | attraction | Jungfraujoch |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `sphinx`
- THEN the search results are:
  | title        |
  | Jungfraujoch |
- AND no search requests have been sent

#### Scenario: Offline a saved answer is not used
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `sphinx` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat     | lon    | key     | value      | name         |
  | N93 | 46.5475 | 7.9852 | tourism | attraction | Jungfraujoch |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `sphinx`
- THEN `#search-result-1` is not shown
- AND `#search-none-found` shows `No places found`

### Requirement: FIND-5 Saved places and answers – limits
At most 20 000 places and 20 000 answers MUST be kept; beyond that, the ones saved longest ago MUST be removed.
Otherwise saved data MUST stay until `Clear saved places`.
Typed coordinates MUST never be saved.

#### Scenario: Beyond 20 000 places and answers the ones saved longest ago are removed
@android @ios @web
- GIVEN the app has saved 20000 generated places and 20000 generated answers, the newest received 1 day ago
- AND every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the app has saved exactly 20000 places
- AND the app has saved no places titled `Generated place 1`
- AND the app has saved exactly 1 place titled `Generated place 2`
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has not saved an answer to `generated 1`
- AND the app has saved an answer to `generated 2`
- AND the app has saved an answer to `eiger`

#### Scenario: Saved places and answers stay whatever their age, across a restart, until Clear saved places
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 400 days ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched
- AND the app is closed
- WHEN the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN the app has saved no places
- AND the app has not saved an answer to `eiger`

#### Scenario: Typed coordinates are not saved
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- THEN the app has saved no places
- AND the app has not saved an answer to `46.6863, 7.8632`
- WHEN the user searches for `46`
- THEN `#search-result-1` is not shown

### Requirement: FIND-6 Coordinates
The search MUST recognise, offline and online, decimal degrees (with signs or N/S/E/W), degrees-minutes-seconds (with hemisphere letters) and Swiss LV95 (two 7-digit numbers, either order, with or without `'`).
Minutes may be marked with `′`, `'` or `’`, seconds with `″`, `"` or `”`; `’` MUST also count as the `'` of LV95.

#### Scenario: Swiss LV95 of swisstopo's reference point gives its position
@android @ios @web
- GIVEN the case `ref-74`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Swiss LV95 of Interlaken gives its position
@android @ios @web
- GIVEN the case `ref-75`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Degrees, minutes and seconds typed with typographic or ASCII marks are recognised
@android @ios @web
- GIVEN the case `ref-78`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Swiss LV95 typed with separators and in either order is recognised
@android @ios @web
- GIVEN the case `ref-79`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Decimal degrees with signs are recognised
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `-33.9249, 18.4241`
- THEN the search results are:
  | line        |
  | coordinates |
- AND no search requests have been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is 33.9249° S, 18.4241° E

#### Scenario: Decimal degrees with hemisphere letters are recognised
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `40.7128 N, 74.0060 W`
- THEN the search results are:
  | line        |
  | coordinates |
- AND no search requests have been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is 40.7128° N, 74.0060° W

#### Scenario: Decimal degrees typed as the app writes them are recognised
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46.6863° N, 7.8632° E`
- THEN the search results are:
  | title                 | line        |
  | 46.6863° N, 7.8632° E | coordinates |
- AND no search requests have been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is 46.6863° N, 7.8632° E

#### Scenario: Decimal degrees with hemisphere letters may give the longitude first
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `7.8632 E, 46.6863 N`
- THEN the search results are:
  | line        |
  | coordinates |
- WHEN the user taps `#search-result-1`
- THEN the map centre is 46.6863° N, 7.8632° E

#### Scenario: Degrees, minutes and seconds with the curly marks are recognised
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46°41’10.7” N, 7°51’47.5” E`
- THEN the search results are:
  | line        |
  | coordinates |
- AND no search requests have been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is 46.6863° N, 7.8632° E

#### Scenario: Degrees, minutes and seconds of the southern and western hemispheres are recognised
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `33°30′00.0″ S, 70°30′00.0″ W`
- THEN the search results are:
  | line        |
  | coordinates |
- WHEN the user taps `#search-result-1`
- THEN the map centre is 33.5° S, 70.5° W

#### Scenario: Choosing typed Swiss LV95 coordinates centres the map on their position
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `2'632'479, 1'170'652`
- THEN the search results are:
  | line        |
  | coordinates |
- AND no search requests have been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is 46.6863° N, 7.8632° E

#### Scenario: Coordinates are recognised offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- WHEN the user searches for `46°41′10.7″ N, 7°51′47.5″ E`
- THEN the search results are:
  | line        |
  | coordinates |
- AND `#search-none-found` is not shown
- WHEN the user taps `#search-result-1`
- THEN the map centre is 46.6863° N, 7.8632° E

### Requirement: FIND-6 Coordinates – searched as names
A latitude beyond the map's limit, a longitude beyond ±180°, minutes or seconds of 60 or more, or LV95 outside its area of use (EARTH-5) MUST be searched as names.

#### Scenario: Swiss LV95 is defined only inside its area of use
@android @ios @web
- GIVEN the case `ref-76`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A latitude beyond the map's limit is searched as a name
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `85.06, 8.0`
- THEN exactly 1 search request has been sent
- AND `#search-result-1` is not shown
- AND `#search-none-found` shows `No places found`
- WHEN the user replaces the text of `#search-field` with `85.05, 8.0`
- AND 2 s pass
- THEN the search results are:
  | line        |
  | coordinates |
- AND exactly 1 search request has been sent

#### Scenario: A longitude beyond 180° east or west is searched as a name
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46.7, 180.5`
- THEN exactly 1 search request has been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `46.7, -180.5`
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `46.7, 180.0`
- AND 2 s pass
- THEN the search results are:
  | line        |
  | coordinates |
- AND exactly 2 search requests have been sent

#### Scenario: Minutes or seconds of 60 are searched as a name
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46°60′00.0″ N, 7°51′47.5″ E`
- THEN exactly 1 search request has been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `46°41′60.0″ N, 7°51′47.5″ E`
- AND 2 s pass
- THEN exactly 2 search requests have been sent
- AND `#search-result-1` is not shown
- WHEN the user replaces the text of `#search-field` with `46°59′59.9″ N, 7°51′47.5″ E`
- AND 2 s pass
- THEN the search results are:
  | line        |
  | coordinates |
- AND exactly 2 search requests have been sent

#### Scenario: Swiss LV95 outside its area of use is searched as a name
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `2'700'000, 1'400'000`
- THEN exactly 1 search request has been sent
- AND `#search-result-1` is not shown
- AND `#search-none-found` shows `No places found`

### Requirement: FIND-6 Coordinates – the entry
Decimal degrees without letters MUST be latitude first.
The entry's title MUST repeat the typed values in their own format; its second line MUST read `coordinates`.

#### Scenario: Decimal degrees without letters are latitude first
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `7.8632, 46.6863`
- AND the user taps `#search-result-1`
- THEN the map centre is 7.8632° N, 46.6863° E

#### Scenario: The title repeats typed Swiss LV95 values while positions are shown as Decimal
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `2'632'479, 1'170'652`
- THEN the search results are:
  | title                | line        |
  | 2'632'479, 1'170'652 | coordinates |

#### Scenario: The title repeats typed degrees, minutes and seconds while positions are shown as Swiss grid LV95
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched
- WHEN the user searches for `46°41′10.7″ N, 7°51′47.5″ E`
- THEN the search results are:
  | title                       | line        |
  | 46°41′10.7″ N, 7°51′47.5″ E | coordinates |

### Requirement: FIND-7 Choosing a result
Choosing an entry MUST close the page and centre the map on it, at once.
An entry whose extent does not fit at zoom 13 MUST get the largest zoom at which it fits, at least 5; any other entry MUST get the current zoom, kept within 13 to 17.
The time and the overlay MUST stay as they were.
The choice MUST cancel a pending move to the user's position (VIEW-9).

#### Scenario: Choosing an entry closes the page and centres the map on it at once
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN `#search-page` is not shown
- AND `#map-screen` is shown
- AND the map centre is Eiger
- AND the map zoom is 14
- AND the map has drawn no frame with another camera since the return

#### Scenario: An entry chosen below map zoom 13 is shown at zoom 13
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 13

#### Scenario: An entry chosen at a fractional zoom between 13 and 17 keeps that zoom
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 15.5
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 15.5

#### Scenario: An entry chosen at map zoom 17 keeps zoom 17
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 17

#### Scenario: An entry whose extent fits at zoom 13 gets the current zoom, kept within 13 to 17
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | extent                           |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | 8.0050, 46.5780, 8.0060, 46.5772 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 13

#### Scenario: An entry whose extent fits at zoom 13 keeps a current zoom between 13 and 17
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | extent                           |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | 8.0050, 46.5780, 8.0060, 46.5772 |
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- THEN the map centre is Eiger
- AND the map zoom is 15

#### Scenario: Chosen coordinates get the current zoom, kept within 13 to 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- THEN `#search-page` is not shown
- AND the map centre is Lauterbrunnen
- AND the map zoom is 13

#### Scenario: An entry whose extent does not fit at zoom 13 gets the largest zoom at which it fits
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat  | lon | key      | value          | name      | extent                   |
  | R1  | 46.7 | 8.0 | boundary | administrative | Wide area | 7.45, 46.75, 8.55, 46.65 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `wide`
- AND the user taps `#search-result-1`
- THEN `#search-page` is not shown
- AND the map centre is 46.7° N, 8.0° E
- AND the map zoom is 8

#### Scenario: An entry whose extent fits at no zoom from 5 is shown at zoom 5
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat | lon | key   | value | name  | extent             |
  | R2  | 0.0 | 0.0 | place | ocean | Earth | -180, 85, 180, -85 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `earth`
- AND the user taps `#search-result-1`
- THEN the map centre is 0.0° N, 0.0° E
- AND the map zoom is 5

#### Scenario: The time and the overlay stay as they were when an entry is chosen
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat | lon | key   | value | name  | extent             |
  | R2  | 0.0 | 0.0 | place | ocean | Earth | -180, 85, 180, -85 |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user selects the time 15:00
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user searches for `earth`
- AND the user taps `#search-result-1`
- THEN `#map-screen` is shown
- AND `#selected-time` shows `15:00`
- AND `#overlay-option-sun-shade` is selected

#### Scenario: Choosing an entry cancels the pending move to the user's position
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched
- WHEN the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the device reports the position 46.5800° N, 8.0100° E
- AND 1 s passes
- THEN the map centre is Eiger
- AND the position dot is fresh at 46.5800° N, 8.0100° E

#### Scenario: Choosing a saved place offline centres the map on it
@android @ios @web
- GIVEN the device is offline
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm | lat      | lon     | key     | value | name  |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user searches for `eig`
- AND the user taps `#search-result-1`
- THEN `#search-page` is not shown
- AND the map centre is Eiger
- AND the map zoom is 14

### Requirement: FIND-8 Recent entries
When the search page closes, it MUST record one recent entry: the chosen entry, or, when the page is left without a choice, the text in the field, trimmed and with its whitespace collapsed, if it is not empty.
Coordinates (FIND-6) MUST never be recorded, whether chosen or typed.
An entry that is already recorded, the same map object or the same text ignoring case, MUST move to the top instead, as it was first recorded. Only the 5 most recent entries MUST be kept.

#### Scenario: A chosen place is the first recent entry while the field is empty
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- AND the user taps `#search-result-1`
- WHEN the user taps `#coordinates-label`
- THEN `#search-recent-heading` shows `Recent`
- AND the recent entries are:
  | title | line                         |
  | Eiger | peak · Grindelwald, Bern, CH |
- AND `#search-result-1` is not shown

#### Scenario: A text left without a choice is recorded trimmed, with its whitespace collapsed
@android @ios @web
- GIVEN the app is launched
- AND the user searches for ` jungfrau   joch `
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- THEN the recent entries are:
  | title         | line   |
  | jungfrau joch | search |
- AND `#search-recent-1-distance` is not shown

#### Scenario: An empty field left without a choice records nothing
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#coordinates-label`
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- THEN `#search-recent-heading` is not shown
- AND `#search-recent-1` is not shown

#### Scenario: The most recent entry is first, a repeated one moves to the top, and 5 are shown
@android @ios @web
- GIVEN the app is launched
- AND the user searches for `alpha`
- AND the user goes back
- AND the user searches for `bravo`
- AND the user goes back
- AND the user searches for `charlie`
- AND the user goes back
- AND the user searches for `delta`
- AND the user goes back
- AND the user searches for `echo`
- AND the user goes back
- AND the user searches for `foxtrot`
- AND the user goes back
- AND the user searches for `bravo`
- AND the user goes back
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title   |
  | bravo   |
  | foxtrot |
  | echo    |
  | delta   |
  | charlie |
- AND `#search-recent-6` is not shown

#### Scenario: The same text in another letter case is one recent entry
@android @ios @web
- GIVEN the app is launched
- AND the user searches for `Eiger`
- AND the user goes back
- AND the user searches for `grindelwald`
- AND the user goes back
- AND the user searches for `EIGER`
- AND the user goes back
- WHEN the user taps `#coordinates-label`
- THEN `#search-recent-1-title` shows `Eiger`
- AND `#search-recent-2-title` shows `grindelwald`
- AND `#search-recent-3` is not shown

#### Scenario: A place chosen twice is one recent entry
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the user searches for `grindelwald`
- AND the user goes back
- AND the user searches for `eig`
- AND the user taps `#search-result-1`
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title       |
  | Eiger       |
  | grindelwald |
- AND `#search-recent-3` is not shown

#### Scenario: Coordinates are never recorded, whether chosen or typed
@android @ios @web
- GIVEN the app is launched
- AND the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- AND the user searches for `2'632'479, 1'170'652`
- AND the user goes back
- WHEN the user taps `#coordinates-label`
- THEN `#search-recent-heading` is not shown
- AND `#search-recent-1` is not shown

### Requirement: FIND-8 Recent entries – list
While the field is empty, the list MUST show the heading `Recent` and the 5 most recent entries, the most recent first, without the search attribution; with none, the list MUST be empty.
A place MUST show as in FIND-4, with its distance from the map centre; a text MUST show itself as the title and `search` as its second line, without a distance.
Choosing a place MUST act as FIND-7; choosing a text MUST put it into the field, as if typed.

#### Scenario: A recent place shows its distance from the map centre, without the search attribution
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the app is closed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title | line                         | distance |
  | Eiger | peak · Grindelwald, Bern, CH | 16 km    |
- AND `#search-attribution` is not shown
- AND `#search-recent-1` lies below `#search-recent-heading`

#### Scenario: Choosing a recent place centres the map on it
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the app is closed
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#coordinates-label`
- WHEN the user taps `#search-recent-1`
- THEN `#search-page` is not shown
- AND the map centre is Eiger
- AND the map zoom is 13

#### Scenario: Choosing a recent text searches for it again
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eig`
- AND the user goes back
- AND the user taps `#coordinates-label`
- WHEN the user taps `#search-recent-1`
- AND 1 s passes
- THEN `#search-field` shows `eig`
- AND `#search-recent-heading` is not shown
- AND the search results are:
  | title | distance |
  | Eiger | 16 km    |

#### Scenario: Recent entries show offline
@android @ios @web
- GIVEN the app is launched
- AND the user searches for `eiger`
- AND the user goes back
- AND the device is offline
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title | line   |
  | eiger | search |

### Requirement: FIND-8 Recent entries – kept
Recent entries MUST be kept across restarts as saved places are (KEEP-1, PRIVACY-3), and `Clear saved places` MUST remove them.

#### Scenario: Recent entries stay across a restart until Clear saved places
@android @ios @web
- GIVEN the app is launched
- AND the user searches for `eiger`
- AND the user goes back
- AND the app is closed
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title |
  | eiger |
- WHEN the user goes back
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN `#search-recent-heading` is not shown
- AND `#search-recent-1` is not shown
